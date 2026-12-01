import { describe, expect, it } from 'vitest';
import { songWith, sync } from '../../model/testUtils';
import type { Song } from '../../model/types';
import { chooseStaves, type PartId } from '../staveOptions';
import { CONTENT_RIGHT, layoutScore, type MeasureText, type ScoreRow } from './scoreLayout';

const measure: MeasureText = (text) => text.length * 7;

const layout = (song: Song, staves = ['C'], chords = true, parts: PartId[] = ['chords']) =>
  layoutScore({
    song,
    chords,
    measure,
    staves: chooseStaves(staves, parts).map((staff) => ({
      label: staff.label,
      clef: staff.clef,
      staff: staff.compute(song),
    })),
  });

const rows = (song: Song, staves?: string[], chords?: boolean, parts?: PartId[]) =>
  layout(song, staves, chords, parts).pages.flatMap((p) => p.rows);

/** A song of `bars` 4/4 bars with a syllable on every beat and a chord on every bar. */
function longSong(bars: number, text = 'la'): Song {
  const song = songWith(Array.from({ length: bars * 4 }, () => text).join(' '));
  const chords: Record<number, string> = {};
  for (let bar = 0; bar < bars; bar++) chords[bar * 4] = bar % 2 ? 'G' : 'C';
  return { ...sync(song, Array.from({ length: bars * 4 }, (_, i) => i)), chords };
}

/** x of the beats of a row: the start of each bar's first note and the notes after. */
const beatXs = (row: ScoreRow) => row.notes[0].map((n) => n.x);

describe('layoutScore', () => {
  it('puts whole bars on each row, in order', () => {
    const all = rows(longSong(24));
    expect(all.length).toBeGreaterThan(1);
    expect(all[0].firstBar).toBe(1);
    all.forEach((row, i) => {
      if (i > 0) expect(row.firstBar).toBe(all[i - 1].lastBar + 1);
      expect(row.barLines).toHaveLength(row.lastBar - row.firstBar);
    });
    expect(all[all.length - 1].lastBar).toBe(24);
    expect(all[all.length - 1].final).toBe(true);
  });

  it('spreads the space left on a row evenly over its beats', () => {
    const [row] = rows(longSong(24));
    expect(row.endX).toBeCloseTo(CONTENT_RIGHT);
    const xs = beatXs(row);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    // Beats within a bar are equally wide; across a bar line the padding is added.
    expect(gaps[1]).toBeCloseTo(gaps[0]);
    expect(gaps[2]).toBeCloseTo(gaps[0]);
  });

  it('does not stretch the last row when another bar would fit', () => {
    const all = rows(longSong(1));
    expect(all).toHaveLength(1);
    expect(all[0].endX).toBeLessThan(CONTENT_RIGHT / 2);
  });

  it('makes bars wider so that lyrics do not overlap', () => {
    const narrow = rows(longSong(2, 'la'))[0];
    const wide = rows(longSong(2, 'superlonglyrics'))[0];
    const width = (row: ScoreRow) => beatXs(row)[1] - beatXs(row)[0];
    expect(width(wide)).toBeGreaterThan(width(narrow));
    wide.syllables.forEach((s, i) => {
      const next = wide.syllables[i + 1];
      if (next) expect(next.x - s.x).toBeGreaterThanOrEqual(measure(s.text, 'lyric'));
    });
  });

  it('includes chord symbols only when asked', () => {
    expect(rows(longSong(2))[0].chords.map((c) => c.text)).toEqual(['C', 'G']);
    const [row] = rows(longSong(2), ['C'], false);
    expect(row.chords).toEqual([]);
    expect(row.chordsY).toBeUndefined();
  });

  it('stacks the chosen staves and numbers the pages', () => {
    const { pages } = layout(longSong(120), ['C', 'Bb', 'bass']);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.map((p) => p.number)).toEqual(pages.map((_, i) => i + 1));
    const row = pages[0].rows[0];
    expect(row.staffTops).toHaveLength(3);
    expect(row.notes).toHaveLength(3);
    for (const page of pages) {
      const last = page.rows[page.rows.length - 1];
      expect(last.top + last.height).toBeLessThanOrEqual(1123);
    }
  });

  it('gives melody notes between the beats room, and stacks melody above chords', () => {
    // "juleljus" sings three notes in the first beat: an eighth and two sixteenths.
    const song = { ...sync(songWith('juleljus nu'), [0, null, null, 1]), chords: { 0: 'C' } };
    const [row] = rows(song, ['C'], true, ['melody', 'chords']);
    expect(row.staffTops).toHaveLength(2);
    const melody = row.notes[0].filter((n) => n.event.notes.length > 0);
    expect(melody.map((n) => n.event.position)).toEqual([0, 0.5, 0.75, 1]);
    melody.forEach((n, i) => {
      if (i > 0) expect(n.x - melody[i - 1].x).toBeGreaterThan(12);
    });
    expect(row.syllables.map((s) => s.x)).toEqual(melody.map((n) => n.x));
  });
});
