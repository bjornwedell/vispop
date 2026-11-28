import type { Song } from '../model/types';
import styles from './SongList.module.css';

interface Props {
  songs: Song[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onAdd: () => void;
}

export function SongList({ songs, selectedId, onSelect, onAdd }: Props) {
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
    </nav>
  );
}
