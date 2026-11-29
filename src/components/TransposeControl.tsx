import { getKey, keyName } from '../model/music/key';
import type { Song } from '../model/types';
import styles from './TransposeControl.module.css';

interface Props {
  song: Song;
  onTranspose: (semitones: number) => void;
}

/** Half step down/up buttons around the song's starting key. */
export function TransposeControl({ song, onTranspose }: Props) {
  const key = keyName(getKey(song.keys?.[0]).id, song.chordNames ?? 'sv');
  return (
    <div className={styles.transpose} role="group" aria-label="Transpose">
      <span>Transpose</span>
      <button
        type="button"
        className="button"
        title="Transpose down a half step (chords and keys)"
        aria-label="Transpose down a half step"
        onClick={() => onTranspose(-1)}
      >
        ▼
      </button>
      <span className={styles.key} title="Key at the start of the song">
        {key}
      </span>
      <button
        type="button"
        className="button"
        title="Transpose up a half step (chords and keys)"
        aria-label="Transpose up a half step"
        onClick={() => onTranspose(1)}
      >
        ▲
      </button>
    </div>
  );
}
