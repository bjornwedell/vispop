import { useEffect, useState } from 'react';
import styles from './App.module.css';
import { SongEditor } from './components/SongEditor';
import { SongList } from './components/SongList';
import { duplicateSong } from './model/song';
import { useSongLibrary } from './storage/useSongLibrary';

const SELECTED_KEY = 'vispop.selectedSongId';

const App = () => {
  const { songs, addSong, updateSong, deleteSong } = useSongLibrary();
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    localStorage.getItem(SELECTED_KEY),
  );

  const selected = songs.find((s) => s.id === selectedId) ?? songs[0];

  useEffect(() => {
    if (selected) localStorage.setItem(SELECTED_KEY, selected.id);
  }, [selected]);

  const handleAdd = () => setSelectedId(addSong().id);

  const handleDelete = (id: string) => {
    deleteSong(id);
    setSelectedId(null);
  };

  return (
    <div className={styles.app}>
      <aside className={styles.sidebar}>
        <h1 className={styles.logo}>
          vis<span>pop</span>
        </h1>
        <SongList
          songs={songs}
          selectedId={selected?.id}
          onSelect={setSelectedId}
          onAdd={handleAdd}
        />
      </aside>
      <main className={styles.main}>
        {selected ? (
          <SongEditor
            key={selected.id}
            song={selected}
            onChange={(update) => updateSong(selected.id, update)}
            onDelete={() => handleDelete(selected.id)}
            onDuplicate={() => setSelectedId(addSong(duplicateSong(selected)).id)}
          />
        ) : (
          <div className={styles.empty}>
            <p>No songs yet.</p>
            <button type="button" className="button primary" onClick={handleAdd}>
              Create your first song
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
