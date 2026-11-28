import type { Song, Syllable } from '../model/types';

const STORAGE_KEY = 'vispop.library';
const VERSION = 2;

interface StoredLibrary {
  version: number;
  songs: Song[];
}

/** v1 stored `beat: { emptyBeatsBefore }` on on-beat syllables only. */
function migrateV1(songs: Song[]): Song[] {
  const migrateSyllable = (s: Syllable & { beat?: { emptyBeatsBefore: number } }): Syllable => {
    const { beat, ...rest } = s;
    if (!beat) return rest;
    return {
      ...rest,
      onBeat: true,
      ...(beat.emptyBeatsBefore > 0 && { emptyBeatsBefore: beat.emptyBeatsBefore }),
    };
  };
  return songs.map((song) => ({
    ...song,
    stanzas: song.stanzas.map((stanza) => ({
      ...stanza,
      lines: stanza.lines.map((line) => ({
        ...line,
        words: line.words.map((word) => ({
          ...word,
          syllables: word.syllables.map(migrateSyllable),
        })),
      })),
    })),
  }));
}

export function loadSongs(): Song[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as StoredLibrary;
    if (!Array.isArray(data.songs)) return [];
    if (data.version === 1) return migrateV1(data.songs);
    if (data.version !== VERSION) return [];
    return data.songs;
  } catch (error) {
    console.error('Could not load songs from local storage', error);
    return [];
  }
}

export function saveSongs(songs: Song[]): void {
  try {
    const data: StoredLibrary = { version: VERSION, songs };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Could not save songs to local storage', error);
  }
}
