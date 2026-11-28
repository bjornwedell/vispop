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

/** Moves the per-beat entries at or after `fromBeat`; entries in [fromBeat, removeUntil) are dropped. */
function shiftRecord(
  record: Record<number, string>,
  fromBeat: number,
  delta: number,
  removeUntil: number,
): { shifted: Record<number, string>; lastRemoved?: string } {
  const shifted: Record<number, string> = {};
  let lastRemoved: [number, string] | undefined;
  for (const [key, value] of Object.entries(record)) {
    const beat = Number(key);
    if (beat < fromBeat) shifted[beat] = value;
    else if (beat >= removeUntil) shifted[beat + delta] = value;
    else if (!lastRemoved || beat > lastRemoved[0]) lastRemoved = [beat, value];
  }
  return { shifted, lastRemoved: lastRemoved?.[1] };
}

/**
 * Moves every syllable beat, chord and key change at or after `fromBeat` by `delta` beats.
 * Content on beats in [fromBeat, removeUntil) is removed; a removed key change still applies
 * after the removed beats.
 */
function shiftFrom(song: Song, fromBeat: number, delta: number, removeUntil = fromBeat): Song {
  const changes = new Map<string, number | undefined>();
  for (const s of allSyllables(song)) {
    if (s.beat === undefined || s.beat < fromBeat) continue;
    changes.set(s.id, s.beat < removeUntil ? undefined : s.beat + delta);
  }
  const chords = shiftRecord(song.chords, fromBeat, delta, removeUntil).shifted;
  const keys = shiftRecord(song.keys ?? {}, fromBeat, delta, removeUntil);
  if (keys.lastRemoved && keys.shifted[fromBeat] === undefined) keys.shifted[fromBeat] = keys.lastRemoved;
  return { ...setBeats(song, changes), chords, keys: keys.shifted };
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
