import { describe, expect, it } from 'vitest';
import {
  clearBars,
  computeBeatCells,
  copyBars,
  isValidChord,
  pasteBars,
  setChord,
} from './chords';
import { totalBars } from './grid';
import { songWith, sync } from './testUtils';
import type { Song } from './types';

describe('computeBeatCells', () => {
  it('lists every beat of the grid with the lyrics sung from it', () => {
    const song = sync(songWith('och ljus tändas', 2), [null, 1, 3, null]);
    expect(computeBeatCells(song).map((c) => [c.bar, c.beatInBar, c.onBeat, c.lyrics])).toEqual([
      [0, 0, false, 'och'],
      [0, 1, true, 'ljus'],
      [1, 0, false, ''],
      [1, 1, true, 'tän-das'],
    ]);
  });
});

describe('isValidChord', () => {
  it.each(['C', 'Am', 'D#m7', 'Bb', 'Hm', 'Gsus4', 'C/E', 'Cmaj7(#11)', 'F#m7b5', 'N.C.'])(
    'accepts %s',
    (chord) => expect(isValidChord(chord)).toBe(true),
  );
  it.each(['', 'X', 'c', 'C D', 'C/x'])('rejects "%s"', (chord) =>
    expect(isValidChord(chord)).toBe(false),
  );
});

describe('chord editing', () => {
  const song = () => sync(songWith('a b c d e f', 2), [0, 1, 2, 3, 4, 5]);

  it('sets and removes chords per beat', () => {
    let s = setChord(song(), 2, ' G ');
    expect(s.chords).toEqual({ 2: 'G' });
    s = setChord(s, 2, '');
    expect(s.chords).toEqual({});
  });

  it('copies bars and pastes them over other bars, replacing their chords', () => {
    let s: Song = { ...song(), chords: { 0: 'C', 1: 'Am', 5: 'F' } };
    const clipboard = copyBars(s, 0, 0);
    expect(clipboard).toEqual({ bars: [['C', 'Am']] });
    s = pasteBars(s, clipboard, 2);
    expect(s.chords).toEqual({ 0: 'C', 1: 'Am', 4: 'C', 5: 'Am' });
  });

  it('extends the song when pasting past the end', () => {
    const s = pasteBars(song(), { bars: [['D', ''], ['', '']] }, 3);
    expect(s.chords).toEqual({ 6: 'D' });
    expect(totalBars(s)).toBe(5);
  });

  it('clears the chords of a bar range', () => {
    const s = clearBars({ ...song(), chords: { 0: 'C', 2: 'G', 4: 'F' } }, 1, 2);
    expect(s.chords).toEqual({ 0: 'C' });
  });
});
