import { useCallback, useState } from 'react';
import { totalBars, totalBeats } from '../model/grid';
import { updateLyrics } from '../model/resync';
import { setChordNames, transposeSong } from '../model/music/transposeSong';
import { allLines, clearBeats, hasBeatMarks } from '../model/song';
import { LANGUAGES } from '../model/syllabify';
import type { ChordNames, Song } from '../model/types';
import { BeatsView } from './BeatsView';
import { ChordsView } from './ChordsView';
import { MelodyView } from './MelodyView';
import { PlayView } from './PlayView';
import { ScoreExport } from './score/ScoreExport';
import styles from './SongEditor.module.css';
import { SyllablesView } from './SyllablesView';
import { TimeSignatureInput } from './TimeSignatureInput';

type Tab = 'lyrics' | 'syllables' | 'beats' | 'chords' | 'melody' | 'play';

const TABS: { id: Tab; label: string }[] = [
  { id: 'lyrics', label: '1. Lyrics' },
  { id: 'syllables', label: '2. Syllables' },
  { id: 'beats', label: '3. Beats' },
  { id: 'chords', label: '4. Chords' },
  { id: 'melody', label: '5. Melody' },
  { id: 'play', label: '▶ Play' },
];

interface Props {
  song: Song;
  onChange: (update: (song: Song) => Song) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

export function SongEditor({ song, onChange, onDelete, onDuplicate }: Props) {
  const [tab, setTab] = useState<Tab>(song.stanzas.length > 0 ? 'beats' : 'lyrics');
  const [notice, setNotice] = useState<string | null>(null);
  const [exportingScore, setExportingScore] = useState(false);
  const reviewLines = allLines(song).filter((line) => line.review).length;

  const applyUpdate = (target: Song, keepSyllables: boolean) => {
    const hadBeats = hasBeatMarks(target);
    const result = updateLyrics(target, keepSyllables);
    onChange(() => result.song);
    setNotice(
      hadBeats && result.reviewLines > 0
        ? `Lyrics updated. ${result.reviewLines} line${result.reviewLines > 1 ? 's' : ''} got new or guessed beats – marked in the Beats tab.`
        : null,
    );
  };

  const selectTab = (next: Tab) => {
    if (next !== 'lyrics' && song.rawLyrics !== song.parsedFrom) applyUpdate(song, true);
    setTab(next);
  };

  const changeLanguage = (language: string) => applyUpdate({ ...song, language }, false);

  const changeTempo = useCallback(
    (tempo: number) => onChange((s) => ({ ...s, tempo })),
    [onChange],
  );

  const transpose = (semitones: number) => onChange((s) => transposeSong(s, semitones));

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
          className="button"
          title="Print the song as a score: chords, lyrics and staves"
          disabled={totalBeats(song) === 0}
          onClick={() => setExportingScore(true)}
        >
          Export score…
        </button>
        <button
          type="button"
          className="button"
          title="Copy the song, e.g. to write new lyrics over the same music"
          onClick={onDuplicate}
        >
          Duplicate
        </button>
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
        <label className={styles.field}>
          <span className={styles.label}>Chord names</span>
          <select
            className="input"
            value={song.chordNames ?? 'sv'}
            title="How B and H are written in chord symbols; switching renames the chords"
            onChange={(e) =>
              onChange((s) => setChordNames(s, e.target.value as ChordNames))
            }
          >
            <option value="sv">Swedish (H, B = B♭)</option>
            <option value="intl">International (B, B♭)</option>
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

      {exportingScore && <ScoreExport song={song} onClose={() => setExportingScore(false)} />}

      {notice && (
        <div className={styles.banner}>
          {notice}
          <button type="button" className="button" onClick={() => setNotice(null)}>
            OK
          </button>
        </div>
      )}

      {tab === 'lyrics' && (
        <section>
          <p className={styles.help}>
            Paste or type the lyrics. Separate verses with a blank line. When you continue, the
            text is split into syllables. Edited lyrics keep their sync: unchanged lines keep their
            beats, and changed lines get beats from the lines they replace.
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

      {tab === 'beats' && (
        <section>
          <p className={styles.help}>
            Click a syllable to put it on the next beat, or to take it off its beat. Hover an
            on-beat syllable and use the <b>+</b> on its left to move it a beat later, or on its
            right to hold it a beat longer. Click an empty beat to remove it. Moving a syllable
            also moves the syllables right after it, until a rest absorbs the change – chords stay
            on their beats.
          </p>
          <div className={styles.beatStats}>
            <span>
              {totalBeats(song)} beats · {totalBars(song)} bars
              {reviewLines > 0 && ` · ${reviewLines} line${reviewLines > 1 ? 's' : ''} to check`}
            </span>
            <button
              type="button"
              className="button"
              disabled={!hasBeatMarks(song)}
              onClick={() => {
                if (window.confirm('Take all syllables off their beats? Chords are kept.')) {
                  onChange(clearBeats);
                }
              }}
            >
              Clear beats
            </button>
          </div>
          <BeatsView song={song} onChange={onChange} />
        </section>
      )}

      {tab === 'chords' && (
        <section>
          <p className={styles.help}>
            Click a beat and type a chord (e.g. C, Am, D#m7, Hm, G/H). <b>Enter</b>/<b>Tab</b> saves
            and moves to the next beat, an empty value removes the chord. Select bars by clicking
            their numbers (shift-click for more), then copy (<b>⌘/Ctrl+C</b>), select the first
            target bar and paste (<b>⌘/Ctrl+V</b>). Inserting or deleting bars moves both chords
            and lyrics.
          </p>
          <ChordsView song={song} onChange={onChange} />
        </section>
      )}

      {tab === 'melody' && (
        <section>
          <p className={styles.help}>
            Every syllable has a note: by default the highest note of its chord, sung on its
            beat (or sharing it with the syllables after it). Click a note or a syllable to
            select it. Drag it sideways or use <b>←</b>/<b>→</b> to move it a sixteenth – the
            note before it follows, the next note stays. <b>Shift+←/→</b> makes it shorter or
            longer. Drag it up/down or use <b>↑</b>/<b>↓</b> to move it a step in the key,{' '}
            <b>Shift+↑/↓</b> a semitone. <b>Tab</b> selects the next note, <b>Delete</b> resets
            it. <b>Play</b> (<b>Space</b>) plays from the selected note at the song tempo,{' '}
            <b>Stop</b> (<b>Space</b>) stops. The lyrics in Play follow the melody.
          </p>
          <MelodyView song={song} onChange={onChange} />
        </section>
      )}

      {tab === 'play' && (
        <section>
          <p className={styles.help}>
            Click a syllable when it is sung to start (or re-sync) the song from it. Tap{' '}
            <b>space</b> on the beat to set the tempo – each tap also snaps the song to the nearest
            beat. <b>Esc</b> stops.
          </p>
          <PlayView song={song} onTempoChange={changeTempo} onTranspose={transpose} />
        </section>
      )}
    </div>
  );
}
