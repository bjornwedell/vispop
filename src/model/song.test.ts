import { describe, expect, it } from 'vitest';
import { addBarAtEnd, deleteBars, insertBars, totalBars } from './grid';
import {
  canPullBack,
  delaySyllable,
  holdSyllable,
  pullBack,
  toggleBeat,
  toggleSyllableBoundary,
} from './song';
import { beatsOf, songWith, sync, syllables } from './testUtils';
import type { Song } from './types';

describe('parsing', () => {
  it('splits stanzas on blank lines and words into syllables', () => {
    const song = songWith('Nu tändas tusen\njuleljus\n\n\nPå jordens mörka rund');
    expect(song.stanzas).toHaveLength(2);
    expect(song.stanzas[0].lines).toHaveLength(2);
    expect(song.stanzas[0].lines[0].words.map((w) => w.syllables.map((s) => s.text))).toEqual([
      ['Nu'],
      ['tän', 'das'],
      ['tu', 'sen'],
    ]);
    expect(song.parsedFrom).toBe(song.rawLyrics);
  });
});

describe('toggleBeat', () => {
  it('puts syllables on the beat after the previous on-beat syllable', () => {
    let song = songWith('a b c');
    for (const s of syllables(song)) song = toggleBeat(song, s.id);
    expect(beatsOf(song)).toEqual([0, 1, 2]);
  });

  it('pushes following syllables only until a rest absorbs the shift', () => {
    let song = sync(songWith('a b c d e'), [0, null, 1, 2, 5]);
    song = toggleBeat(song, syllables(song)[1].id);
    expect(beatsOf(song)).toEqual([0, 1, 2, 3, 5]);
  });

  it('leaves a rest when a beat is removed', () => {
    let song = sync(songWith('a b c'), [0, 1, 2]);
    song = toggleBeat(song, syllables(song)[1].id);
    expect(beatsOf(song)).toEqual([0, null, 2]);
  });
});

describe('delay, hold and pull back', () => {
  it('delays a syllable and its directly following syllables', () => {
    let song = sync(songWith('a b c d'), [0, 1, 2, 4]);
    song = delaySyllable(song, syllables(song)[1].id);
    expect(beatsOf(song)).toEqual([0, 2, 3, 4]);
    song = delaySyllable(song, syllables(song)[1].id);
    expect(beatsOf(song)).toEqual([0, 3, 4, 5]);
  });

  it('holds a syllable by delaying the next on-beat syllable', () => {
    let song = sync(songWith('a b c'), [0, null, 1]);
    song = holdSyllable(song, syllables(song)[0].id);
    expect(beatsOf(song)).toEqual([0, null, 2]);
  });

  it('pulls a syllable back together with its directly following syllables', () => {
    let song = sync(songWith('a b c d'), [0, 2, 3, 6]);
    const b = syllables(song)[1].id;
    expect(canPullBack(song, syllables(song)[0].id)).toBe(false);
    expect(canPullBack(song, b)).toBe(true);
    song = pullBack(song, b);
    expect(beatsOf(song)).toEqual([0, 1, 2, 6]);
    expect(canPullBack(song, b)).toBe(false);
  });
});

describe('toggleSyllableBoundary', () => {
  it('merges two syllables and keeps the first beat', () => {
    let song = sync(songWith('vinter'), [null, 3]);
    const [vin] = syllables(song);
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleSyllableBoundary(song, wordId, 3);
    expect(syllables(song)).toEqual([{ id: vin.id, text: 'vinter', beat: 3 }]);
  });

  it('splits a syllable; the first part keeps id and beat', () => {
    let song = sync(songWith('hm'), [2]);
    const [hm] = syllables(song);
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleSyllableBoundary(song, wordId, 1);
    const [h, m] = syllables(song);
    expect(h).toEqual({ id: hm.id, text: 'h', beat: 2 });
    expect(m).toEqual({ id: m.id, text: 'm' });
  });
});

describe('bar grid', () => {
  it('is long enough for all syllables and chords', () => {
    const song = sync(songWith('a b'), [0, 5]);
    expect(totalBars(song)).toBe(2);
    expect(totalBars({ ...song, chords: { 12: 'C' } })).toBe(4);
    expect(totalBars(addBarAtEnd(song))).toBe(3);
  });

  it('inserts bars, moving later syllables and chords', () => {
    let song = sync(songWith('a b'), [1, 5]);
    song = { ...song, chords: { 1: 'C', 4: 'G' } };
    song = insertBars(song, 1);
    expect(beatsOf(song)).toEqual([1, 9]);
    expect(song.chords).toEqual({ 1: 'C', 8: 'G' });
    expect(totalBars(song)).toBe(3);
  });

  it('deletes bars, removing their content and moving later content back', () => {
    let song = sync(songWith('a b c'), [1, 5, 9]);
    song = { ...song, chords: { 0: 'C', 4: 'G', 8: 'F' } };
    song = deleteBars(song, 1, 1);
    expect(beatsOf(song)).toEqual([1, null, 5]);
    expect(song.chords).toEqual({ 0: 'C', 4: 'F' });
    expect(totalBars(song)).toBe(2);
  });

  it('moves key changes with the bars and keeps a deleted key change in effect', () => {
    let song: Song = { ...sync(songWith('a b c'), [1, 5, 9]), keys: { 4: 'G', 8: 'D' } };
    expect(insertBars(song, 1).keys).toEqual({ 8: 'G', 12: 'D' });
    song = deleteBars(song, 1, 1);
    expect(song.keys).toEqual({ 4: 'D' });
    song = { ...song, keys: { 5: 'G' } };
    expect(deleteBars(song, 1, 1).keys).toEqual({ 4: 'G' });
  });
});
