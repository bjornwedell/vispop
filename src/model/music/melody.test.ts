import { describe, expect, it } from 'vitest';
import { moveNote, resizeNote } from '../melodyTiming';
import { songWith, sync, syllables } from '../testUtils';
import { computeTimeline } from '../timeline';
import type { Pitch, Song } from '../types';
import { computeMelody, computeMelodyStaff, resetNote, stepPitch } from './melody';
import { computeStaff } from './noteTrack';
import type { Spelling } from './notes';
import type { StaffEvent } from './staffEvents';
import { transposeSong } from './transposeSong';

const name = (p: Spelling) =>
  'CDEFGAB'[p.letter] + (p.accidental > 0 ? '#' : 'b').repeat(Math.abs(p.accidental));
const synced = (lyrics: string, beats: (number | null)[], chords: Record<number, string> = {}) => ({
  ...sync(songWith(lyrics), beats),
  chords,
});
const pitches = (song: Song) => computeMelody(song).map((n) => `${name(n.note)}${n.note.midi}`);
const idOf = (song: Song, index: number) => syllables(song)[index].id;
const withPitch = (song: Song, index: number, pitch: Pitch): Song => ({
  ...song,
  melody: { ...song.melody, [idOf(song, index)]: { pitch } },
});
const E5: Pitch = { letter: 2, accidental: 0, midi: 76 };

describe('computeMelody', () => {
  it('uses the highest chord note, or the previous note where there is no chord', () => {
    const song = synced('a b c d', [0, 1, 2, 3], { 1: 'C', 2: 'G', 3: 'N.C.' });
    const top = (beat: number) => {
      const notes = computeStaff(song).track.find((t) => t.beat === beat)?.notes ?? [];
      const high = notes.reduce((a, b) => (b.midi > a.midi ? b : a));
      return `${name(high)}${high.midi}`;
    };
    expect(pitches(song)).toEqual([top(1), top(1), top(2), top(2)]);
  });

  it('moves a note by scale steps of its key, or by semitones', () => {
    const song = { ...withPitch(synced('a', [0]), 0, E5), keys: { 0: 'G' } };
    const id = idOf(song, 0);
    expect(pitches(stepPitch(song, id, 1, false))).toEqual(['F#78']);
    expect(pitches(stepPitch(song, id, -1, false))).toEqual(['D74']);
    expect(pitches(stepPitch(song, id, 1, true))).toEqual(['F77']);

    const inC = withPitch(synced('a', [0]), 0, E5);
    const up = (s: Song, times: number) =>
      Array.from({ length: times }).reduce<Song>((x) => stepPitch(x, idOf(s, 0), 1, true), s);
    expect(pitches(up(inC, 2))).toEqual(['F#78']);
    const inF = { ...withPitch(synced('a', [0]), 0, { letter: 5, accidental: 0, midi: 81 }), keys: { 0: 'F' } };
    expect(pitches(up(inF, 1))).toEqual(['Bb82']);
    expect(pitches(up(inF, 2))).toEqual(['B83']);
  });

  it('resets a note to its default', () => {
    const song = synced('a', [0], { 0: 'C' });
    const id = idOf(song, 0);
    const edited = resizeNote(stepPitch(song, id, 1, false), id, -1);
    expect(resetNote(edited, id).melody).toEqual({});
    expect(pitches(resetNote(edited, id))).toEqual(pitches(song));
  });

  it('lets the lyrics follow the timing of the melody', () => {
    const song = synced('tusen nu', [0, null, 1]);
    const moved = moveNote(song, idOf(song, 1), 1);
    expect(computeTimeline(moved).syllables.map((s) => s.beat)).toEqual([0, 0.75, 1]);
  });
});

const describeEvents = (events: StaffEvent[]) =>
  events.map((e) => {
    const value = `${e.value.base}${e.value.dots ? '.' : ''}`;
    if (e.notes.length === 0) return `${e.position}:rest${e.wholeBar ? 'Bar' : value}`;
    const [note] = e.notes;
    const sign = note.sign !== undefined ? `(${note.sign})` : '';
    return `${e.position}:${name(note)}${sign}${value}${e.tie ? '~' : ''}`;
  });

describe('computeMelodyStaff', () => {
  it('writes notes with their values and fills gaps with rests', () => {
    const song = withPitch(withPitch(withPitch(synced('ljus och nu', [0, null, 3]), 0, E5), 1, E5), 2, E5);
    expect(describeEvents(computeMelodyStaff(song).events)).toEqual([
      '0:E4',
      '1:rest4',
      '2:rest8',
      '2.5:E8',
      '3:E4',
    ]);
  });

  it('ties notes over bar lines, keeping the accidental', () => {
    const base = synced('a b', [2, 6]);
    const sharp = { letter: 3, accidental: 1, midi: 78 };
    const song = withPitch(withPitch(base, 1, sharp), 0, sharp);
    const a = idOf(song, 0);
    const long = [1, 2, 3, 4, 5, 6, 7, 8].reduce((s) => resizeNote(s, a, 1), song);
    expect(describeEvents(computeMelodyStaff(long).events)).toEqual([
      '0:rest4',
      '1:rest4',
      '2:F#(1)2~',
      '4:F#4',
      '5:rest4',
      '6:F#(1)4',
      '7:rest4',
    ]);
  });

  it('writes a whole rest for an empty bar, and dotted values', () => {
    const song = withPitch(synced('a', [4]), 0, E5);
    const dotted = resizeNote(resizeNote(song, idOf(song, 0), 1), idOf(song, 0), 1);
    expect(describeEvents(computeMelodyStaff(dotted).events).slice(0, 2)).toEqual([
      '2:restBar',
      '4:E4.',
    ]);
  });

  it('transposes the melody for transposing instruments', () => {
    const song = withPitch(synced('a', [0]), 0, { letter: 0, accidental: 0, midi: 72 });
    const [first] = computeMelodyStaff(song, [2, 1]).events;
    expect(`${name(first.notes[0])}${first.notes[0].midi}`).toBe('D74');
  });
});

describe('transposeSong with a melody', () => {
  it('transposes the set pitches with the key', () => {
    const song = withPitch(synced('a', [0], { 0: 'C' }), 0, E5);
    expect(pitches(transposeSong(song, 1))).toEqual(['F77']);
    expect(pitches(transposeSong(song, -1))).toEqual(['D#75']);
  });
});
