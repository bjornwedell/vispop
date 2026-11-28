import { getKey, type Key, KEYS } from './key';
import { type Interval, type Spelling, transpose } from './notes';

/** A staff variant: concert pitch, or the written part for a transposing instrument. */
export interface Transposition {
  id: string;
  /** Short name used in the legend, e.g. "B♭". */
  name: string;
  description: string;
  /** From concert pitch to written pitch (e.g. B♭ instruments: up a major second). */
  interval: Interval;
}

export const TRANSPOSITIONS: Transposition[] = [
  { id: 'C', name: 'Concert', description: 'Concert pitch', interval: [0, 0] },
  {
    id: 'Bb',
    name: 'B♭',
    description: 'B♭ instruments: clarinet, trumpet, soprano/tenor sax',
    interval: [2, 1],
  },
  { id: 'Eb', name: 'E♭', description: 'E♭ instruments: alto/baritone sax', interval: [9, 5] },
  { id: 'F', name: 'F', description: 'F instruments: horn', interval: [7, 4] },
  { id: 'A', name: 'A', description: 'A instruments: A clarinet', interval: [3, 2] },
];

export const CONCERT = TRANSPOSITIONS[0];

export const getTransposition = (id: string) => TRANSPOSITIONS.find((t) => t.id === id);

const LETTERS = 'CDEFGAB';

function tonicOf(key: Key): Spelling {
  const accidental = key.id[1] === '#' ? 1 : key.id[1] === 'b' ? -1 : 0;
  return { letter: LETTERS.indexOf(key.id[0]), accidental };
}

const keyIdOf = (tonic: Spelling, minor: boolean) =>
  LETTERS[tonic.letter] +
  (tonic.accidental > 0 ? '#' : 'b').repeat(Math.abs(tonic.accidental)) +
  (minor ? 'm' : '');

/**
 * The written key for `key` and the interval to use for its notes. When the plain
 * interval gives an awkward key (C# instead of D♭, or no real key at all), the
 * enharmonic interval (e.g. a diminished third instead of a major second) is used.
 */
export function transposeKey(key: Key, interval: Interval): { key: Key; interval: Interval } {
  const [semitones, degrees] = interval;
  const candidates: Interval[] = [interval, [semitones, degrees + 1], [semitones, degrees - 1]];
  let best: { key: Key; interval: Interval } | null = null;
  for (const candidate of candidates) {
    const id = keyIdOf(transpose(tonicOf(key), candidate), key.minor);
    const written = KEYS.find((k) => k.id === id);
    if (written && (!best || Math.abs(written.fifths) < Math.abs(best.key.fifths) - 1)) {
      best = { key: written, interval: candidate };
    }
  }
  return best ?? { key: getKey(undefined), interval };
}
