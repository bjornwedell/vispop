import { describe, expect, it } from 'vitest';
import { createSong } from '../song';
import type { ChordNames, Song } from '../types';
import { parseChord } from './chord';
import {
  computeKeyChanges,
  getKey,
  keyAt,
  keyName,
  setKey,
  signatureAccidentals,
  signatureSteps,
} from './key';
import { computeNoteTrack, computeStaff } from './noteTrack';
import { computePlaybackTrack } from './playback';
import { getTransposition, transposeKey } from './transposition';
import {
  convertChordNames,
  setChordNames,
  shiftKey,
  transposeChord,
  transposeSong,
} from './transposeSong';
import type { Note, Spelling } from './notes';
import { voiceChord } from './voicing';

const name = (p: Spelling) =>
  'CDEFGAB'[p.letter] + (p.accidental > 0 ? '#' : 'b').repeat(Math.abs(p.accidental));
const withOctave = (n: Note) => `${name(n)}${Math.floor(n.step / 7)}`;
const tones = (symbol: string, names: ChordNames = 'sv') =>
  parseChord(symbol, names)?.tones.map(name).join(' ');

describe('parseChord', () => {
  it.each([
    ['C', 'C E G'],
    ['Cm', 'C Eb G'],
    ['D#', 'D# F## A#'],
    ['D#m7', 'D# F# A# C#'],
    ['Ebm', 'Eb Gb Bb'],
    ['Cmaj7', 'C E G B'],
    ['CΔ7', 'C E G B'],
    ['Cm(maj7)', 'C Eb G B'],
    ['C7', 'C E G Bb'],
    ['Cdim', 'C Eb Gb'],
    ['Cdim7', 'C Eb Gb Bbb'],
    ['Cø', 'C Eb Gb Bb'],
    ['Caug', 'C E G#'],
    ['C+', 'C E G#'],
    ['Csus4', 'C F G'],
    ['Csus2', 'C D G'],
    ['C7sus4', 'C F G Bb'],
    ['C5', 'C G'],
    ['C6', 'C E G A'],
    ['Cm6', 'C Eb G A'],
    ['Cadd9', 'C E G D'],
    ['C9', 'C E G Bb D'],
    ['C7b9', 'C E G Bb Db'],
    ['C7#9', 'C E G Bb D#'],
    ['C13', 'C E Bb D A'],
    ['Hm7b5', 'B D F A'],
  ])('%s -> %s', (symbol, expected) => {
    expect(tones(symbol)).toBe(expected);
  });

  it('reads B and H the Swedish way by default', () => {
    expect(tones('B')).toBe('Bb D F');
    expect(tones('Bb')).toBe('Bb D F');
    expect(tones('H')).toBe('B D# F#');
    expect(tones('B', 'intl')).toBe('B D# F#');
    expect(tones('Bb', 'intl')).toBe('Bb D F');
  });

  it('reads the bass of slash chords', () => {
    const chord = parseChord('G/H');
    expect(chord?.tones.map(name)).toEqual(['G', 'B', 'D']);
    expect(chord?.bass && name(chord.bass)).toBe('B');
  });

  it('returns null for N.C. and non-chords', () => {
    expect(parseChord('N.C.')).toBeNull();
    expect(parseChord('X')).toBeNull();
  });
});

describe('voiceChord', () => {
  const voice = (symbols: string[]) => {
    let previous: Note[] | null = null;
    return symbols.map((symbol) => {
      const chord = parseChord(symbol);
      if (!chord) throw new Error(symbol);
      previous = voiceChord(chord, previous);
      return previous.map(withOctave).join(' ');
    });
  };

  it('starts in root position and then moves the voices as little as possible', () => {
    expect(voice(['C', 'F', 'G', 'C'])).toEqual(['C4 E4 G4', 'C4 F4 A4', 'B3 D4 G4', 'C4 E4 G4']);
  });

  it('puts the bass of a slash chord at the bottom', () => {
    expect(voice(['C/E'])).toEqual(['E4 G4 C5']);
    expect(voice(['C/D'])).toEqual(['D3 C4 E4 G4']);
  });
});

