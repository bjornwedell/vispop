import { type SyllableInContext, syllablesInContext } from './song';
import type { MelodyEdit, Song } from './types';

/** Syllables between two consecutive on-beat syllables (indices into the syllable list). */
export interface Gap {
  previous?: number;
  next?: number;
  /** Off-beat syllables finishing the previous on-beat syllable's word. */
  trailing: number[];
  /** Other off-beat syllables, sung as a pickup into the next beat. */
  pickups: number[];
}

export function findGaps(items: SyllableInContext[]): Gap[] {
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

/**
 * Splits a beat between `count` notes: into the smallest power-of-two number of equal parts
 * that fits them, the first note taking what is left over. 2 notes: ½ + ½; 3 notes:
 * ½ + ¼ + ¼; 4 notes: four ¼; 5 notes: ½ + four ⅛.
 */
export function splitBeat(count: number): number[] {
  let parts = 1;
  while (parts < count) parts *= 2;
  return Array.from({ length: count }, (_, i) => (i === 0 ? parts - count + 1 : 1) / parts);
}

export interface NoteTiming {
  /** In beats (0 = first beat of bar 1). */
  start: number;
  /** In beats; a rest follows when the next note starts later. */
  length: number;
}

/**
 * Default timing of every syllable's note, in song order. An on-beat syllable shares its
 * beat with the off-beat syllables after it (all of them when the next beat has a syllable,
 * otherwise the rest of its word). Pickups share the beat before the next on-beat syllable
 * with a rest that starts it. Syllables after the last beat are eighths, half a beat apart.
 */
function defaultTimings(items: SyllableInContext[]): NoteTiming[] {
  const timings: NoteTiming[] = items.map((item) => ({ start: item.syllable.beat ?? 0, length: 1 }));
  /** Splits the beat starting at `beat` between the notes; `null` is a rest. */
  const fill = (beat: number, notes: (number | null)[]) => {
    const shares = splitBeat(notes.length);
    let start = beat;
    notes.forEach((index, i) => {
      if (index !== null) timings[index] = { start, length: shares[i] };
      start += shares[i];
    });
  };

  for (const gap of findGaps(items)) {
    const a = gap.previous !== undefined ? items[gap.previous].syllable.beat : undefined;
    const b = gap.next !== undefined ? items[gap.next].syllable.beat : undefined;
    if (gap.previous !== undefined && a !== undefined) {
      const sharing = b !== undefined && b - a <= 1 ? [...gap.trailing, ...gap.pickups] : gap.trailing;
      fill(a, [gap.previous, ...sharing]);
      if (sharing.length > gap.trailing.length) continue;
    }
    if (b !== undefined) {
      if (gap.pickups.length > 0) fill(b - 1, [null, ...gap.pickups]);
    } else {
      const start = a !== undefined ? a + 1 : 0;
      gap.pickups.forEach((index, i) => {
        timings[index] = { start: start + i / 2, length: 0.5 };
      });
    }
  }
  return timings;
}

export interface MelodyTiming extends NoteTiming {
  syllableId: string;
  defaultStart: number;
  defaultLength: number;
}

/** Smallest distance kept between note starts when old edits no longer fit. */
const MIN_GAP = 1 / 64;
const EPS = 1e-6;

/**
 * Start and length of every syllable's note in song order: the defaults with the user's
 * edits applied. Edits are kept relative to the default start, so they follow the syllable
 * when its beat changes; notes are kept in order and never overlap.
 */
export function computeMelodyTiming(
  song: Song,
  items: SyllableInContext[] = [...syllablesInContext(song)],
): MelodyTiming[] {
  const defaults = defaultTimings(items);
  const notes = items.map((item, i) => {
    const edit = song.melody?.[item.syllable.id];
    const { start, length } = defaults[i];
    return {
      syllableId: item.syllable.id,
      start: start + (edit?.shift ?? 0),
      length: edit?.length ?? length,
      defaultStart: start,
      defaultLength: length,
    };
  });
  notes.forEach((note, i) => {
    if (i > 0) note.start = Math.max(note.start, notes[i - 1].start + MIN_GAP);
  });
  notes.forEach((note, i) => {
    const next = notes[i + 1];
    if (next) note.length = Math.min(note.length, next.start - note.start);
  });
  return notes;
}

/** The time grid for moving notes: a sixteenth note, in beats. */
export const gridStep = (song: Song) => Math.max(1, song.timeSignature.beatUnit) / 16;

/** The grid point after (direction 1) or before (-1) `position`. */
export function nextGridPoint(position: number, step: number, direction: number): number {
  return direction > 0
    ? (Math.floor(position / step + EPS) + 1) * step
    : (Math.ceil(position / step - EPS) - 1) * step;
}

/** Writes new timings as edits, dropping values that equal the default. */
function writeTimings(
  song: Song,
  notes: MelodyTiming[],
  changes: Map<string, Partial<NoteTiming>>,
): Song {
  const melody = { ...song.melody };
  for (const [id, change] of changes) {
    const note = notes.find((n) => n.syllableId === id);
    if (!note) continue;
    const edit: MelodyEdit = { ...melody[id] };
    if (change.start !== undefined) {
      const shift = change.start - note.defaultStart;
      if (Math.abs(shift) < EPS) delete edit.shift;
      else edit.shift = shift;
    }
    if (change.length !== undefined) {
      if (Math.abs(change.length - note.defaultLength) < EPS) delete edit.length;
      else edit.length = change.length;
    }
    if (Object.keys(edit).length > 0) melody[id] = edit;
    else delete melody[id];
  }
  return { ...song, melody };
}

/**
 * Moves the start of a note to `target` (beats). The note can't pass its neighbours and
 * notes can't start before the pickup beat (-1). Its end stays where the next note starts
 * (legato); otherwise it keeps its length, shortened if it would reach the next note. A
 * previous note that ended where this one started, or would overlap it, ends at `target`.
 * Returns the song unchanged if the move is not possible.
 */
export function moveNoteTo(song: Song, syllableId: string, target: number): Song {
  const notes = computeMelodyTiming(song);
  const index = notes.findIndex((n) => n.syllableId === syllableId);
  if (index < 0) return song;
  const note = notes[index];
  const previous = notes[index - 1];
  const next = notes[index + 1];
  const end = note.start + note.length;
  const legato = next !== undefined && Math.abs(end - next.start) < EPS;
  const low = previous ? previous.start + EPS : Math.min(-1, note.start) - EPS;
  const high = (legato ? end : (next?.start ?? Number.POSITIVE_INFINITY)) - EPS;
  if (target <= low || target >= high || Math.abs(target - note.start) < EPS) return song;

  const newEnd = legato ? end : Math.min(target + note.length, next?.start ?? Number.POSITIVE_INFINITY);
  const changes = new Map<string, Partial<NoteTiming>>([
    [syllableId, { start: target, length: newEnd - target }],
  ]);
  if (previous) {
    const previousEnd = previous.start + previous.length;
    if (Math.abs(previousEnd - note.start) < EPS || previousEnd > target) {
      changes.set(previous.syllableId, { length: target - previous.start });
    }
  }
  return writeTimings(song, notes, changes);
}

/** Moves a note one grid step later (direction 1) or earlier (-1), see moveNoteTo. */
export function moveNote(song: Song, syllableId: string, direction: number): Song {
  const note = computeMelodyTiming(song).find((n) => n.syllableId === syllableId);
  if (!note) return song;
  return moveNoteTo(song, syllableId, nextGridPoint(note.start, gridStep(song), direction));
}

/**
 * Makes a note one grid step longer (direction 1) or shorter (-1) by moving its end. It
 * can't reach past the start of the next note.
 */
export function resizeNote(song: Song, syllableId: string, direction: number): Song {
  const notes = computeMelodyTiming(song);
  const index = notes.findIndex((n) => n.syllableId === syllableId);
  if (index < 0) return song;
  const note = notes[index];
  const next = notes[index + 1];
  const end = nextGridPoint(note.start + note.length, gridStep(song), direction);
  if (end <= note.start + EPS || (next && end > next.start + EPS)) return song;
  return writeTimings(song, notes, new Map([[syllableId, { length: end - note.start }]]));
}
