import { describe, expect, it } from 'vitest';
import { mapSegment, updateLyrics } from './resync';
import { toggleSyllableBoundary } from './song';
import { beatsOf, songWith, sync, textsOf } from './testUtils';
import type { Song } from './types';

const rewrite = (song: Song, rawLyrics: string, keepSyllables = true) =>
  updateLyrics({ ...song, rawLyrics }, keepSyllables);

const reviewFlags = (song: Song) => song.stanzas.flatMap((s) => s.lines.map((l) => Boolean(l.review)));

describe('updateLyrics', () => {
  // "Nu tän-das tu-sen" / "på jor-dens rund" with a pickup and a held note.
  const original = () =>
    sync(songWith('Nu tändas tusen\npå jordens rund'), [3, 4, null, 5, null, 8, 9, null, 10]);

  it('keeps beats and chords when nothing changed', () => {
    const song = { ...original(), chords: { 4: 'C' } };
    const { song: updated, reviewLines } = rewrite(song, song.rawLyrics);
    expect(beatsOf(updated)).toEqual(beatsOf(song));
    expect(updated.chords).toEqual({ 4: 'C' });
    expect(reviewLines).toBe(0);
  });

  it('keeps beats when a word with the same syllable count is corrected', () => {
    const { song, reviewLines } = rewrite(original(), 'Nu tändas tusan\npå jordens rund');
    expect(textsOf(song)).toContain('san');
    expect(beatsOf(song)).toEqual(beatsOf(original()));
    expect(reviewLines).toBe(0);
  });

  it('keeps the other lines in place when a line is inserted', () => {
    const { song } = rewrite(original(), 'Nu tändas tusen\nen ny rad\npå jordens rund');
    expect(beatsOf(song)).toEqual([3, 4, null, 5, null, null, null, null, 8, 9, null, 10]);
    expect(reviewFlags(song)).toEqual([false, true, false]);
  });

  it('copies the beat pattern to a rewritten line with the same syllable count', () => {
    const { song, reviewLines } = rewrite(original(), 'Nu tändas tusen\nden kalla natt');
    expect(textsOf(song).slice(5)).toEqual(['den', 'kal', 'la', 'natt']);
    expect(beatsOf(song).slice(5)).toEqual([8, 9, null, 10]);
    expect(reviewLines).toBe(0);
  });

  it('guesses beats for a rewritten line with another syllable count and flags it', () => {
    const { song, reviewLines } = rewrite(original(), 'Nu tändas tusen\nljus i mörka natten');
    // Old line: på(8) jor(9) dens rund(10); the beats go to word starts.
    expect(textsOf(song).slice(5)).toEqual(['ljus', 'i', 'mör', 'ka', 'nat', 'ten']);
    expect(beatsOf(song).slice(5)).toEqual([8, null, 9, null, 10, null]);
    expect(reviewLines).toBe(1);
  });

  it('keeps manual syllable splits of unchanged words', () => {
    let song = songWith('juleljus brinner');
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleSyllableBoundary(song, wordId, 5);
    song = toggleSyllableBoundary(song, wordId, 4);
    song = sync(song, [0, null, 1, 2, null]);
    expect(textsOf(song)).toEqual(['ju', 'le', 'ljus', 'brin', 'ner']);
    const { song: updated } = rewrite(song, 'juleljus brann');
    expect(textsOf(updated)).toEqual(['ju', 'le', 'ljus', 'brann']);
    expect(beatsOf(updated)).toEqual([0, null, 1, 2]);
  });

  it('re-syllabifies everything when asked to', () => {
    let song = songWith('juleljus');
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleSyllableBoundary(song, wordId, 5);
    song = toggleSyllableBoundary(song, wordId, 4);
    song = sync(song, [0, null, 1]);
    const { song: updated } = rewrite(song, 'juleljus', false);
    expect(textsOf(updated)).toEqual(['ju', 'lel', 'jus']);
    expect(beatsOf(updated)).toEqual([0, null, 1]);
  });
});

describe('mapSegment', () => {
  const syl = (beat: number | null, wordStart = true) => ({ beat: beat ?? undefined, wordStart });

  it('prefers word starts for the beats', () => {
    const old = [syl(0), syl(null, false), syl(1), syl(null, false)];
    const next = [syl(null), syl(null, false), syl(null, false), syl(null), syl(null, false)];
    expect(mapSegment(old, next)).toEqual({ beats: [0, undefined, undefined, 1, undefined], guessed: true });
  });

  it('drops beats evenly when there are fewer syllables than beats', () => {
    const old = [syl(0), syl(1), syl(2), syl(3)];
    expect(mapSegment(old, [syl(null), syl(null)]).beats).toEqual([0, 3]);
  });
});