describe('computeNoteTrack', () => {
  const song = (chords: Record<number, string>): Song => ({
    ...createSong(),
    timeSignature: { beatsPerBar: 2, beatUnit: 4 },
    bars: 3,
    chords,
  });

  it('repeats the latest chord on every beat, nothing before it or after N.C.', () => {
    const track = computeNoteTrack(song({ 1: 'C', 2: 'D', 3: 'N.C.', 4: 'Cm' }));
    expect(track.map((b) => [b.beat, b.notes.map(withOctave).join(' ')])).toEqual([
      [1, 'C4 E4 G4'],
      [2, 'D4 F#4 A4'],
      [4, 'C4 Eb4 G4'],
      [5, 'C4 Eb4 G4'],
    ]);
  });

  it('shows accidentals once per bar and naturals when needed', () => {
    const track = computeNoteTrack(song({ 0: 'Cm', 1: 'C', 2: 'C', 3: 'Cm' }));
    const signs = track.map((b) => b.notes.map((n) => n.sign ?? '-').join(' '));
    // Bars: [Cm C] [C Cm] [Cm Cm] – the flat is needed again in each new bar.
    expect(signs).toEqual(['- -1 -', '- 0 -', '- - -', '- -1 -', '- -1 -', '- - -']);
  });
});

describe('bass staff', () => {
  const bassLine = (chords: Record<number, string>, bars = 4) =>
    computeStaff(
      { ...createSong(), timeSignature: { beatsPerBar: 2, beatUnit: 4 }, bars, chords },
      [0, 0],
      'bass',
    ).track.map((b) => [b.beat, b.notes.map(withOctave).join(' ')]);

  it('shows only the root, or the bass of slash chords, on every beat', () => {
    expect(bassLine({ 0: 'Cm', 1: 'C#m7', 2: 'G/H', 3: 'F#m/A', 4: 'N.C.', 5: 'B', 6: 'H' })).toEqual([
      [0, 'C3'],
      [1, 'C#3'],
      [2, 'B2'],
      [3, 'A2'],
      [5, 'Bb2'],
      [6, 'B2'],
      [7, 'B2'],
    ]);
  });

  it('shows accidentals like the chord staves', () => {
    const staff = computeStaff(
      { ...createSong(), timeSignature: { beatsPerBar: 2, beatUnit: 4 }, bars: 2, chords: { 0: 'F#', 1: 'F' } },
      [0, 0],
      'bass',
    );
    // Bars: [F# F] [F F] – the natural is only needed within the bar of the sharp.
    expect(staff.track.map((b) => b.notes[0].sign ?? '-')).toEqual([1, 0, '-', '-']);
  });
});

describe('computePlaybackTrack', () => {
  it('doubles the root, or the bass of slash chords, in the octave below the voicing', () => {
    const track = computePlaybackTrack({
      ...createSong(),
      timeSignature: { beatsPerBar: 2, beatUnit: 4 },
      bars: 3,
      // Voicings: C4 E4 G4 | B3 D4 G4 | D3 C4 E4 G4 | E4 G4 C5
      chords: { 0: 'C', 1: 'G', 2: 'C/D', 3: 'N.C.', 4: 'C/E' },
    });
    expect(track).toEqual([
      { beat: 0, midi: [48, 60, 64, 67] },
      { beat: 1, midi: [55, 59, 62, 67] },
      { beat: 2, midi: [38, 50, 60, 64, 67] },
      { beat: 4, midi: [52, 64, 67, 72] },
      { beat: 5, midi: [52, 64, 67, 72] },
    ]);
  });
});

