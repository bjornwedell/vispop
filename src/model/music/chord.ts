import type { ChordNames } from '../types';
import { type Interval, pitchClass, type Spelling, transpose } from './notes';

export interface ParsedChord {
  root: Spelling;
  /** Chord tones from the root upwards, one per pitch class. */
  tones: Spelling[];
  /** Bass note of a slash chord (C/E). */
  bass?: Spelling;
}

const P1: Interval = [0, 0];
const M2: Interval = [2, 1];
const m3: Interval = [3, 2];
const M3: Interval = [4, 2];
const P4: Interval = [5, 3];
const d5: Interval = [6, 4];
const P5: Interval = [7, 4];
const A5: Interval = [8, 4];
const M6: Interval = [9, 5];
const d7: Interval = [9, 6];
const m7: Interval = [10, 6];
const M7: Interval = [11, 6];
const m9: Interval = [1, 1];
const M9: Interval = [2, 1];
const A9: Interval = [3, 1];
const P11: Interval = [5, 3];
const A11: Interval = [6, 3];
const m13: Interval = [8, 5];
const M13: Interval = [9, 5];

const LETTERS: Record<string, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6, H: 6 };

/** Reads a note name at the start of `text`; returns it and the number of chars used. */
export function parseNoteName(text: string, names: ChordNames): [Spelling, number] | null {
  const letter = LETTERS[text[0]];
  if (letter === undefined) return null;
  let accidental = 0;
  let length = 1;
  const next = text[1];
  if (next === '#' || next === '♯') {
    accidental = 1;
    length = 2;
  } else if (next === 'b' || next === '♭') {
    accidental = -1;
    length = 2;
  }
  if (text[0] === 'B' && names === 'sv') {
    // Swedish: B is B♭ (and "Bb" means the same); B# would be H.
    accidental = accidental === 1 ? 0 : -1;
  }
  return [{ letter, accidental }, length];
}

/** Intervals above the root for a chord quality like "m7", "maj9", "7b9", "sus4", "dim7". */
function qualityIntervals(quality: string): Interval[] {
  let s = quality.replace(/[()\s,]/g, '');
  const take = (pattern: RegExp) => {
    const match = s.match(pattern);
    if (match) s = s.slice(match[0].length);
    return match;
  };

  let third: Interval | null = M3;
  let fifth: Interval | null = P5;
  let seventh: Interval | null = null;
  let sus: Interval | null = null;
  let majorSeventh = false;
  let diminished = false;
  const extensions = new Map<number, Interval>(); // by degree

  const applyNumber = (n: string) => {
    if (n === '5') third = null;
    else if (n === '6') extensions.set(5, M6);
    else if (n === '69') {
      extensions.set(5, M6);
      extensions.set(1, M9);
    } else if (n === '2') extensions.set(1, M2);
    else if (n === '4') {
      third = null;
      sus = P4;
    } else {
      seventh ??= majorSeventh ? M7 : diminished ? d7 : m7;
      if (n === '9' || n === '11' || n === '13') extensions.set(1, M9);
      if (n === '11') extensions.set(3, P11);
      if (n === '13') extensions.set(5, M13);
    }
  };

  if (take(/^(maj|Maj|MA|M|Δ|△)/)) majorSeventh = true;
  else if (take(/^(min|mi|m|-)/)) {
    third = m3;
    if (take(/^(maj|Maj|M|Δ)/)) majorSeventh = true;
  } else if (take(/^(dim|°|o)/)) {
    third = m3;
    fifth = d5;
    diminished = true;
  } else if (take(/^ø/)) {
    third = m3;
    fifth = d5;
    seventh = m7;
  } else if (take(/^(aug|\+)/)) fifth = A5;

  const number = take(/^(13|11|69|9|7|6|5|4|2)/);
  if (number) applyNumber(number[0]);

  while (s.length > 0) {
    let match: RegExpMatchArray | null;
    if (take(/^sus2/)) {
      third = null;
      sus = M2;
    } else if (take(/^sus4?/)) {
      third = null;
      sus = P4;
    } else if ((match = take(/^add(13|11|9|6|4|2)/))) {
      const added: Record<string, [number, Interval]> = {
        '2': [1, M2],
        '9': [1, M9],
        '4': [3, P4],
        '11': [3, P11],
        '6': [5, M6],
        '13': [5, M13],
      };
      const [degree, interval] = added[match[1]];
      extensions.set(degree, interval);
    } else if ((match = take(/^([b♭#♯+-])(13|11|9|5)/))) {
      const flat = match[1] === 'b' || match[1] === '♭' || match[1] === '-';
      if (match[2] === '5') fifth = flat ? d5 : A5;
      else if (match[2] === '9') extensions.set(1, flat ? m9 : A9);
      else if (match[2] === '11') extensions.set(3, flat ? P11 : A11);
      else extensions.set(5, flat ? m13 : M13);
    } else if (take(/^(maj|Maj|M|Δ|△)7?/)) {
      seventh = M7;
    } else if ((match = take(/^(13|11|9|7|6)/))) {
      applyNumber(match[1]);
    } else {
      s = s.slice(1);
    }
  }

  const intervals = [P1, third, sus, fifth, seventh, ...extensions.values()].filter(
    (i): i is Interval => i !== null,
  );
  // Big extended chords: leave out the fifth to keep them readable.
  return intervals.length > 5 ? intervals.filter((i) => i !== fifth) : intervals;
}

/**
 * Interprets a chord symbol as notes, e.g. "Cm" -> C E♭ G, "D#m7" -> D# F# A# C#,
 * "G/H" -> G B D over B. Returns null for N.C. and anything that is not a chord.
 */
export function parseChord(symbol: string, names: ChordNames = 'sv'): ParsedChord | null {
  const text = symbol.trim();
  if (/^N\.?C\.?$/i.test(text)) return null;
  const slash = text.lastIndexOf('/');
  const main = slash > 0 ? text.slice(0, slash) : text;
  const rootName = parseNoteName(main, names);
  if (!rootName) return null;
  const [root, length] = rootName;

  const tones: Spelling[] = [];
  for (const interval of qualityIntervals(main.slice(length))) {
    const tone = transpose(root, interval);
    if (!tones.some((t) => pitchClass(t) === pitchClass(tone))) tones.push(tone);
  }
  const bassName = slash > 0 ? parseNoteName(text.slice(slash + 1), names) : null;
  return bassName ? { root, tones, bass: bassName[0] } : { root, tones };
}
