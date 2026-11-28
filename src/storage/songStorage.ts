import type { Song } from '../model/types';
import { CURRENT_VERSION, migrateSongs } from './migrate';

const STORAGE_KEY = 'vispop.library';

interface StoredLibrary {
  version: number;
  songs: unknown[];
}

export function loadSongs(): Song[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as StoredLibrary;
    if (!Array.isArray(data.songs)) return [];
    if (data.version !== CURRENT_VERSION) {
      localStorage.setItem(`${STORAGE_KEY}.backup-v${data.version}`, raw);
    }
    const songs = migrateSongs(data.version, data.songs);
    if (!songs) {
      console.error(`Unknown song library version ${data.version}`);
      return [];
    }
    return songs;
  } catch (error) {
    console.error('Could not load songs from local storage', error);
    return [];
  }
}

export function saveSongs(songs: Song[]): void {
  try {
    const data: StoredLibrary = { version: CURRENT_VERSION, songs };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Could not save songs to local storage', error);
  }
}
