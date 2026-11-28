import { Fragment } from 'react';
import type { BeatLayout, BeatPosition } from '../model/beats';
import { changeEmptyBeats, type EmptyBeatSide, toggleBeat } from '../model/song';
import type { Song, Syllable } from '../model/types';
import styles from './LyricsView.module.css';

interface Props {
  song: Song;
  layout: BeatLayout;
  onChange: (update: (song: Song) => Song) => void;
}

function BarLine({ position }: { position: BeatPosition }) {
  return (
    <span className={styles.barLine} title={`Bar ${position.bar + 1}`}>
      <span className={styles.barNumber}>{position.bar + 1}</span>
    </span>
  );
}

export function BeatsView({ song, layout, onChange }: Props) {
  const renderEmptyBeats = (syllable: Syllable, side: EmptyBeatSide, beats: BeatPosition[]) =>
    beats.map((empty) => (
      <Fragment key={`${side}-${empty.beat}`}>
        {empty.beatInBar === 0 && <BarLine position={empty} />}
        <button
          type="button"
          className={styles.rest}
          title="Empty beat – click to remove"
          onClick={() => onChange((s) => changeEmptyBeats(s, syllable.id, side, -1))}
        >
          <span className={styles.beatNumber}>{empty.beatInBar + 1}</span>
          <span className={styles.text}>·</span>
        </button>
      </Fragment>
    ));

  const renderSyllable = (syllable: Syllable) => {
    const beats = layout.bySyllable.get(syllable.id);
    const position = beats?.position;
    return (
      <Fragment key={syllable.id}>
        {renderEmptyBeats(syllable, 'before', beats?.emptyBefore ?? [])}
        {position?.beatInBar === 0 && <BarLine position={position} />}
        <span className={styles.cell}>
          <button
            type="button"
            className={`${styles.addRest} ${styles.addBefore}`}
            title="Add an empty beat before this syllable"
            onClick={() => onChange((s) => changeEmptyBeats(s, syllable.id, 'before', 1))}
          >
            +
          </button>
          <button
            type="button"
            className={`${styles.syllable} ${position ? styles.onBeat : ''}`}
            aria-pressed={Boolean(position)}
            onClick={() => onChange((s) => toggleBeat(s, syllable.id))}
          >
            <span className={styles.beatNumber}>{position ? position.beatInBar + 1 : ''}</span>
            <span className={styles.text}>{syllable.text}</span>
          </button>
          <button
            type="button"
            className={`${styles.addRest} ${styles.addAfter}`}
            title="Add an empty beat after this syllable"
            onClick={() => onChange((s) => changeEmptyBeats(s, syllable.id, 'after', 1))}
          >
            +
          </button>
        </span>
        {renderEmptyBeats(syllable, 'after', beats?.emptyAfter ?? [])}
      </Fragment>
    );
  };

  return (
    <div className={styles.lyrics}>
      {song.stanzas.map((stanza) => (
        <div key={stanza.id} className={styles.stanza}>
          {stanza.lines.map((line) => (
            <div key={line.id} className={styles.line}>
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
