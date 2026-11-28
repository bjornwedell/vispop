import { allSyllables } from './song';
import type { Song, TimeSignature } from './types';

export interface BeatPosition {
  /** Absolute beat in the song, 0-based. */
  beat: number;
  /** 0-based bar index. */
  bar: number;
  /** 0-based beat within the bar. */
  beatInBar: number;
}

export interface SyllableBeats {
  /** Empty beats right before the syllable. */
  emptyBefore: BeatPosition[];
  /** Set when the syllable itself is on a beat. */
  position?: BeatPosition;
  /** Empty beats right after the syllable. */
  emptyAfter: BeatPosition[];
}

export interface BeatLayout {
  /** Only syllables that are on a beat or have empty beats are present. */
  bySyllable: Map<string, SyllableBeats>;
  totalBeats: number;
  totalBars: number;
}

export function beatPosition(beat: number, timeSignature: TimeSignature): BeatPosition {
  const perBar = Math.max(1, timeSignature.beatsPerBar);
  return { beat, bar: Math.floor(beat / perBar), beatInBar: beat % perBar };
}

export function computeBeatLayout(song: Song): BeatLayout {
  const bySyllable = new Map<string, SyllableBeats>();
  let nextBeat = 0;
  const take = (count: number) =>
    Array.from({ length: count }, () => beatPosition(nextBeat++, song.timeSignature));

  for (const syllable of allSyllables(song)) {
    const emptyBefore = take(syllable.emptyBeatsBefore ?? 0);
    const position = syllable.onBeat ? take(1)[0] : undefined;
    const emptyAfter = take(syllable.emptyBeatsAfter ?? 0);
    if (position || emptyBefore.length > 0 || emptyAfter.length > 0) {
      bySyllable.set(syllable.id, { emptyBefore, position, emptyAfter });
    }
  }
  const perBar = Math.max(1, song.timeSignature.beatsPerBar);
  return { bySyllable, totalBeats: nextBeat, totalBars: Math.ceil(nextBeat / perBar) };
}
