/** Semitones of the natural notes C D E F G A B (letter index 0..6). */
export const NATURAL = [0, 2, 4, 5, 7, 9, 11];

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** A note name: letter (0 = C … 6 = B) and accidental (-1 = flat, 1 = sharp, ±2 double). */
export interface Spelling {
  letter: number;
  accidental: number;
}

/** A spelled note at a pitch. `step` is the diatonic staff position (C4 = 28, E4 = 30). */
export interface Note extends Spelling {
  midi: number;
  step: number;
}

export const pitchClass = (p: Spelling) => mod(NATURAL[p.letter] + p.accidental, 12);

/** An interval as semitones plus letter steps, so that e.g. D# + major third = F𝄪. */
export type Interval = readonly [semitones: number, degrees: number];

export function transpose(p: Spelling, [semitones, degrees]: Interval): Spelling {
  const letter = mod(p.letter + degrees, 7);
  const target = pitchClass(p) + semitones;
  // Accidental in -6..5 relative to the natural letter.
  const accidental = mod(target - NATURAL[letter] + 6, 12) - 6;
  return { letter, accidental };
}

/** The note with spelling `p` at pitch `midi` (which must have the same pitch class). */
export function placeNote(p: Spelling, midi: number): Note {
  const octave = Math.floor((midi - NATURAL[p.letter] - p.accidental) / 12) - 1;
  return { ...p, midi, step: p.letter + 7 * octave };
}

/** Lowest pitch of the given pitch class that is strictly above `midi`. */
export const nextAbove = (pc: number, midi: number) => midi + 1 + mod(pc - midi - 1, 12);
