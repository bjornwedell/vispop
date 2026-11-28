import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import { SongEditor } from './components/SongEditor';
import { SongList } from './components/SongList';
import { ExportDialog, ImportDialog } from './components/TransferDialogs';
import { duplicateSong } from './model/song';
import type { Song } from './model/types';
import { createExport, exportFileName, parseImport } from './storage/transfer';
import { useSongLibrary } from './storage/useSongLibrary';

const SELECTED_KEY = 'vispop.selectedSongId';

const App = () => {
  const { songs, addSong, updateSong, deleteSong, importSongs } = useSongLibrary();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState<{ fileName: string; songs: Song[] } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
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

  const handleExport = (chosen: Song[]) => {
    const blob = new Blob([JSON.stringify(createExport(chosen), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFileName(chosen);
    link.click();
    URL.revokeObjectURL(url);
    setExporting(false);
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setImporting({ fileName: file.name, songs: parseImport(await file.text()) });
    } catch (error) {
      window.alert(`Could not import ${file.name}: ${(error as Error).message}`);
    }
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
          onImport={() => fileInput.current?.click()}
          onExport={() => setExporting(true)}
        />
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={handleFile}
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
      {exporting && (
        <ExportDialog
          songs={songs}
          initialSelected={new Set(selected ? [selected.id] : [])}
          onExport={handleExport}
          onClose={() => setExporting(false)}
        />
      )}
      {importing && (
        <ImportDialog
          fileName={importing.fileName}
          songs={importing.songs}
          existingIds={new Set(songs.map((s) => s.id))}
          onImport={(chosen, mode) => {
            setSelectedId(importSongs(chosen, mode)[0]);
            setImporting(null);
          }}
          onClose={() => setImporting(null)}
        />
      )}
    </div>
  );
};

export default App;
