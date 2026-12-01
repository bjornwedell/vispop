import { describe, expect, it } from 'vitest';
import { computeMelodyTiming, moveNote, moveNoteTo, resizeNote, splitBeat } from './melodyTiming';
import { insertBars } from './grid';
import { songWith, sync, syllables } from './testUtils';
import type { Song } from './types';

const timing = (song: Song) => computeMelodyTiming(song).map((n) => [n.start, n.length]);
const synced = (lyrics: string, beats: (number | null)[]) => sync(songWith(lyrics), beats);
const idOf = (song: Song, index: number) => syllables(song)[index].id;

describe('splitBeat', () => {
  it('splits a beat evenly in powers of two, the first note taking the rest', () => {
    expect(splitBeat(1)).toEqual([1]);
    expect(splitBeat(2)).toEqual([0.5, 0.5]);
    expect(splitBeat(3)).toEqual([0.5, 0.25, 0.25]);
    expect(splitBeat(4)).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(splitBeat(5)).toEqual([0.5, 0.125, 0.125, 0.125, 0.125]);
  });
});

describe('computeMelodyTiming', () => {
  it('gives on-beat syllables a beat and splits it with the free syllables after them', () => {
    // la | tu-sen (one free) | ju-le-ljus (two free) | nu
    expect(timing(synced('la tusen juleljus nu', [0, 1, null, 2, null, null, 3]))).toEqual([
      [0, 1],
      [1, 0.5],
      [1.5, 0.5],
      [2, 0.5],
      [2.5, 0.25],
      [2.75, 0.25],
      [3, 1],
    ]);
  });

  it('rests after a note on empty beats, and starts pickups with a rest', () => {
    // "ljus" is held one beat, "och" is a pickup into "nu" after a rest.
    expect(timing(synced('ljus och nu', [0, null, 3]))).toEqual([
      [0, 1],
      [2.5, 0.5],
      [3, 1],
    ]);
    expect(timing(synced('jule och så nu', [0, null, null, null, 3]))).toEqual([
      [0, 0.5],
      [0.5, 0.5],
      [2.5, 0.25],
      [2.75, 0.25],
      [3, 1],
    ]);
  });

  it('applies edits relative to the default start, so they follow beat changes', () => {
    const song = synced('a b', [0, 1]);
    const moved = moveNoteTo(song, idOf(song, 1), 1.25);
    expect(timing(moved)).toEqual([
      [0, 1.25],
      [1.25, 1],
    ]);
    expect(timing(insertBars(moved, 0))).toEqual([
      [4, 1.25],
      [5.25, 1],
    ]);
  });

  it('keeps notes in order when old edits no longer fit', () => {
    const song: Song = { ...synced('a b', [0, 1]), melody: {} };
    song.melody = { [idOf(song, 1)]: { shift: -2 } };
    const [a, b] = computeMelodyTiming(song);
    expect(b.start).toBeGreaterThan(a.start);
    expect(a.start + a.length).toBeLessThanOrEqual(b.start);
  });
});

describe('moving notes', () => {
  const song = synced('tusen nu', [0, null, 1]);
  const [tu, sen, nu] = [0, 1, 2].map((i) => idOf(song, i));

  it('moves the start a sixteenth; a legato note keeps its end, the previous one follows', () => {
    expect(timing(moveNote(song, sen, 1))).toEqual([
      [0, 0.75],
      [0.75, 0.25],
      [1, 1],
    ]);
    expect(timing(moveNote(song, sen, -1))).toEqual([
      [0, 0.25],
      [0.25, 0.75],
      [1, 1],
    ]);
  });

  it('keeps the length of a note after a rest, and shortens the note before if needed', () => {
    const rest = synced('tusen nu', [0, null, 2]);
    const last = idOf(rest, 2);
    expect(timing(moveNote(rest, last, -1))).toEqual([
      [0, 0.5],
      [0.5, 0.5],
      [1.75, 1],
    ]);
    expect(timing(moveNoteTo(rest, last, 0.75))).toEqual([
      [0, 0.5],
      [0.5, 0.25],
      [0.75, 1],
    ]);
  });

  it('does not pass the neighbouring notes', () => {
    expect(moveNoteTo(song, sen, 0)).toBe(song);
    expect(moveNoteTo(song, sen, 1)).toBe(song);
    expect(moveNoteTo(song, nu, 0.5)).toBe(song);
    expect(moveNoteTo(song, tu, -1.25)).toBe(song);
    expect(timing(moveNoteTo(song, tu, -1))[0]).toEqual([-1, 1.5]);
  });

  it('changes the length up to the next note', () => {
    expect(timing(resizeNote(song, sen, -1))[1]).toEqual([0.5, 0.25]);
    expect(resizeNote(song, sen, 1)).toBe(song);
    expect(timing(resizeNote(song, nu, 1))[2]).toEqual([1, 1.25]);
  });

  it('stores only what differs from the default', () => {
    const back = moveNote(moveNote(song, sen, 1), sen, -1);
    expect(back.melody).toEqual({});
  });
});
