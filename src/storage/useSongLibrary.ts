import { useCallback, useEffect, useState } from 'react';
import { createSong } from '../model/song';
import type { Song } from '../model/types';
import { loadSongs, saveSongs } from './songStorage';
import { type ImportMode, mergeSongs } from './transfer';

export function useSongLibrary() {
  const [songs, setSongs] = useState<Song[]>(loadSongs);

  useEffect(() => {
    saveSongs(songs);
  }, [songs]);

  const addSong = useCallback((song: Song = createSong()) => {
    setSongs((prev) => [...prev, song]);
    return song;
  }, []);

  const updateSong = useCallback((id: string, update: (song: Song) => Song) => {
    setSongs((prev) =>
      prev.map((s) => (s.id === id ? { ...update(s), updatedAt: new Date().toISOString() } : s)),
    );
  }, []);

  const deleteSong = useCallback((id: string) => {
    setSongs((prev) => prev.filter((s) => s.id !== id));
  }, []);

  /** Returns the ids the imported songs got in the library. */
  const importSongs = (imported: Song[], mode: ImportMode) => {
    const result = mergeSongs(songs, imported, mode);
    setSongs(result.songs);
    return result.importedIds;
  };

  return { songs, addSong, updateSong, deleteSong, importSongs };
}
