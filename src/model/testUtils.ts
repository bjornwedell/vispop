import { allSyllables, applyLyrics, createSong, setBeats } from './song';
import type { Song } from './types';

export function songWith(lyrics: string, beatsPerBar = 4): Song {
  return applyLyrics({
    ...createSong(),
    rawLyrics: lyrics,
    timeSignature: { beatsPerBar, beatUnit: 4 },
  });
}

export const syllables = (song: Song) => [...allSyllables(song)];

/** Sets beats of the syllables in song order (null = off-beat). */
export function sync(song: Song, beats: (number | null)[]): Song {
  const changes = new Map<string, number | undefined>();
  syllables(song).forEach((s, i) => changes.set(s.id, beats[i] ?? undefined));
  return setBeats(song, changes);
}

/** Beats of the syllables in song order (null = off-beat). */
export const beatsOf = (song: Song) => syllables(song).map((s) => s.beat ?? null);

export const textsOf = (song: Song) => syllables(song).map((s) => s.text);
