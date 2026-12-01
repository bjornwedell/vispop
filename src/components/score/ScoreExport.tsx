import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Song } from '../../model/types';
import {
  chooseStaves,
  loadParts,
  loadStaves,
  PART_OPTIONS,
  type PartId,
  STAVE_OPTIONS,
} from '../staveOptions';
import { Modal } from '../TransferDialogs';
import dialogStyles from '../TransferDialogs.module.css';
import exportStyles from './ScoreExport.module.css';
import { type ScoreOptions, ScoreSheet } from './ScoreSheet';
import styles from './ScoreSheet.module.css';

const OPTIONS_KEY = 'vispop.scoreOptions';

function loadOptions(): ScoreOptions {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY);
    if (raw) {
      const options = JSON.parse(raw) as ScoreOptions;
      return { ...options, parts: options.parts ?? loadParts() };
    }
  } catch {
    // Fall through to the default.
  }
  return { staves: loadStaves(), parts: loadParts(), chords: true };
}

interface Props {
  song: Song;
  onClose: () => void;
}

/** Asks which staves (transpositions) and whether chords to include, then shows the score. */
export function ScoreExport({ song, onClose }: Props) {
  const [options, setOptions] = useState(loadOptions);
  const [preview, setPreview] = useState(false);

  const toggleStave = (id: string) =>
    setOptions((o) => ({
      ...o,
      staves: o.staves.includes(id) ? o.staves.filter((s) => s !== id) : [...o.staves, id],
    }));

  const parts = options.parts ?? [];
  const togglePart = (id: PartId) =>
    setOptions((o) => {
      const current = o.parts ?? [];
      return { ...o, parts: current.includes(id) ? current.filter((p) => p !== id) : [...current, id] };
    });

  const showPreview = () => {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
    setPreview(true);
  };

  if (preview) return <ScorePreview song={song} options={options} onClose={onClose} />;

  return (
    <Modal title="Export score" onClose={onClose}>
      <p className={dialogStyles.help}>
        A printable score with the lyrics, the melody and the chords as notes, row by row.
        Choose what to include:
      </p>
      <fieldset className={exportStyles.group}>
        <legend>Staves (top to bottom)</legend>
        {STAVE_OPTIONS.map((option) => (
          <label key={option.id} className={exportStyles.option}>
            <input
              type="checkbox"
              checked={options.staves.includes(option.id)}
              onChange={() => toggleStave(option.id)}
            />
            <span>
              {option.id === 'C' || option.id === 'bass' ? option.name : `Written in ${option.name}`}
              <span className={exportStyles.description}>{option.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className={exportStyles.group}>
        <legend>Treble staves show</legend>
        {PART_OPTIONS.map((part) => (
          <label key={part.id} className={exportStyles.option}>
            <input
              type="checkbox"
              checked={parts.includes(part.id)}
              onChange={() => togglePart(part.id)}
            />
            <span>
              {part.name}
              <span className={exportStyles.description}>
                {part.description}, for each chosen staff above (not the bass)
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className={exportStyles.group}>
        <legend>Text</legend>
        <label className={exportStyles.option}>
          <input
            type="checkbox"
            checked={options.chords}
            onChange={() => setOptions((o) => ({ ...o, chords: !o.chords }))}
          />
          <span>
            Chords
            <span className={exportStyles.description}>Chord symbols above the lyrics</span>
          </span>
        </label>
      </fieldset>
      {chooseStaves(options.staves, parts).length === 0 && (
        <p className={exportStyles.warning}>No staves chosen: only the lyrics are printed.</p>
      )}
      <div className={dialogStyles.actions}>
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="button primary" onClick={showPreview}>
          Show score
        </button>
      </div>
    </Modal>
  );
}

function ScorePreview({ song, options, onClose }: Props & { options: ScoreOptions }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    // The document title becomes the suggested file name when saving as PDF.
    const title = document.title;
    document.title = song.title.trim() || 'Untitled song';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.title = title;
    };
  }, [onClose, song.title]);

  // Rendered next to #root so that printing can hide the app.
  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.toolbar}>
        <span className={styles.toolbarTitle}>Score preview – print or save as PDF</span>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
        <button type="button" className="button primary" onClick={() => window.print()}>
          Print…
        </button>
      </div>
      <div className={styles.scroll}>
        <ScoreSheet song={song} options={options} />
      </div>
    </div>,
    document.body,
  );
}
