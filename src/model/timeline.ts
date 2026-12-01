import { type BeatPosition, beatPosition, totalBars, totalBeats } from './grid';
import { computeMelodyTiming, findGaps } from './melodyTiming';
import { syllablesInContext } from './song';
import type { Song } from './types';

export interface TimelineSyllable {
  id: string;
  /** Syllable text with a trailing hyphen when the word continues. */
  displayText: string;
  /** Where the syllable's melody note starts, in beats (see melodyTiming.ts). */
  beat: number;
  onBeat: boolean;
  lineStart: boolean;
}

export interface TimelineChord {
  beat: number;
  chord: string;
}

export interface Timeline {
  syllables: TimelineSyllable[];
  chords: TimelineChord[];
  totalBeats: number;
  totalBars: number;
}

export function computeTimeline(song: Song): Timeline {
  const items = [...syllablesInContext(song)];
  const timing = computeMelodyTiming(song, items);
  const syllables = items.map((item, i) => ({
    id: item.syllable.id,
    displayText: item.displayText,
    beat: timing[i].start,
    onBeat: item.syllable.beat !== undefined,
    lineStart: item.lineStart,
  }));
  const chords = Object.entries(song.chords)
    .map(([beat, chord]) => ({ beat: Number(beat), chord }))
    .sort((x, y) => x.beat - y.beat);
  return { syllables, chords, totalBeats: totalBeats(song), totalBars: totalBars(song) };
}

/** A beat without a syllable. Removing it pulls `owner` (the next on-beat syllable) back. */
export interface RestBeat extends BeatPosition {
  owner?: string;
}

export interface SyllableBeatLayout {
  position?: BeatPosition;
  /** Rests shown right before / after this syllable. */
  restsBefore: RestBeat[];
  restsAfter: RestBeat[];
  /** True if a later syllable is on a beat (so this one can be held longer). */
  hasNextOnBeat: boolean;
}

/**
 * Layout for the beats editor: which beat each syllable is on and where rests are shown.
 * Rests of a gap are shown after the previous on-beat syllable (and its trailing word
 * syllables), i.e. before any pickup syllables, matching the play-mode timing.
 */
export function computeBeatLayout(song: Song): Map<string, SyllableBeatLayout> {
  const items = [...syllablesInContext(song)];
  const end = totalBeats(song);
  const layout = new Map<string, SyllableBeatLayout>();
  const entry = (index: number) => {
    const id = items[index].syllable.id;
    let value = layout.get(id);
    if (!value) {
      value = { restsBefore: [], restsAfter: [], hasNextOnBeat: false };
      layout.set(id, value);
    }
    return value;
  };

  for (const gap of findGaps(items)) {
    const previousBeat = gap.previous !== undefined ? items[gap.previous].syllable.beat : undefined;
    const nextBeat = gap.next !== undefined ? items[gap.next].syllable.beat : undefined;
    if (gap.previous !== undefined && previousBeat !== undefined) {
      const value = entry(gap.previous);
      value.position = beatPosition(previousBeat, song.timeSignature);
      value.hasNextOnBeat = gap.next !== undefined;
    }
    const from = previousBeat !== undefined ? previousBeat + 1 : 0;
    const to = nextBeat ?? end;
    const owner = gap.next !== undefined ? items[gap.next].syllable.id : undefined;
    const rests = Array.from({ length: Math.max(0, to - from) }, (_, i) => ({
      ...beatPosition(from + i, song.timeSignature),
      owner,
    }));
    if (rests.length === 0) continue;
    const after = gap.trailing[gap.trailing.length - 1] ?? gap.previous;
    const before = gap.pickups[0] ?? gap.next;
    if (after !== undefined) entry(after).restsAfter.push(...rests);
    else if (before !== undefined) entry(before).restsBefore.push(...rests);
  }
  return layout;
}
