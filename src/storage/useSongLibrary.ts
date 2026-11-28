import { useCallback, useEffect, useState } from 'react';
import { createSong } from '../model/song';
import type { Song } from '../model/types';
import { loadSongs, saveSongs } from './songStorage';

export function useSongLibrary() {
  const [songs, setSongs] = useState<Song[]>(loadSongs);

  useEffect(() => {
    saveSongs(songs);
  }, [songs]);

  const addSong = useCallback(() => {
    const song = createSong();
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

  return { songs, addSong, updateSong, deleteSong };
}
