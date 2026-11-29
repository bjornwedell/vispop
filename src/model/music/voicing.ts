import type { ParsedChord } from './chord';
import { nextAbove, type Note, pitchClass, placeNote } from './notes';

/** Pitch range for voicings on a treble staff (G3 … E6) and the preferred center (F4). */
const LOWEST = 55;
const HIGHEST = 88;
const COMFORT_LOW = 57;
const COMFORT_HIGH = 81;
const CENTER = 65;

const average = (notes: number[]) => notes.reduce((a, b) => a + b, 0) / notes.length;

/** How far the voices move: each note to the nearest note of the other chord, both ways. */
function movement(from: number[], to: number[]): number {
  const nearest = (x: number, list: number[]) => Math.min(...list.map((y) => Math.abs(x - y)));
  return (
    to.reduce((sum, x) => sum + nearest(x, from), 0) +
    from.reduce((sum, x) => sum + nearest(x, to), 0)
  );
}

function cost(candidate: number[], previous: number[] | null): number {
  const low = candidate[0];
  const high = candidate[candidate.length - 1];
  const range =
    Math.max(0, COMFORT_LOW - low) * 0.5 + Math.max(0, high - COMFORT_HIGH) * 0.5;
  const center = Math.abs(average(candidate) - CENTER);
  return previous ? movement(previous, candidate) + range + center * 0.2 : center + range;
}

/**
 * Picks a close-position voicing of the chord. With a previous chord, the inversion and
 * octave that move the voices the least are chosen (smooth voice leading). A slash-chord
 * bass is the lowest note: an inversion if it is a chord tone, otherwise added below.
 */
export function voiceChord(chord: ParsedChord, previous: Note[] | null): Note[] {
  const tones = chord.tones;
  const bassPc = chord.bass ? pitchClass(chord.bass) : undefined;
  const bassInChord = bassPc !== undefined && tones.some((t) => pitchClass(t) === bassPc);
  const previousMidi = previous?.map((n) => n.midi) ?? null;

  let best: Note[] = [];
  let bestCost = Number.POSITIVE_INFINITY;
  tones.forEach((_, inversion) => {
    const order = [...tones.slice(inversion), ...tones.slice(0, inversion)];
    if (bassInChord && pitchClass(order[0]) !== bassPc) return;
    for (let start = LOWEST; start < LOWEST + 24; start++) {
      if (start % 12 !== pitchClass(order[0])) continue;
      const midi = [start];
      for (const tone of order.slice(1)) midi.push(nextAbove(pitchClass(tone), midi[midi.length - 1]));
      if (midi[midi.length - 1] > HIGHEST) continue;
      const value = cost(midi, previousMidi);
      if (value < bestCost) {
        bestCost = value;
        best = order.map((tone, i) => placeNote(tone, midi[i]));
      }
    }
  });

  if (chord.bass && bassPc !== undefined && !bassInChord && best.length > 0) {
    // Not a chord tone, so it differs from the lowest note's pitch class: 1..11 semitones below.
    const below = (((best[0].midi - bassPc) % 12) + 12) % 12;
    best = [placeNote(chord.bass, best[0].midi - below), ...best];
  }
  return best;
}

/** Bass range on a bass staff (E2 … G3) and its center (C3). */
const BASS_LOWEST = 40;
const BASS_HIGHEST = 55;
const BASS_CENTER = 48;

/**
 * The bass note of a chord: the slash-chord bass, otherwise the root. The octave closest
 * to the previous bass note is chosen, leaning towards the middle of the bass staff.
 */
export function voiceBass(chord: ParsedChord, previous: Note | null): Note {
  const spelling = chord.bass ?? chord.root;
  const pc = pitchClass(spelling);
  const from = previous?.midi ?? BASS_CENTER;
  let best = BASS_LOWEST;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let midi = BASS_LOWEST; midi <= BASS_HIGHEST; midi++) {
    if (midi % 12 !== pc) continue;
    const value = Math.abs(midi - from) + 0.3 * Math.abs(midi - BASS_CENTER);
    if (value < bestCost) {
      bestCost = value;
      best = midi;
    }
  }
  return placeNote(spelling, best);
}
