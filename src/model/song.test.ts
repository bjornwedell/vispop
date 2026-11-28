import { describe, expect, it } from 'vitest';
import { computeBeatLayout } from './beats';
import {
  allSyllables,
  applyLyrics,
  changeEmptyBeats,
  createSong,
  toggleBeat,
  toggleSyllableBoundary,
} from './song';
import type { Song } from './types';

function songWith(lyrics: string, beatsPerBar = 4): Song {
  return applyLyrics({
    ...createSong(),
    rawLyrics: lyrics,
    timeSignature: { beatsPerBar, beatUnit: 4 },
  });
}

const syllables = (song: Song) => [...allSyllables(song)];

describe('applyLyrics', () => {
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

describe('computeBeatLayout', () => {
  it('numbers beats sequentially and places bars by time signature', () => {
    let song = songWith('a b c d e', 3);
    for (const s of syllables(song)) song = toggleBeat(song, s.id);
    const layout = computeBeatLayout(song);
    const positions = syllables(song).map((s) => layout.bySyllable.get(s.id)?.position);
    expect(positions.map((p) => [p?.bar, p?.beatInBar])).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ]);
    expect(layout.totalBars).toBe(2);
  });

  it('supports a pickup and held notes through empty beats', () => {
    let song = songWith('och nu sjung');
    const [och, nu, sjung] = syllables(song);
    song = toggleBeat(song, och.id);
    song = toggleBeat(song, nu.id);
    song = toggleBeat(song, sjung.id);
    song = changeEmptyBeats(song, och.id, 'before', 3);
    song = changeEmptyBeats(song, sjung.id, 'before', 2);

    const layout = computeBeatLayout(song);
    expect(layout.bySyllable.get(och.id)?.position).toEqual({ beat: 3, bar: 0, beatInBar: 3 });
    expect(layout.bySyllable.get(nu.id)?.position).toEqual({ beat: 4, bar: 1, beatInBar: 0 });
    expect(layout.bySyllable.get(sjung.id)?.emptyBefore.map((b) => b.beat)).toEqual([5, 6]);
    expect(layout.bySyllable.get(sjung.id)?.position?.beat).toBe(7);
  });

  it('holds a syllable with empty beats after it, also at the end of the song', () => {
    let song = songWith('ljus och sjung');
    const [ljus, och, sjung] = syllables(song);
    song = toggleBeat(song, ljus.id);
    song = toggleBeat(song, sjung.id);
    song = changeEmptyBeats(song, ljus.id, 'after', 1);
    song = changeEmptyBeats(song, sjung.id, 'after', 2);

    const layout = computeBeatLayout(song);
    expect(layout.bySyllable.get(ljus.id)?.position?.beat).toBe(0);
    expect(layout.bySyllable.get(ljus.id)?.emptyAfter.map((b) => b.beat)).toEqual([1]);
    expect(layout.bySyllable.has(och.id)).toBe(false);
    expect(layout.bySyllable.get(sjung.id)?.position?.beat).toBe(2);
    expect(layout.totalBeats).toBe(5);
  });

  it('counts empty beats on off-beat syllables', () => {
    let song = songWith('och nu');
    const [och, nu] = syllables(song);
    song = changeEmptyBeats(song, och.id, 'before', 3);
    song = toggleBeat(song, nu.id);
    expect(computeBeatLayout(song).bySyllable.get(nu.id)?.position?.beat).toBe(3);
  });

  it('never lets empty beats go negative and omits zero values', () => {
    let song = songWith('hej');
    const [hej] = syllables(song);
    song = changeEmptyBeats(song, hej.id, 'after', 1);
    song = changeEmptyBeats(song, hej.id, 'after', -2);
    expect(syllables(song)[0]).toEqual({ id: hej.id, text: 'hej' });
  });
});

describe('toggleSyllableBoundary', () => {
  it('merges two syllables and keeps the beat mark', () => {
    let song = songWith('vinter');
    const [vin, ter] = syllables(song);
    song = toggleBeat(song, ter.id);
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleSyllableBoundary(song, wordId, 3);
    const merged = syllables(song);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toEqual({ id: vin.id, text: 'vinter', onBeat: true });
  });

  it('splits a syllable and keeps the original id on the first part', () => {
    let song = songWith('hm');
    const [hm] = syllables(song);
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleSyllableBoundary(song, wordId, 1);
    const parts = syllables(song);
    expect(parts.map((s) => s.text)).toEqual(['h', 'm']);
    expect(parts[0].id).toBe(hm.id);
    expect(parts[1].id).not.toBe(hm.id);
  });

  it('keeps empty beats on the outer edges when splitting and merging', () => {
    let song = songWith('hm');
    const [hm] = syllables(song);
    const wordId = song.stanzas[0].lines[0].words[0].id;
    song = toggleBeat(song, hm.id);
    song = changeEmptyBeats(song, hm.id, 'before', 1);
    song = changeEmptyBeats(song, hm.id, 'after', 2);
    song = toggleSyllableBoundary(song, wordId, 1);
    const [h, m] = syllables(song);
    expect(h).toEqual({ id: hm.id, text: 'h', onBeat: true, emptyBeatsBefore: 1 });
    expect(m).toEqual({ id: m.id, text: 'm', emptyBeatsAfter: 2 });

    song = toggleSyllableBoundary(song, wordId, 1);
    expect(syllables(song)).toEqual([
      { id: hm.id, text: 'hm', onBeat: true, emptyBeatsBefore: 1, emptyBeatsAfter: 2 },
    ]);
  });
});