describe('keys', () => {
  const song = (): Song => ({
    ...createSong(),
    timeSignature: { beatsPerBar: 2, beatUnit: 4 },
    bars: 3,
  });

  it('knows the key signatures', () => {
    expect(signatureAccidentals(1)).toEqual([0, 0, 0, 1, 0, 0, 0]); // G: F#
    expect(signatureAccidentals(-3)).toEqual([0, 0, -1, 0, 0, -1, -1]); // Eb: Bb Eb Ab
    expect(signatureSteps(2)).toEqual([38, 35]); // D: F#5, C#5
    expect(signatureSteps(-1)).toEqual([34]); // F: Bb4
  });

  it('is C until the first key change and only lists real changes', () => {
    let s = setKey(song(), 4, 'G');
    s = setKey(s, 2, 'Em');
    expect(keyAt(s, 0).id).toBe('C');
    expect(keyAt(s, 3).id).toBe('Em');
    expect(computeKeyChanges(s).map((c) => [c.beat, c.key.id])).toEqual([
      [0, 'C'],
      [2, 'Em'],
      [4, 'G'],
    ]);
  });

  it('removes a key change that is the same as the key before it', () => {
    let s = setKey(song(), 2, 'G');
    s = setKey(s, 4, 'G');
    expect(s.keys).toEqual({ 2: 'G' });
    expect(setKey(s, 2, 'C').keys).toEqual({});
  });

  it('names keys the Swedish way by default', () => {
    expect([keyName('Bb'), keyName('B'), keyName('Bbm'), keyName('Ebm')]).toEqual(['B', 'H', 'Bm', 'Ebm']);
    expect(keyName('Bb', 'intl')).toBe('Bb');
  });

  it('shows accidentals relative to the key signature', () => {
    const track = computeNoteTrack({ ...setKey(song(), 2, 'G'), chords: { 0: 'D', 2: 'D', 4: 'F' } });
    const signs = track.map((b) => b.notes.map((n) => n.sign ?? '-').join(' '));
    // C major: F# needs a sharp. G major (from beat 2): F# is in the key, F needs a natural.
    expect(signs).toEqual(['- 1 -', '- - -', '- - -', '- - -', '- 0 -', '- - -']);
  });
});

describe('transposing instruments', () => {
  const written = (keyId: string, transposition: string) => {
    const t = getTransposition(transposition);
    if (!t) throw new Error(transposition);
    return transposeKey(getKey(keyId), t.interval).key.id;
  };

  it('transposes keys and prefers the simpler enharmonic key', () => {
    expect(['C', 'F', 'Bb', 'Am', 'B', 'F#m'].map((k) => written(k, 'Bb'))).toEqual([
      'D',
      'G',
      'C',
      'Bm',
      'Db',
      'G#m',
    ]);
    expect(['C', 'F', 'Ab'].map((k) => written(k, 'Eb'))).toEqual(['A', 'D', 'F']);
    expect(written('C', 'F')).toBe('G');
    expect(written('G', 'C')).toBe('G');
  });

  it('writes the notes a whole step up for B♭ instruments, spelled in the written key', () => {
    const song: Song = {
      ...createSong(),
      timeSignature: { beatsPerBar: 2, beatUnit: 4 },
      bars: 1,
      chords: { 0: 'C', 1: 'H' },
      keys: { 0: 'B' },
    };
    const staff = computeStaff(song, [2, 1]);
    expect(staff.keyChanges.map((c) => c.key.id)).toEqual(['Db']);
    expect(
      staff.track.map((b) => b.notes.map((n) => `${withOctave(n)}${n.sign === undefined ? '' : `(${n.sign})`}`).join(' ')),
    // Concert C in B major is written D (not E𝄫) in D♭ major; the flats return after the naturals.
    ).toEqual(['D4(0) Gb4 A4(0)', 'Db4(-1) F4 Ab4(-1)']);
  });
});

