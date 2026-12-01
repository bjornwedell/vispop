import { beatsPerBar, totalBeats } from '../grid';
import type { Song } from '../types';
import { parseChord } from './chord';
import { computeKeyChanges, type KeyChange, signatureAccidentals } from './key';
import { type Interval, type Note, placeNote, transpose } from './notes';
import { transposeKey } from './transposition';
import { voiceBass, voiceChord } from './voicing';

export interface StaffNote extends Note {
  /** Accidental to draw (0 = natural sign), or undefined when none is needed. */
  sign?: number;
}

export interface BeatNotes {
  beat: number;
  notes: StaffNote[];
}

export interface Staff {
  track: BeatNotes[];
  /** Same beats as computeKeyChanges(song), with the (written) keys of this staff. */
  keyChanges: KeyChange[];
}

/**
 * Transposes a note with the interval chosen for the written key. Notes outside the key can
 * get double accidentals that way (C -> E𝄫 in D♭); then the plain interval is used (C -> D).
 */
export function transposeNote(note: Note, keyInterval: Interval, plainInterval: Interval): Note {
  const inKey = transpose(note, keyInterval);
  const plain = transpose(note, plainInterval);
  const spelling = Math.abs(inKey.accidental) > 1 && Math.abs(plain.accidental) < Math.abs(inKey.accidental) ? plain : inKey;
  return placeNote(spelling, note.midi + keyInterval[0]);
}

/** Full chord voicings (treble clef) or only the bass note of each chord (bass clef). */
export type StaffPart = 'chords' | 'bass';

/**
 * The notes to show on every beat: the voicing of the latest chord (none before the first
 * chord or after N.C.), transposed from concert pitch by `interval` for transposing
 * instruments. Voicings are chosen in concert pitch so all staves move the same way.
 * With `part` 'bass' only the bass note is shown: the root, or the bass of a slash chord.
 *
 * Accidentals follow notation rules: shown when they differ from what is in effect at that
 * staff position – the key signature, or an earlier accidental in the same bar. A key change
 * starts afresh from the new key signature.
 */
export function computeStaff(
  song: Song,
  interval: Interval = [0, 0],
  part: StaffPart = 'chords',
): Staff {
  const perBar = beatsPerBar(song);
  const keyChanges = computeKeyChanges(song).map((change) => {
    const written = transposeKey(change.key, interval);
    return { beat: change.beat, key: written.key, interval: written.interval };
  });
  const track: BeatNotes[] = [];
  let current: Note[] | null = null;
  let previous: Note[] | null = null;
  let segment = keyChanges[0];
  let signature = signatureAccidentals(segment.key.fifths);
  let inEffect = new Map<number, number>();

  for (let beat = 0; beat < totalBeats(song); beat++) {
    const keyChange = keyChanges.find((change) => change.beat === beat);
    if (keyChange) {
      segment = keyChange;
      signature = signatureAccidentals(keyChange.key.fifths);
    }
    if (keyChange || beat % perBar === 0) inEffect = new Map();
    const symbol = song.chords[beat];
    if (symbol !== undefined) {
      const chord = parseChord(symbol, song.chordNames ?? 'sv');
      if (!chord || chord.tones.length === 0) current = null;
      else if (part === 'bass') current = [voiceBass(chord, previous?.[0] ?? null)];
      else current = voiceChord(chord, previous);
      if (current) previous = current;
    }
    if (!current) continue;
    const notes = current.map((concert) => {
      const note = transposeNote(concert, segment.interval, interval);
      const shown = inEffect.get(note.step) ?? signature[note.letter];
      inEffect.set(note.step, note.accidental);
      return note.accidental === shown ? note : { ...note, sign: note.accidental };
    });
    track.push({ beat, notes });
  }
  return { track, keyChanges: keyChanges.map(({ beat, key }) => ({ beat, key })) };
}

/** Concert-pitch notes per beat. */
export const computeNoteTrack = (song: Song): BeatNotes[] => computeStaff(song).track;
