import { useCallback, useState } from 'react';
import { computeBeatLayout } from '../model/beats';
import { applyLyrics, clearBeats, hasBeatMarks, hasUserEdits } from '../model/song';
import { LANGUAGES } from '../model/syllabify';
import type { Song } from '../model/types';
import { BeatsView } from './BeatsView';
import { ChordsView } from './ChordsView';
import { PlayView } from './PlayView';
import styles from './SongEditor.module.css';
import { SyllablesView } from './SyllablesView';
import { TimeSignatureInput } from './TimeSignatureInput';

type Tab = 'lyrics' | 'syllables' | 'beats' | 'chords' | 'play';

const TABS: { id: Tab; label: string }[] = [
  { id: 'lyrics', label: '1. Lyrics' },
  { id: 'syllables', label: '2. Syllables' },
  { id: 'beats', label: '3. Beats' },
  { id: 'chords', label: '4. Chords' },
  { id: 'play', label: '▶ Play' },
];

const RESPLIT_WARNING =
  'Splitting the lyrics again will remove all beat marks and manual syllable edits. Continue?';

interface Props {
  song: Song;
  onChange: (update: (song: Song) => Song) => void;
  onDelete: () => void;
}

export function SongEditor({ song, onChange, onDelete }: Props) {
  const [tab, setTab] = useState<Tab>(song.stanzas.length > 0 ? 'beats' : 'lyrics');
  const lyricsChanged = song.rawLyrics !== song.parsedFrom;

  /** Re-splits silently when nothing would be lost; otherwise asks first. */
  const resplit = (target: Song, force: boolean) => {
    if (!hasUserEdits(song) || (force && window.confirm(RESPLIT_WARNING))) {
      onChange(() => applyLyrics(target));
      return true;
    }
    return false;
  };

  const selectTab = (next: Tab) => {
    if (next !== 'lyrics' && lyricsChanged) resplit(song, false);
    setTab(next);
  };

  const changeLanguage = (language: string) => {
    if (!resplit({ ...song, language }, true)) onChange((s) => ({ ...s, language }));
  };

  const layout = tab === 'beats' ? computeBeatLayout(song) : undefined;

  const changeTempo = useCallback(
    (tempo: number) => onChange((s) => ({ ...s, tempo })),
    [onChange],
  );

  return (
    <div className={styles.editor}>
      <header className={styles.header}>
        <input
          className={styles.title}
          value={song.title}
          placeholder="Song title"
          aria-label="Song title"
          onChange={(e) => onChange((s) => ({ ...s, title: e.target.value }))}
        />
        <button
          type="button"
          className="button danger"
          onClick={() => {
            if (window.confirm(`Delete "${song.title}"?`)) onDelete();
          }}
        >
          Delete song
        </button>
      </header>

      <div className={styles.settings}>
        <label className={styles.field}>
          <span className={styles.label}>Language</span>
          <select
            className="input"
            value={song.language}
            onChange={(e) => changeLanguage(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name}
              </option>
            ))}
          </select>
        </label>
        <TimeSignatureInput
          value={song.timeSignature}
          onChange={(timeSignature) => onChange((s) => ({ ...s, timeSignature }))}
        />
      </div>

      <div className={styles.tabs} role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`${styles.tab} ${tab === t.id ? styles.tabActive : ''}`}
            onClick={() => selectTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'lyrics' && lyricsChanged && (
        <div className={styles.banner}>
          The lyrics text has changed since it was split into syllables.
          <button type="button" className="button" onClick={() => resplit(song, true)}>
            Split again
          </button>
        </div>
      )}

      {tab === 'lyrics' && (
        <section>
          <p className={styles.help}>
            Paste or type the lyrics. Separate verses with a blank line. The text is split into
            syllables automatically when you continue to the next step.
          </p>
          <textarea
            className={`input ${styles.lyricsInput}`}
            value={song.rawLyrics}
            placeholder={'Nu tändas tusen juleljus\npå jordens mörka rund…'}
            onChange={(e) => onChange((s) => ({ ...s, rawLyrics: e.target.value }))}
          />
          <div className={styles.actions}>
            <button
              type="button"
              className="button primary"
              disabled={!song.rawLyrics.trim()}
              onClick={() => selectTab('syllables')}
            >
              Split into syllables →
            </button>
          </div>
        </section>
      )}

      {tab === 'syllables' && (
        <section>
          <p className={styles.help}>
            Click between two letters to split a syllable, or on a <b>·</b> to merge two
            syllables.
          </p>
          <SyllablesView song={song} onChange={onChange} />
        </section>
      )}

      {tab === 'beats' && layout && (
        <section>
          <p className={styles.help}>
            Click a syllable to toggle whether it is on a beat. Hover a syllable and use the{' '}
            <b>+</b> on its left or right to add an empty beat before or after it (rest, held
            note or pickup). Click an empty beat to remove it.
          </p>
          <div className={styles.beatStats}>
            <span>
              {layout.totalBeats} beats · {layout.totalBars} bars
            </span>
            <button
              type="button"
              className="button"
              disabled={!hasBeatMarks(song)}
              onClick={() => {
                if (window.confirm('Remove all beat marks, empty beats and chords?')) onChange(clearBeats);
              }}
            >
              Clear beats
            </button>
          </div>
          <BeatsView song={song} layout={layout} onChange={onChange} />
        </section>
      )}

      {tab === 'chords' && (
        <section>
          <p className={styles.help}>
            Click a beat and type a chord (e.g. C, Am, D#m7, Hm, G/H). <b>Enter</b>/<b>Tab</b> saves
            and moves to the next beat, an empty value removes the chord. Select bars by clicking
            their numbers, then copy (<b>⌘/Ctrl+C</b>), select the first target bar and paste (
            <b>⌘/Ctrl+V</b>).
          </p>
          <ChordsView song={song} onChange={onChange} />
        </section>
      )}

      {tab === 'play' && (
        <section>
          <p className={styles.help}>
            Click a syllable when it is sung to start (or re-sync) the song from it. Tap{' '}
            <b>space</b> on the beat to set the tempo – each tap also snaps the song to the nearest
            beat. <b>Esc</b> stops.
          </p>
          <PlayView song={song} onTempoChange={changeTempo} />
        </section>
      )}
    </div>
  );
}
