import type { BeatNotes, StaffNote } from './noteTrack';

/** A note value: `base` 1 = whole, 2 = half, 4 = quarter … 64; `dots` 0 or 1. */
export interface NoteValue {
  base: number;
  dots: number;
}

/** Something drawn on a staff: a note/chord, or a rest when `notes` is empty. */
export interface StaffEvent {
  /** In beats. */
  position: number;
  notes: StaffNote[];
  value: NoteValue;
  /** A rest for a whole empty bar, drawn as a whole rest centred at `position`. */
  wholeBar?: boolean;
  /** Tied to the next event of the same note. */
  tie?: boolean;
  /** The melody note this is (part of). */
  syllableId?: string;
}

/** Notes, key signatures and key changes of one staff. */
export interface EventStaff {
  events: StaffEvent[];
  keyChanges: { beat: number; key: { id: string; fifths: number } }[];
}

const EPS = 1e-6;

/** Length of a note value in whole notes. */
export const wholes = ({ base, dots }: NoteValue) => (dots ? 1.5 : 1) / base;

const VALUES: NoteValue[] = [1, 2, 4, 8, 16, 32, 64]
  .flatMap((base) => [
    { base, dots: 1 },
    { base, dots: 0 },
  ])
  .filter((v) => v.base < 64 || v.dots === 0)
  .sort((a, b) => wholes(b) - wholes(a));

/**
 * Note values that add up to `length` (in whole notes), longest first: ⅜ is a dotted
 * quarter, 5⁄16 a quarter tied to a sixteenth. What is shorter than a 64th is dropped.
 */
export function splitDuration(length: number): NoteValue[] {
  const values: NoteValue[] = [];
  let left = length;
  for (;;) {
    const value = VALUES.find((v) => wholes(v) <= left + EPS);
    if (!value) return values;
    values.push(value);
    left -= wholes(value);
  }
}

/** A chord staff: the notes of every beat, one beat long. */
export const chordEvents = (track: BeatNotes[], beatUnit: number): StaffEvent[] =>
  track.map(({ beat, notes }) => ({ position: beat, notes, value: { base: beatUnit, dots: 0 } }));
