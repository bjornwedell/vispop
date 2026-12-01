import { computeMelodyTiming } from '../melodyTiming';
import type { ChordNames, MelodyEdit, Song } from '../types';
import { parseNoteName } from './chord';
import { computeKeyChanges, DEFAULT_KEY, getKey, type Key, KEYS, signatureAccidentals } from './key';
import { type Interval, NATURAL, type Spelling, transpose } from './notes';

const LETTERS = 'CDEFGAB';
const mod = (n: number, m: number) => ((n % m) + m) % m;

const tonicOf = (key: Key): Spelling => ({
  letter: LETTERS.indexOf(key.id[0]),
  accidental: key.id[1] === '#' ? 1 : key.id[1] === 'b' ? -1 : 0,
});

const keyIdOf = (tonic: Spelling, minor: boolean) =>
  LETTERS[tonic.letter] +
  (tonic.accidental > 0 ? '#' : 'b').repeat(Math.abs(tonic.accidental)) +
  (minor ? 'm' : '');

/**
 * Moves `key` by `semitones`, choosing the spelling with the fewest sharps or flats
 * (D♭ rather than C#). On a tie (F# / G♭) sharps are used going up and flats going down.
 * Returns the new key and the interval its chords are spelled with.
 */
export function shiftKey(key: Key, semitones: number): { key: Key; interval: Interval } {
  const s = mod(semitones, 12);
  const degrees = Math.round((s * 7) / 12);
  const sharpSide = semitones >= 0 ? 1 : -1;
  let best: { key: Key; interval: Interval } | null = null;
  for (const d of [degrees - 1, degrees, degrees + 1]) {
    const interval: Interval = [s, d];
    const candidate = KEYS.find((k) => k.id === keyIdOf(transpose(tonicOf(key), interval), key.minor));
    if (!candidate) continue;
    const better =
      !best ||
      Math.abs(candidate.fifths) < Math.abs(best.key.fifths) ||
      (Math.abs(candidate.fifths) === Math.abs(best.key.fifths) &&
        Math.sign(candidate.fifths) === sharpSide);
    if (better) best = { key: candidate, interval };
  }
  return best ?? { key, interval: [0, 0] };
}

/**
 * Respells double sharps/flats (F𝄪 -> G, E𝄫 -> D), and E#, B#, F♭, C♭ as F, C, E, B unless
 * the key signature (`fifths`) has them.
 */
function simplify(p: Spelling, fifths: number): Spelling {
  const pc = mod(NATURAL[p.letter] + p.accidental, 12);
  const natural = NATURAL.indexOf(pc);
  const awkward = p.accidental !== 0 && natural >= 0;
  if (Math.abs(p.accidental) <= 1 && !(awkward && signatureAccidentals(fifths)[p.letter] !== p.accidental)) {
    return p;
  }
  if (natural >= 0) return { letter: natural, accidental: 0 };
  const letter = mod(p.letter + Math.sign(p.accidental), 7);
  return { letter, accidental: mod(pc - NATURAL[letter] + 6, 12) - 6 };
}

function noteText({ letter, accidental }: Spelling, names: ChordNames): string {
  const sign = accidental > 0 ? '#' : 'b';
  if (names === 'sv' && letter === 6) {
    // Swedish: B♭ is B, B is H.
    if (accidental === -1) return 'B';
    return `H${sign.repeat(Math.abs(accidental))}`;
  }
  return LETTERS[letter] + sign.repeat(Math.abs(accidental));
}

/** Rewrites the root and bass note names of a chord symbol, keeping the rest as written. */
function mapChordNotes(symbol: string, names: ChordNames, map: (p: Spelling) => string): string {
  const text = symbol.trim();
  const slash = text.lastIndexOf('/');
  const main = slash > 0 ? text.slice(0, slash) : text;
  const root = parseNoteName(main, names);
  if (!root || /^N\.?C\.?$/i.test(text)) return symbol;
  let result = map(root[0]) + main.slice(root[1]);
  if (slash > 0) {
    const bassText = text.slice(slash + 1);
    const bass = parseNoteName(bassText, names);
    result += `/${bass ? map(bass[0]) + bassText.slice(bass[1]) : bassText}`;
  }
  return result;
}

/**
 * Transposes a chord symbol, keeping its quality as written: "F#m7/A" + [1, 1] -> "Gm7/Bb".
 * `fifths` is the key signature of the new key. N.C. and non-chords are returned unchanged.
 */
export function transposeChord(
  symbol: string,
  interval: Interval,
  names: ChordNames = 'sv',
  fifths = 0,
): string {
  return mapChordNotes(symbol, names, (p) => noteText(simplify(transpose(p, interval), fifths), names));
}

/** Rewrites a chord symbol between Swedish and international names: "B/H" (sv) -> "Bb/B". */
export function convertChordNames(symbol: string, from: ChordNames, to: ChordNames): string {
  if (from === to) return symbol;
  return mapChordNotes(symbol, from, (p) => noteText(p, to));
}

/** Switches how the song's chords are named, rewriting them so they keep their pitches. */
export function setChordNames(song: Song, names: ChordNames): Song {
  const from = song.chordNames ?? 'sv';
  const chords: Record<number, string> = {};
  for (const [beat, chord] of Object.entries(song.chords)) {
    chords[Number(beat)] = convertChordNames(chord, from, names);
  }
  return { ...song, chords, chordNames: names };
}

/**
 * Transposes the whole song by `semitones`: every key (including the initial C when no
 * key is set), every chord and the melody notes the user set. Chords and notes are spelled
 * to fit the key they are in.
 */
export function transposeSong(song: Song, semitones: number): Song {
  if (mod(semitones, 12) === 0) return song;
  const names = song.chordNames ?? 'sv';
  const regions = computeKeyChanges(song).map((change) => ({
    beat: change.beat,
    ...shiftKey(change.key, semitones),
  }));
  const regionAt = (beat: number) => {
    let current = regions[0];
    for (const region of regions) if (region.beat <= beat) current = region;
    return current;
  };

  const keys: Record<number, string> = {};
  for (const [beat, id] of Object.entries({ ...song.keys, 0: song.keys?.[0] ?? DEFAULT_KEY })) {
    keys[Number(beat)] = shiftKey(getKey(id), semitones).key.id;
  }
  if (keys[0] === DEFAULT_KEY) delete keys[0];

  const chords: Record<number, string> = {};
  for (const [beat, chord] of Object.entries(song.chords)) {
    const { interval, key } = regionAt(Number(beat));
    chords[Number(beat)] = transposeChord(chord, interval, names, key.fifths);
  }

  if (!song.melody) return { ...song, chords, keys };
  // Notes without a set pitch follow the chords by themselves.
  const starts = new Map(computeMelodyTiming(song).map((n) => [n.syllableId, n.start]));
  const melody: Record<string, MelodyEdit> = {};
  for (const [id, edit] of Object.entries(song.melody)) {
    if (!edit.pitch) {
      melody[id] = edit;
      continue;
    }
    const { interval, key } = regionAt(Math.floor(starts.get(id) ?? 0));
    const spelling = simplify(transpose(edit.pitch, interval), key.fifths);
    melody[id] = { ...edit, pitch: { ...spelling, midi: edit.pitch.midi + semitones } };
  }
  return { ...song, chords, keys, melody };
}
