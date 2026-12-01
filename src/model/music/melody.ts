import { beatsPerBar, totalBeats } from '../grid';
import { computeMelodyTiming, type MelodyTiming } from '../melodyTiming';
import type { Pitch, Song } from '../types';
import { computeKeyChanges, keyAt, signatureAccidentals } from './key';
import { type Interval, NATURAL, type Note, placeNote, type Spelling } from './notes';
import { computeStaff, type StaffNote, transposeNote } from './noteTrack';
import { type EventStaff, type StaffEvent, splitDuration, wholes } from './staffEvents';
import { transposeKey } from './transposition';

export interface MelodyNote extends MelodyTiming {
  /** Concert pitch. */
  note: Note;
  /** True when the user changed the pitch. */
  pitchEdited: boolean;
}

const EPS = 1e-6;
/** Pitch range for melody notes (E2 … C7). */
const LOWEST = 40;
const HIGHEST = 96;
/** Used when the song has no chords at all: C5. */
const FALLBACK = placeNote({ letter: 0, accidental: 0 }, 72);

const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * Every syllable's note in song order. Unless the user set the pitch, it is the highest note
 * of the chord voicing on its beat. Where there is no chord (before the first chord, after
 * N.C.) the previous note's pitch is used, or the first chord's highest note at the start.
 */
export function computeMelody(song: Song): MelodyNote[] {
  const timing = computeMelodyTiming(song);
  const chords = new Map(computeStaff(song).track.map(({ beat, notes }) => [beat, notes]));
  const tops = timing.map(({ start }) => {
    const notes = chords.get(Math.floor(start + EPS));
    return notes?.reduce((high, note) => (note.midi > high.midi ? note : high));
  });
  const plain = (p: Pitch) => placeNote({ letter: p.letter, accidental: p.accidental }, p.midi);
  const firstTop = tops.find((top) => top !== undefined);
  let previous = firstTop ? plain(firstTop) : FALLBACK;
  return timing.map((t, i) => {
    const pitch = song.melody?.[t.syllableId]?.pitch ?? tops[i];
    const note = pitch ? plain(pitch) : previous;
    previous = note;
    return { ...t, note, pitchEdited: song.melody?.[t.syllableId]?.pitch !== undefined };
  });
}

/** Spells `midi` in the key with `fifths`: as in the key, natural, or sharp/flat. */
export function spellPitch(midi: number, fifths: number, direction: number): Note {
  const pc = mod(midi, 12);
  const signature = signatureAccidentals(fifths);
  const candidates: Spelling[] = [];
  NATURAL.forEach((natural, letter) => {
    for (const accidental of [-1, 0, 1]) {
      if (mod(natural + accidental, 12) === pc) candidates.push({ letter, accidental });
    }
  });
  const sharp = fifths > 0 || (fifths === 0 && direction > 0);
  const spelling =
    candidates.find((c) => signature[c.letter] === c.accidental) ??
    candidates.find((c) => c.accidental === 0) ??
    candidates.find((c) => c.accidental === (sharp ? 1 : -1)) ??
    candidates[0];
  return placeNote(spelling, midi);
}

function setPitch(song: Song, syllableId: string, note: Note): Song {
  const { letter, accidental, midi } = note;
  return {
    ...song,
    melody: { ...song.melody, [syllableId]: { ...song.melody?.[syllableId], pitch: { letter, accidental, midi } } },
  };
}

/**
 * Moves a note up (direction 1) or down (-1): to the next note of the scale of the key it
 * is in, or with `chromatic` a semitone.
 */
export function stepPitch(song: Song, syllableId: string, direction: number, chromatic: boolean): Song {
  const melodyNote = computeMelody(song).find((n) => n.syllableId === syllableId);
  if (!melodyNote) return song;
  const key = keyAt(song, Math.floor(melodyNote.start + EPS));
  let note: Note;
  if (chromatic) {
    note = spellPitch(melodyNote.note.midi + direction, key.fifths, direction);
  } else {
    const step = melodyNote.note.step + direction;
    const letter = mod(step, 7);
    const accidental = signatureAccidentals(key.fifths)[letter];
    const midi = (Math.floor(step / 7) + 1) * 12 + NATURAL[letter] + accidental;
    note = { letter, accidental, midi, step };
  }
  if (note.midi < LOWEST || note.midi > HIGHEST) return song;
  return setPitch(song, syllableId, note);
}

/** Moves a note to a staff step (e.g. when dragged), with the accidental of the key. */
export function setPitchStep(song: Song, syllableId: string, step: number): Song {
  const melodyNote = computeMelody(song).find((n) => n.syllableId === syllableId);
  if (!melodyNote || melodyNote.note.step === step) return song;
  let result = song;
  const direction = Math.sign(step - melodyNote.note.step);
  for (let s = melodyNote.note.step; s !== step; s += direction) {
    const next = stepPitch(result, syllableId, direction, false);
    if (next === result) break;
    result = next;
  }
  return result;
}

