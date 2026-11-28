import type { Song } from '../model/types';
import styles from './SongList.module.css';

interface Props {
  songs: Song[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onImport: () => void;
  onExport: () => void;
}

export function SongList({ songs, selectedId, onSelect, onAdd, onImport, onExport }: Props) {
  return (
    <nav>
      <ul className={styles.list}>
        {songs.map((song) => (
          <li key={song.id}>
            <button
              type="button"
              className={`${styles.item} ${song.id === selectedId ? styles.selected : ''}`}
              onClick={() => onSelect(song.id)}
            >
              {song.title.trim() || 'Untitled song'}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={`button ${styles.add}`} onClick={onAdd}>
        + New song
      </button>
      <div className={styles.transfer}>
        <button type="button" className="button" onClick={onImport}>
          Import…
        </button>
        <button type="button" className="button" disabled={songs.length === 0} onClick={onExport}>
          Export…
        </button>
      </div>
    </nav>
  );
}
