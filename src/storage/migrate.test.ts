import { describe, expect, it } from 'vitest';
import { migrateSongs } from './migrate';

const storedSong = (syllables: object[], chords?: Record<string, string>) => ({
  id: 's',
  title: 'T',
  language: 'sv',
  timeSignature: { beatsPerBar: 4, beatUnit: 4 },
  rawLyrics: '',
  parsedFrom: '',
  stanzas: [{ id: 'st', lines: [{ id: 'l', words: [{ id: 'w', syllables }] }] }],
  ...(chords && { chords }),
  createdAt: '',
  updatedAt: '',
});

const syllablesOf = (songs: ReturnType<typeof migrateSongs>) =>
  songs?.[0].stanzas[0].lines[0].words[0].syllables;

describe('migrateSongs', () => {
  it('converts relative beats and syllable-anchored chords (v2) to the beat grid', () => {
    const songs = migrateSongs(2, [
      storedSong(
        [
          { id: 'nu', text: 'Nu', onBeat: true, emptyBeatsBefore: 3 },
          { id: 'tan', text: 'tän' },
          { id: 'ljus', text: 'ljus', onBeat: true, emptyBeatsAfter: 1 },
          { id: 'pa', text: 'på', onBeat: true },
        ],
        { nu: 'C', 'ljus>0': 'G', 'nu<1': 'F', gone: 'D' },
      ),
    ]);
    expect(syllablesOf(songs)).toEqual([
      { id: 'nu', text: 'Nu', beat: 3 },
      { id: 'tan', text: 'tän' },
      { id: 'ljus', text: 'ljus', beat: 4 },
      { id: 'pa', text: 'på', beat: 6 },
    ]);
    expect(songs?.[0].chords).toEqual({ 1: 'F', 3: 'C', 5: 'G' });
    expect(songs?.[0].bars).toBe(2);
  });

  it('converts v1 songs', () => {
    const songs = migrateSongs(1, [
      storedSong([
        { id: 'a', text: 'a', beat: { emptyBeatsBefore: 2 } },
        { id: 'b', text: 'b', beat: { emptyBeatsBefore: 0 } },
      ]),
    ]);
    expect(syllablesOf(songs)).toEqual([
      { id: 'a', text: 'a', beat: 2 },
      { id: 'b', text: 'b', beat: 3 },
    ]);
    expect(songs?.[0].chords).toEqual({});
  });

  it('rejects unknown versions', () => {
    expect(migrateSongs(99, [])).toBeNull();
  });
});