/** Back to the default timing and pitch. */
export function resetNote(song: Song, syllableId: string): Song {
  if (!song.melody?.[syllableId]) return song;
  const { [syllableId]: _removed, ...melody } = song.melody;
  return { ...song, melody };
}

export function resetMelody(song: Song): Song {
  const { melody: _removed, ...rest } = song;
  return rest;
}

export const hasMelodyEdits = (song: Song) => Object.keys(song.melody ?? {}).length > 0;

/**
 * The melody as notes and rests on a treble staff, written for an instrument transposing by
 * `interval`. Notes are split at bar lines and into note values that can be written (tied
 * together). Gaps are filled with rests: up to the next beat, then one per beat, or a whole
 * rest for an empty bar. Accidentals follow the same rules as computeStaff; a tied note
 * keeps its accidental.
 */
export function computeMelodyStaff(song: Song, interval: Interval = [0, 0]): EventStaff {
  const perBar = beatsPerBar(song);
  const { beatUnit } = song.timeSignature;
  const keyChanges = computeKeyChanges(song).map((change) => ({
    beat: change.beat,
    ...transposeKey(change.key, interval),
  }));
  const keyIndexAt = (position: number) => {
    let index = 0;
    keyChanges.forEach((change, i) => {
      if (change.beat <= position + EPS) index = i;
    });
    return index;
  };
  // A pickup before bar 1 is a bar of its own: [-1, 0).
  const barStart = (position: number) =>
    position < -EPS ? -1 : Math.floor(position / perBar + EPS) * perBar;
  const barEnd = (position: number) => (position < -EPS ? 0 : barStart(position) + perBar);
  /** Calls `each` for the parts of [from, to) in each bar. */
  const perBarPart = (from: number, to: number, each: (start: number, end: number) => void) => {
    for (let start = from; start < to - EPS; ) {
      const end = Math.min(to, barEnd(start));
      each(start, end);
      start = end;
    }
  };

  const events: StaffEvent[] = [];
  const addRest = (from: number, to: number) =>
    perBarPart(from, to, (start, end) => {
      if (start >= 0 && Math.abs(start - barStart(start)) < EPS && Math.abs(end - start - perBar) < EPS) {
        events.push({ position: start + perBar / 2, notes: [], value: { base: 1, dots: 0 }, wholeBar: true });
        return;
      }
      for (let position = start; position < end - EPS; ) {
        const beatEnd = Math.min(end, Math.floor(position + EPS) + 1);
        let p = position;
        for (const value of splitDuration((beatEnd - position) / beatUnit)) {
          events.push({ position: p, notes: [], value });
          p += wholes(value) * beatUnit;
        }
        position = beatEnd;
      }
    });

  const melody = computeMelody(song);
  let cursor = Math.min(0, barStart(melody[0]?.start ?? 0));
  for (const m of melody) {
    if (m.start > cursor + EPS) addRest(cursor, m.start);
    const note = transposeNote(m.note, keyChanges[keyIndexAt(m.start)].interval, interval);
    const parts: StaffEvent[] = [];
    perBarPart(m.start, m.start + m.length, (start, end) => {
      let p = start;
      for (const value of splitDuration((end - start) / beatUnit)) {
        parts.push({ position: p, notes: [note], value, syllableId: m.syllableId });
        p += wholes(value) * beatUnit;
      }
    });
    if (parts.length === 0) {
      parts.push({ position: m.start, notes: [note], value: { base: 64, dots: 0 }, syllableId: m.syllableId });
    }
    parts.forEach((part, i) => {
      events.push(i < parts.length - 1 ? { ...part, tie: true } : part);
    });
    cursor = Math.max(cursor, m.start + m.length);
  }
  addRest(cursor, Math.max(totalBeats(song), Math.ceil(cursor / perBar - EPS) * perBar));

  // Accidentals: shown when they differ from the key signature or an earlier one in the bar.
  let bar = Number.NaN;
  let keyIndex = -1;
  let signature: number[] = [];
  let inEffect = new Map<number, number>();
  let tied = false;
  const withSigns = events.map((event) => {
    const eventBar = barStart(event.position);
    const eventKey = keyIndexAt(event.position);
    if (eventBar !== bar || eventKey !== keyIndex) {
      bar = eventBar;
      keyIndex = eventKey;
      signature = signatureAccidentals(keyChanges[eventKey].key.fifths);
      inEffect = new Map();
    }
    const continuation = tied;
    tied = event.tie === true;
    if (event.notes.length === 0 || continuation) return event;
    const notes = event.notes.map((note): StaffNote => {
      const shown = inEffect.get(note.step) ?? signature[note.letter];
      inEffect.set(note.step, note.accidental);
      return note.accidental === shown ? note : { ...note, sign: note.accidental };
    });
    return { ...event, notes };
  });

  return { events: withSigns, keyChanges: keyChanges.map(({ beat, key }) => ({ beat, key })) };
}

export interface MelodySound {
  start: number;
  length: number;
  midi: number;
}

/** The melody in concert pitch, for pre-listening. */
export const computeMelodySounds = (song: Song): MelodySound[] =>
  computeMelody(song).map(({ start, length, note }) => ({ start, length, midi: note.midi }));
