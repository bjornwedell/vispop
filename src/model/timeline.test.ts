import { describe, expect, it } from 'vitest';
import { applyLyrics, changeEmptyBeats, createSong, toggleBeat } from './song';
import { computeTimeline } from './timeline';
import type { Song } from './types';

function songWith(lyrics: string, beats: string[]): Song {
  let song = applyLyrics({ ...createSong(), rawLyrics: lyrics });
  for (const stanza of song.stanzas)
    for (const line of stanza.lines)
      for (const word of line.words)
        for (const s of word.syllables) if (beats.includes(s.text)) song = toggleBeat(song, s.id);
  return song;
}

const beatsOf = (song: Song) =>
  computeTimeline(song).syllables.map((s) => [s.displayText, s.beat]);

describe('computeTimeline', () => {
  it('spreads off-beat syllables evenly between beats', () => {
    const song = songWith('tusen, tusen stråla', ['tu', 'strå']);
    expect(beatsOf(song)).toEqual([
      ['tu-', 0],
      ['sen,', 0.5],
      ['tu-', 1],
      ['sen', 1.5],
      ['strå-', 2],
      ['la', 2.5],
    ]);
  });

  it('places off-beat syllables after empty beats and before the next beat', () => {
    let song = songWith('och nu ljus', ['nu', 'ljus']);
    const [och, , ljus] = computeTimeline(song).syllables;
    song = changeEmptyBeats(song, och.id, 'before', 3);
    song = changeEmptyBeats(song, ljus.id, 'after', 2);
    const timeline = computeTimeline(song);
    expect(timeline.syllables.map((s) => s.beat)).toEqual([2.5, 3, 4]);
    expect(timeline.totalBeats).toBe(7);
  });

  it('marks line starts', () => {
    const song = songWith('a b\nc', []);
    expect(computeTimeline(song).syllables.map((s) => s.lineStart)).toEqual([true, false, true]);
  });
});