describe('transposeSong', () => {
  const song = (chords: Record<number, string>, keys?: Record<number, string>, chordNames?: ChordNames): Song => ({
    ...createSong(),
    timeSignature: { beatsPerBar: 4, beatUnit: 4 },
    bars: 2,
    chords,
    keys,
    chordNames,
  });

  it('moves keys a half step to the spelling with the fewest accidentals', () => {
    const up = (id: string) => shiftKey(getKey(id), 1).key.id;
    const down = (id: string) => shiftKey(getKey(id), -1).key.id;
    expect(['C', 'Db', 'D', 'Eb', 'E', 'F', 'G', 'A', 'B', 'Am', 'Bbm'].map(up)).toEqual([
      'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Ab', 'Bb', 'C', 'Bbm', 'Bm',
    ]);
    expect(['C', 'Db', 'G', 'Am', 'C#m'].map(down)).toEqual(['B', 'C', 'Gb', 'G#m', 'Cm']);
  });

  it('transposes chord roots and slash basses, keeping the quality as written', () => {
    expect(transposeChord('F#m7/A', [1, 1], 'intl')).toBe('Gm7/Bb');
    expect(transposeChord('Cmaj7(#11)', [2, 1], 'intl')).toBe('Dmaj7(#11)');
    expect(transposeChord('N.C.', [2, 1])).toBe('N.C.');
    // D𝄫 is respelled.
    expect(transposeChord('Cb', [1, 1], 'intl')).toBe('C');
  });

  it('writes B and H the Swedish way', () => {
    expect(transposeChord('A', [1, 1])).toBe('B');
    expect(transposeChord('A', [2, 1])).toBe('H');
    expect(transposeChord('Hm', [1, 1])).toBe('Cm');
    expect(transposeChord('Cm', [11, 6])).toBe('Hm');
    expect(transposeChord('C/H', [1, 1])).toBe('Db/C');
  });

  it('transposes keys and chords, spelling the chords to fit their key', () => {
    const result = transposeSong(song({ 0: 'C', 1: 'A#dim', 4: 'D', 6: 'H7' }, { 4: 'G' }), 1);
    expect(result.keys).toEqual({ 0: 'Db', 4: 'Ab' });
    expect(result.chords).toEqual({ 0: 'Db', 1: 'Hdim', 4: 'Eb', 6: 'C7' });
  });

  it('writes E#, B#, Fb and Cb as naturals unless the key has them', () => {
    // C -> H major: F#m7 would be E#m7, C# would be B#.
    expect(transposeSong(song({ 0: 'F#m7', 1: 'C#' }), -1).chords).toEqual({ 0: 'Fm7', 1: 'C' });
    // F -> F# major has E#; G -> Gb major has Cb.
    expect(transposeSong(song({ 0: 'E' }, { 0: 'F' }), 1).chords).toEqual({ 0: 'E#' });
    expect(transposeSong(song({ 0: 'C' }, { 0: 'G' }), -1).chords).toEqual({ 0: 'Cb' });
  });

  it('renames B and H chords when switching chord names, keeping their pitches', () => {
    expect(['B', 'Bb7', 'H', 'Hm7/B', 'G/H', 'Cb', 'N.C.'].map((c) => convertChordNames(c, 'sv', 'intl'))).toEqual(
      ['Bb', 'Bb7', 'B', 'Bm7/Bb', 'G/B', 'Cb', 'N.C.'],
    );
    expect(['B', 'Bb', 'B#', 'G/B'].map((c) => convertChordNames(c, 'intl', 'sv'))).toEqual([
      'H',
      'B',
      'H#',
      'G/H',
    ]);
    const swedish = song({ 0: 'B', 1: 'H7', 2: 'F' });
    const international = setChordNames(swedish, 'intl');
    expect(international.chordNames).toBe('intl');
    expect(international.chords).toEqual({ 0: 'Bb', 1: 'B7', 2: 'F' });
    expect(setChordNames(international, 'sv').chords).toEqual(swedish.chords);
  });

  it('goes back to C without storing it, and up and down returns the chords', () => {
    const original = song({ 0: 'Am', 2: 'F', 4: 'G/H' });
    const up = transposeSong(original, 1);
    expect(up.chords).toEqual({ 0: 'Bm', 2: 'Gb', 4: 'Ab/C' });
    const back = transposeSong(up, -1);
    expect(back.keys).toEqual({});
    expect(back.chords).toEqual(original.chords);
  });
});
