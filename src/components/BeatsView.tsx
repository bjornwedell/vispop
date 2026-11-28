import { Fragment } from 'react';
import type { BeatPosition } from '../model/grid';
import {
  delaySyllable,
  holdSyllable,
  pullBack,
  setLineReviewed,
  toggleBeat,
} from '../model/song';
import { computeBeatLayout, type RestBeat } from '../model/timeline';
import type { Song, Syllable } from '../model/types';
import styles from './LyricsView.module.css';

interface Props {
  song: Song;
  onChange: (update: (song: Song) => Song) => void;
}

function BarLine({ position }: { position: BeatPosition }) {
  return (
    <span className={styles.barLine} title={`Bar ${position.bar + 1}`}>
      <span className={styles.barNumber}>{position.bar + 1}</span>
    </span>
  );
}

export function BeatsView({ song, onChange }: Props) {
  const layout = computeBeatLayout(song);

  const renderRests = (rests: RestBeat[]) =>
    rests.map((rest) => {
      const { owner } = rest;
      return (
        <Fragment key={`rest-${rest.beat}`}>
          {rest.beatInBar === 0 && <BarLine position={rest} />}
          <button
            type="button"
            className={styles.rest}
            disabled={!owner}
            title={owner ? 'Empty beat – click to remove (moves the next syllables earlier)' : 'Empty beat'}
            onClick={() => owner && onChange((s) => pullBack(s, owner))}
          >
            <span className={styles.beatNumber}>{rest.beatInBar + 1}</span>
            <span className={styles.text}>·</span>
          </button>
        </Fragment>
      );
    });

  const renderSyllable = (syllable: Syllable) => {
    const info = layout.get(syllable.id);
    const position = info?.position;
    return (
      <Fragment key={syllable.id}>
        {renderRests(info?.restsBefore ?? [])}
        {position?.beatInBar === 0 && <BarLine position={position} />}
        <span className={styles.cell}>
          {position && (
            <button
              type="button"
              className={`${styles.addRest} ${styles.addBefore}`}
              title="Add an empty beat before this syllable (moves it later)"
              onClick={() => onChange((s) => delaySyllable(s, syllable.id))}
            >
              +
            </button>
          )}
          <button
            type="button"
            className={`${styles.syllable} ${position ? styles.onBeat : ''}`}
            aria-pressed={Boolean(position)}
            onClick={() => onChange((s) => toggleBeat(s, syllable.id))}
          >
            <span className={styles.beatNumber}>{position ? position.beatInBar + 1 : ''}</span>
            <span className={styles.text}>{syllable.text}</span>
          </button>
          {position && info?.hasNextOnBeat && (
            <button
              type="button"
              className={`${styles.addRest} ${styles.addAfter}`}
              title="Hold this syllable one more beat (moves the next syllables later)"
              onClick={() => onChange((s) => holdSyllable(s, syllable.id))}
            >
              +
            </button>
          )}
        </span>
        {renderRests(info?.restsAfter ?? [])}
      </Fragment>
    );
  };

  return (
    <div className={styles.lyrics}>
      {song.stanzas.map((stanza) => (
        <div key={stanza.id} className={styles.stanza}>
          {stanza.lines.map((line) => (
            <div key={line.id} className={`${styles.line} ${line.review ? styles.review : ''}`}>
              {line.review && (
                <button
                  type="button"
                  className={styles.reviewBadge}
                  title="Beats in this line were guessed from the previous lyrics. Click when checked."
                  onClick={() => onChange((s) => setLineReviewed(s, line.id))}
                >
                  check ✓
                </button>
              )}
              {line.words.map((word) => (
                <span key={word.id} className={styles.word}>
                  {word.syllables.map(renderSyllable)}
                </span>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
