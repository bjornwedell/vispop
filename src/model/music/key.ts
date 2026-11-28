import type { ChordNames, Song } from '../types';

export interface Key {
  /** Stored id with international names, e.g. "G", "Bb", "F#m". */
  id: string;
  /** Number of sharps (positive) or flats (negative) in the key signature. */
  fifths: number;
  minor: boolean;
}

export const DEFAULT_KEY = 'C';

const MAJOR = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MINOR = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];

export const KEYS: Key[] = [
  ...MAJOR.map((tonic, i) => ({ id: tonic, fifths: i - 7, minor: false })),
  ...MINOR.map((tonic, i) => ({ id: `${tonic}m`, fifths: i - 7, minor: true })),
];

const byId = new Map(KEYS.map((k) => [k.id, k]));

export const getKey = (id: string | undefined): Key => byId.get(id ?? '') ?? byId.get(DEFAULT_KEY)!;

/** Key name for display; Swedish names use H for B and B for B♭. */
export function keyName(id: string, names: ChordNames = 'sv'): string {
  if (names !== 'sv') return id;
  if (id.startsWith('Bb')) return `B${id.slice(2)}`;
  if (id.startsWith('B')) return `H${id.slice(1)}`;
  return id;
}

/** Letters (0 = C … 6 = B) in the order sharps and flats are added to a key signature. */
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];

/** Staff steps (treble clef, C4 = 28) where key signature sharps and flats are drawn. */
const SHARP_STEPS = [38, 35, 39, 36, 33, 37, 34];
const FLAT_STEPS = [34, 37, 33, 36, 32, 35, 31];

/** Accidental per letter implied by the key signature (0 when not in the signature). */
export function signatureAccidentals(fifths: number): number[] {
  const accidentals = [0, 0, 0, 0, 0, 0, 0];
  const order = fifths > 0 ? SHARP_ORDER : FLAT_ORDER;
  for (let i = 0; i < Math.abs(fifths); i++) accidentals[order[i]] = Math.sign(fifths);
  return accidentals;
}

/** Staff steps of the key signature symbols, in drawing order. */
export function signatureSteps(fifths: number): number[] {
  return (fifths > 0 ? SHARP_STEPS : FLAT_STEPS).slice(0, Math.abs(fifths));
}

export interface KeyChange {
  beat: number;
  key: Key;
}

/** Where the key changes, starting with the key at beat 0 (C unless set). */
export function computeKeyChanges(song: Song): KeyChange[] {
  const changes: KeyChange[] = [{ beat: 0, key: getKey(song.keys?.[0]) }];
  const beats = Object.keys(song.keys ?? {})
    .map(Number)
    .filter((beat) => beat > 0)
    .sort((a, b) => a - b);
  for (const beat of beats) {
    const key = getKey(song.keys?.[beat]);
    if (key.id !== changes[changes.length - 1].key.id) changes.push({ beat, key });
  }
  return changes;
}

export function keyAt(song: Song, beat: number): Key {
  const changes = computeKeyChanges(song);
  let key = changes[0].key;
  for (const change of changes) if (change.beat <= beat) key = change.key;
  return key;
}

/**
 * Sets the key from `beat` on. Choosing the key already in effect from earlier beats
 * removes the change; `undefined` removes it too.
 */
export function setKey(song: Song, beat: number, id: string | undefined): Song {
  const keys = { ...song.keys };
  delete keys[beat];
  const inherited = beat === 0 ? DEFAULT_KEY : keyAt({ ...song, keys }, beat - 1).id;
  if (id && id !== inherited) keys[beat] = id;
  return { ...song, keys };
}
