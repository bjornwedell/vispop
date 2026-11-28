import { allSyllables, setBeats } from './song';
import type { Song, TimeSignature } from './types';

export interface BeatPosition {
  /** Absolute beat in the song, 0-based. */
  beat: number;
  /** 0-based bar index. */
  bar: number;
  /** 0-based beat within the bar. */
  beatInBar: number;
}

export const beatsPerBar = (song: Song) => Math.max(1, song.timeSignature.beatsPerBar);

export function beatPosition(beat: number, timeSignature: TimeSignature): BeatPosition {
  const perBar = Math.max(1, timeSignature.beatsPerBar);
  return { beat, bar: Math.floor(beat / perBar), beatInBar: beat % perBar };
}

/** Number of bars: at least song.bars and enough for every syllable beat and chord. */
export function totalBars(song: Song): number {
  let lastBeat = -1;
  for (const s of allSyllables(song)) {
    if (s.beat !== undefined && s.beat > lastBeat) lastBeat = s.beat;
  }
  for (const beat of Object.keys(song.chords)) lastBeat = Math.max(lastBeat, Number(beat));
  return Math.max(song.bars, Math.ceil((lastBeat + 1) / beatsPerBar(song)));
}

export const totalBeats = (song: Song) => totalBars(song) * beatsPerBar(song);

/** Moves every syllable beat and chord at or after `fromBeat` by `delta` beats. */
function shiftFrom(song: Song, fromBeat: number, delta: number, removeUntil = fromBeat): Song {
  const changes = new Map<string, number | undefined>();
  for (const s of allSyllables(song)) {
    if (s.beat === undefined || s.beat < fromBeat) continue;
    changes.set(s.id, s.beat < removeUntil ? undefined : s.beat + delta);
  }
  const chords: Record<number, string> = {};
  for (const [key, chord] of Object.entries(song.chords)) {
    const beat = Number(key);
    if (beat < fromBeat) chords[beat] = chord;
    else if (beat >= removeUntil) chords[beat + delta] = chord;
  }
  return { ...setBeats(song, changes), chords };
}

/** Inserts empty bars before `atBar`; everything from there moves later. */
export function insertBars(song: Song, atBar: number, count = 1): Song {
  const bars = totalBars(song) + count;
  const perBar = beatsPerBar(song);
  return { ...shiftFrom(song, atBar * perBar, count * perBar), bars };
}

/**
 * Deletes bars fromBar..toBar (inclusive). Their chords are removed, syllables on their
 * beats become off-beat, and everything after moves earlier.
 */
export function deleteBars(song: Song, fromBar: number, toBar: number): Song {
  const count = toBar - fromBar + 1;
  const bars = Math.max(0, totalBars(song) - count);
  const perBar = beatsPerBar(song);
  const start = fromBar * perBar;
  return { ...shiftFrom(song, start, -count * perBar, start + count * perBar), bars };
}

export function addBarAtEnd(song: Song): Song {
  return { ...song, bars: totalBars(song) + 1 };
}
