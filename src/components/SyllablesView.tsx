import { Fragment } from 'react';
import { toggleSyllableBoundary } from '../model/song';
import type { Song, Word } from '../model/types';
import styles from './LyricsView.module.css';

interface Props {
  song: Song;
  onChange: (update: (song: Song) => Song) => void;
}

function WordEditor({ word, onToggle }: { word: Word; onToggle: (charIndex: number) => void }) {
  const chars: { char: string; onBeat: boolean; boundaryBefore: boolean }[] = [];
  for (const syllable of word.syllables) {
    Array.from(syllable.text).forEach((char, i) => {
      chars.push({ char, onBeat: syllable.beat !== undefined, boundaryBefore: i === 0 });
    });
  }

  return (
    <span className={styles.editWord}>
      {chars.map(({ char, onBeat, boundaryBefore }, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <button
              type="button"
              className={boundaryBefore ? styles.boundary : styles.gap}
              title={boundaryBefore ? 'Merge syllables' : 'Split syllable here'}
              onClick={() => onToggle(i)}
            >
              {boundaryBefore ? '·' : ''}
            </button>
          )}
          <span className={onBeat ? styles.charOnBeat : undefined}>{char}</span>
        </Fragment>
      ))}
    </span>
  );
}

export function SyllablesView({ song, onChange }: Props) {
  return (
    <div className={`${styles.lyrics} ${styles.editLyrics}`}>
      {song.stanzas.map((stanza) => (
        <div key={stanza.id} className={styles.stanza}>
          {stanza.lines.map((line) => (
            <div key={line.id} className={styles.line}>
              {line.words.map((word) => (
                <WordEditor
                  key={word.id}
                  word={word}
                  onToggle={(charIndex) =>
                    onChange((s) => toggleSyllableBoundary(s, word.id, charIndex))
                  }
                />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
