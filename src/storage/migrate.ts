import type { Song } from '../model/types';

export const CURRENT_VERSION = 3;

/* Shapes of older stored versions (only the parts that changed). */
interface V1Syllable {
  id: string;
  text: string;
  beat?: { emptyBeatsBefore: number };
}
interface V2Syllable {
  id: string;
  text: string;
  onBeat?: boolean;
  emptyBeatsBefore?: number;
  emptyBeatsAfter?: number;
}
interface StoredSong<S> extends Omit<Song, 'stanzas' | 'chords' | 'bars'> {
  stanzas: { id: string; lines: { id: string; words: { id: string; syllables: S[] }[] }[] }[];
  chords?: Record<string, string>;
  bars?: number;
}

function mapSyllables<A, B>(song: StoredSong<A>, fn: (s: A) => B): StoredSong<B> {
  return {
    ...song,
    stanzas: song.stanzas.map((stanza) => ({
      ...stanza,
      lines: stanza.lines.map((line) => ({
        ...line,
        words: line.words.map((word) => ({ ...word, syllables: word.syllables.map(fn) })),
      })),
    })),
  };
}

/** v1 stored `beat: { emptyBeatsBefore }` on on-beat syllables only. */
function v1ToV2(song: StoredSong<V1Syllable>): StoredSong<V2Syllable> {
  return mapSyllables(song, ({ beat, ...rest }) =>
    beat
      ? {
          ...rest,
          onBeat: true,
          ...(beat.emptyBeatsBefore > 0 && { emptyBeatsBefore: beat.emptyBeatsBefore }),
        }
      : rest,
  );
}

/**
 * v2 counted beats from the syllables (empty beats stored before/after syllables) and keyed
 * chords by "<syllableId>", "<syllableId><n>" (before) or "<syllableId>>n" (after).
 * v3 stores absolute beats on syllables and chords per beat number.
 */
function v2ToV3(song: StoredSong<V2Syllable>): Song {
  const beatOf = new Map<string, number>();
  let next = 0;
  for (const stanza of song.stanzas) {
    for (const line of stanza.lines) {
      for (const word of line.words) {
        for (const s of word.syllables) {
          for (let i = 0; i < (s.emptyBeatsBefore ?? 0); i++) beatOf.set(`${s.id}<${i}`, next++);
          if (s.onBeat) beatOf.set(s.id, next++);
          for (let i = 0; i < (s.emptyBeatsAfter ?? 0); i++) beatOf.set(`${s.id}>${i}`, next++);
        }
      }
    }
  }
  const chords: Record<number, string> = {};
  for (const [ref, chord] of Object.entries(song.chords ?? {})) {
    const beat = beatOf.get(ref);
    if (beat !== undefined) chords[beat] = chord;
  }
  const migrated = mapSyllables(song, ({ id, text }) => {
    const beat = beatOf.get(id);
    return beat === undefined ? { id, text } : { id, text, beat };
  });
  const perBar = Math.max(1, song.timeSignature.beatsPerBar);
  return { ...migrated, chords, bars: Math.ceil(next / perBar) } as Song;
}

/** Brings stored songs of any known version to the current format, or null if unknown. */
export function migrateSongs(version: number, songs: unknown[]): Song[] | null {
  if (version === CURRENT_VERSION) return songs as Song[];
  if (version === 2) return (songs as StoredSong<V2Syllable>[]).map(v2ToV3);
  if (version === 1) return (songs as StoredSong<V1Syllable>[]).map((s) => v2ToV3(v1ToV2(s)));
  return null;
}
