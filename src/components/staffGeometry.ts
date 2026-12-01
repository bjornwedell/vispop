import type { StaffNote } from '../model/music/noteTrack';
import type { NoteValue } from '../model/music/staffEvents';

/**
 * Staff geometry in staff units. Everything scales with the line gap; STAFF_BOTTOM is the
 * y of the bottom line (E4) and must match the stage layout in PlayView.module.css. The
 * printed score draws the same geometry scaled down.
 */
export const STAFF_GAP = 13;
export const STAFF_BOTTOM = 282;
/** Vertical distance between stacked staves (concert and transposed). */
export const STAFF_SPACING = 10 * STAFF_GAP;
export const STAFF_TOP = STAFF_BOTTOM - 4 * STAFF_GAP;
const STEP = STAFF_GAP / 2;
export const E4 = 30;
export const B4 = 34;
export const RX = 0.6 * STAFF_GAP;
export const RY = 0.43 * STAFF_GAP;
const STEM = 3.5 * STAFF_GAP;
export const LEDGER_EXTRA = 0.35 * STAFF_GAP;
export const CLEF_SIZE = 6 * STAFF_GAP;
/** Accidentals are drawn a bit larger than engraving standard, for reading at a distance. */
export const ACCIDENTAL_SIZE = 2.1 * STAFF_GAP;
const ACCIDENTAL_WIDTH = 0.9 * STAFF_GAP;
/** Baseline offset that centers ♯/♭/♮ on their staff position. */
export const ACCIDENTAL_DY = 0.3 * ACCIDENTAL_SIZE;
/** Notes are drawn slightly right of the beat so they start where the syllable starts. */
export const OFFSET = RX + 1;
const FLAG_WIDTH = 0.9 * STAFF_GAP;
export const DOT_R = 0.17 * STAFF_GAP;
const DOT_GAP = 0.45 * STAFF_GAP;
/** Half the width of a rest. */
export const REST_HALF = RX;

export const staffY = (step: number) => STAFF_BOTTOM - (step - E4) * STEP;

export type Clef = 'treble' | 'bass';

/**
 * Notes are drawn at treble clef positions; bass clef notes are moved up 12 steps so that
 * G2 lands on the bottom line. Key signatures sit one line lower in bass clef.
 */
export const NOTE_SHIFT: Record<Clef, number> = { treble: 0, bass: 12 };
export const SIGNATURE_SHIFT: Record<Clef, number> = { treble: 0, bass: -2 };
export const CLEF_GLYPH: Record<Clef, string> = { treble: '𝄞', bass: '𝄢' };
/** The G clef reaches above and below the staff, so it is drawn larger than the F clef. */
export const CLEF_FONT_SIZE: Record<Clef, number> = { treble: 9.5 * STAFF_GAP, bass: CLEF_SIZE };
export const CLEF_Y: Record<Clef, number> = {
  // The curl of the G clef wraps around the G line.
  treble: staffY(E4 + 2) + 0.21 * CLEF_FONT_SIZE.treble,
  // The two dots of the F clef straddle the F line.
  bass: staffY(E4 + 6) + 0.45 * CLEF_SIZE,
};
/** Where the key signature starts, right of the clef. */
export const SIGNATURE_X = 0.7 * CLEF_SIZE;

export const SIGNS: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '♮', 1: '♯', 2: '𝄪' };

export const SIGNATURE_SPACING = 0.8 * STAFF_GAP;

/** Width of a key signature (or of the naturals cancelling `cancel` when changing to C/Am). */
export const signatureWidth = (fifths: number, cancel = 0) =>
  Math.abs(fifths === 0 ? cancel : fifths) * SIGNATURE_SPACING;

/** The notes as drawn on a staff with `clef` (bass clef notes move up). */
export const clefNotes = (notes: StaffNote[], clef: Clef): StaffNote[] =>
  notes.map((note) => ({ ...note, step: note.step + NOTE_SHIFT[clef] }));

export interface ChordShape {
  stemUp: boolean;
  low: number;
  high: number;
  hollow: boolean;
  stem: boolean;
  flags: number;
  dots: number;
  /** Note heads; seconds move every other head to the other side of the stem. */
  heads: { note: StaffNote; dx: number }[];
  /** Accidentals stacked in columns to the left, so they don't collide. */
  accidentals: { note: StaffNote; column: number }[];
  /** dx of the leftmost head (0 or negative). */
  leftmost: number;
}

