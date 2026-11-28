import { beatsPerBar, totalBeats } from '../grid';
import type { Song } from '../types';
import { parseChord } from './chord';
import { computeKeyChanges, signatureAccidentals } from './key';
import type { Note } from './notes';
import { voiceChord } from './voicing';

export interface StaffNote extends Note {
  /** Accidental to draw (0 = natural sign), or undefined when none is needed. */
  sign?: number;
}

export interface BeatNotes {
  beat: number;
  notes: StaffNote[];
}

/**
 * The notes to show on every beat: the voicing of the latest chord (none before the first
 * chord or after N.C.). Accidentals follow notation rules: shown when they differ from what
 * is in effect at that staff position – the key signature, or an earlier accidental in the
 * same bar. A key change starts afresh from the new key signature.
 */
export function computeNoteTrack(song: Song): BeatNotes[] {
  const perBar = beatsPerBar(song);
  const result: BeatNotes[] = [];
  let current: Note[] | null = null;
  let previous: Note[] | null = null;
  const keyChanges = computeKeyChanges(song);
  let signature = signatureAccidentals(keyChanges[0].key.fifths);
  let inEffect = new Map<number, number>();

  for (let beat = 0; beat < totalBeats(song); beat++) {
    const keyChange = keyChanges.find((change) => change.beat === beat);
    if (keyChange) signature = signatureAccidentals(keyChange.key.fifths);
    if (keyChange || beat % perBar === 0) inEffect = new Map();
    const symbol = song.chords[beat];
    if (symbol !== undefined) {
      const chord = parseChord(symbol, song.chordNames ?? 'sv');
      current = chord && chord.tones.length > 0 ? voiceChord(chord, previous) : null;
      if (current) previous = current;
    }
    if (!current) continue;
    const notes = current.map((note) => {
      const shown = inEffect.get(note.step) ?? signature[note.letter];
      inEffect.set(note.step, note.accidental);
      return note.accidental === shown ? { ...note } : { ...note, sign: note.accidental };
    });
    result.push({ beat, notes });
  }
  return result;
}
