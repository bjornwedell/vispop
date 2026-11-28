import { type BeatPosition, beatPosition, totalBars, totalBeats } from './grid';
import { type SyllableInContext, syllablesInContext } from './song';
import type { Song } from './types';

export interface TimelineSyllable {
  id: string;
  /** Syllable text with a trailing hyphen when the word continues. */
  displayText: string;
  /** Position in beats. On-beat syllables get whole beats; off-beat ones lie in between. */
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

/** Syllables between two consecutive on-beat syllables (indices into the syllable list). */
interface Gap {
  previous?: number;
  next?: number;
  /** Off-beat syllables finishing the previous on-beat syllable's word. */
  trailing: number[];
  /** Other off-beat syllables, sung as a pickup into the next beat. */
  pickups: number[];
}

function findGaps(items: SyllableInContext[]): Gap[] {
  const gaps: Gap[] = [];
  let gap: Gap = { trailing: [], pickups: [] };
  items.forEach((item, index) => {
    if (item.syllable.beat !== undefined) {
      gaps.push({ ...gap, next: index });
      gap = { previous: index, trailing: [], pickups: [] };
      return;
    }
    const continuesWord =
      gap.previous !== undefined &&
      gap.pickups.length === 0 &&
      items[index - 1].wordId === item.wordId;
    (continuesWord ? gap.trailing : gap.pickups).push(index);
  });
  gaps.push(gap);
  return gaps;
}

const spread = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => from + (i + 1) / (count + 1));

function syllablePositions(items: SyllableInContext[], gaps: Gap[]): number[] {
  const positions: number[] = items.map((item) => item.syllable.beat ?? 0);
  const assign = (indices: number[], values: number[]) =>
    indices.forEach((index, i) => {
      positions[index] = values[i];
    });

  for (const gap of gaps) {
    const a = gap.previous !== undefined ? positions[gap.previous] : undefined;
    const b = gap.next !== undefined ? positions[gap.next] : undefined;
    if (a !== undefined && b !== undefined && b - a <= 1) {
      const all = [...gap.trailing, ...gap.pickups];
      assign(all, spread(a, all.length));
      continue;
    }
    if (a !== undefined) assign(gap.trailing, spread(a, gap.trailing.length));
    if (b !== undefined) {
      assign(gap.pickups, spread(b - 1, gap.pickups.length));
    } else {
      // Syllables after the last beat (not synced yet, or no beats at all): half a beat apart.
      const start = a !== undefined ? a + 1 : 0;
      assign(
        gap.pickups,
        gap.pickups.map((_, i) => start + i / 2),
      );
    }
  }
  return positions;
}

export function computeTimeline(song: Song): Timeline {
  const items = [...syllablesInContext(song)];
  const positions = syllablePositions(items, findGaps(items));
  const syllables = items.map((item, i) => ({
    id: item.syllable.id,
    displayText: item.displayText,
    beat: positions[i],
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