export function chordShape(notes: StaffNote[], value: NoteValue): ChordShape {
  const steps = notes.map((n) => n.step);
  const low = Math.min(...steps);
  const high = Math.max(...steps);
  const stemUp = (low + high) / 2 < B4;

  const sorted = [...notes].sort((a, b) => (stemUp ? a.step - b.step : b.step - a.step));
  const heads = sorted.map((note) => ({ note, dx: 0 }));
  heads.forEach((head, i) => {
    const previous = heads[i - 1];
    if (previous && Math.abs(head.note.step - previous.note.step) === 1 && previous.dx === 0) {
      head.dx = stemUp ? 2 * RX : -2 * RX;
    }
  });

  const columns: number[][] = [];
  const accidentals = [...notes]
    .filter((n) => n.sign !== undefined)
    .sort((a, b) => b.step - a.step)
    .map((note) => {
      let column = 0;
      while (columns[column]?.some((step) => Math.abs(step - note.step) < 6)) column++;
      (columns[column] ??= []).push(note.step);
      return { note, column };
    });

  return {
    stemUp,
    low,
    high,
    hollow: value.base <= 2,
    stem: value.base >= 2,
    flags: value.base >= 8 ? Math.round(Math.log2(value.base)) - 2 : 0,
    dots: value.dots,
    heads,
    accidentals,
    leftmost: Math.min(0, ...heads.map((h) => h.dx)),
  };
}

/** Geometry of a chord drawn for beat position x (in staff units). */
export function chordGeometry(shape: ChordShape, x: number) {
  const cx = x + OFFSET;
  const stemX = shape.stemUp ? cx + RX - 0.7 : cx - RX + 0.7;
  return {
    cx,
    stemX,
    stemFrom: shape.stemUp ? staffY(shape.low) : staffY(shape.high),
    stemTo:
      (shape.stemUp ? staffY(shape.high) - STEM : staffY(shape.low) + STEM) +
      // Room for more than two flags.
      Math.max(0, shape.flags - 2) * 0.7 * STAFF_GAP * (shape.stemUp ? -1 : 1),
    /** x of the augmentation dots. */
    dotX: cx + Math.max(...shape.heads.map((h) => h.dx)) + RX + DOT_GAP,
    /** x of the right edge of the accidentals in `column` (they are drawn right-aligned). */
    accidentalX: (column: number) =>
      cx + shape.leftmost - RX - 0.3 * STAFF_GAP - column * ACCIDENTAL_WIDTH,
  };
}

/** y of the augmentation dot of a note: in the space, moved up from a line. */
export const dotY = (step: number) => staffY((step - E4) % 2 === 0 ? step + 1 : step);

/**
 * How far a chord drawn at beat position 0 reaches to the left (accidentals, ledger lines)
 * and to the right (heads, flags, dots), in staff units. An empty chord is a rest.
 */
export function chordExtent(notes: StaffNote[], value: NoteValue): { left: number; right: number } {
  if (notes.length === 0) return { left: 0, right: OFFSET + REST_HALF };
  const shape = chordShape(notes, value);
  const geometry = chordGeometry(shape, 0);
  const columns = Math.max(-1, ...shape.accidentals.map((a) => a.column)) + 1;
  const accidentalsLeft = columns > 0 ? geometry.accidentalX(columns - 1) - ACCIDENTAL_WIDTH : 0;
  const headsLeft = geometry.cx + shape.leftmost - RX - LEDGER_EXTRA;
  const headsRight = geometry.cx + Math.max(...shape.heads.map((h) => h.dx)) + RX + LEDGER_EXTRA;
  const flagRight = shape.flags > 0 && shape.stemUp ? geometry.stemX + FLAG_WIDTH : 0;
  const dotRight = shape.dots > 0 ? geometry.dotX + DOT_R : 0;
  return {
    left: Math.max(0, -Math.min(accidentalsLeft, headsLeft)),
    right: Math.max(headsRight, flagRight, dotRight),
  };
}
