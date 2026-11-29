import {
  type CSSProperties,
  type MouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  type BeatCell,
  type ChordClipboard,
  clearBars,
  computeBeatCells,
  copyBars,
  isValidChord,
  pasteBars,
  setChord,
} from '../model/chords';
import { addBarAtEnd, beatsPerBar, deleteBars, insertBars } from '../model/grid';
import { computeKeyChanges, DEFAULT_KEY, KEYS, keyAt, keyName, setKey } from '../model/music/key';
import { transposeSong } from '../model/music/transposeSong';
import type { Song } from '../model/types';
import styles from './ChordsView.module.css';
import { TransposeControl } from './TransposeControl';

const CLIPBOARD_KEY = 'vispop.chordClipboard';

type Selection =
  | { type: 'beat'; beat: number }
  | { type: 'bars'; anchor: number; focus: number }
  | null;

interface Props {
  song: Song;
  onChange: (update: (song: Song) => Song) => void;
}

function loadClipboard(): ChordClipboard | null {
  try {
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    return raw ? (JSON.parse(raw) as ChordClipboard) : null;
  } catch {
    return null;
  }
}

const isTextInput = (target: EventTarget | null) =>
  target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

export function ChordsView({ song, onChange }: Props) {
  const cells = useMemo(() => computeBeatCells(song), [song]);
  const perBar = beatsPerBar(song);
  const bars = useMemo(() => {
    const result: BeatCell[][] = [];
    for (const cell of cells) (result[cell.bar] ??= []).push(cell);
    return result;
  }, [cells]);

  const [selection, setSelection] = useState<Selection>(null);
  const [draft, setDraft] = useState('');
  const [clipboard, setClipboard] = useState<ChordClipboard | null>(loadClipboard);

  const chordOf = (beat: number) => song.chords[beat] ?? '';
  const selectedBars =
    selection?.type === 'bars'
      ? {
          from: Math.min(selection.anchor, selection.focus),
          to: Math.max(selection.anchor, selection.focus),
        }
      : null;
  const selectedBeat = selection?.type === 'beat' ? selection.beat : undefined;
  const barCount = selectedBars ? selectedBars.to - selectedBars.from + 1 : 0;
  const keyBeat = selectedBeat ?? (selectedBars ? selectedBars.from * perBar : undefined);
  const names = song.chordNames ?? 'sv';
  const keyChanges = new Map(computeKeyChanges(song).map((c) => [c.beat, c.key]));
  const inheritedKey =
    keyBeat === undefined || keyBeat === 0 ? DEFAULT_KEY : keyAt(song, keyBeat - 1).id;

  const selectBeat = (beat: number | undefined) => {
    if (beat === undefined || beat < 0 || beat >= cells.length) {
      setSelection(null);
      return;
    }
    setSelection({ type: 'beat', beat });
    setDraft(chordOf(beat));
  };

  const selectBar = (bar: number, event: MouseEvent) => {
    setSelection((prev) =>
      event.shiftKey && prev?.type === 'bars'
        ? { ...prev, focus: bar }
        : { type: 'bars', anchor: bar, focus: bar },
    );
  };

  /** Saves the draft for the selected beat. Returns false if the chord is invalid. */
  const commitDraft = () => {
    if (selectedBeat === undefined) return true;
    const value = draft.trim();
    if (value === chordOf(selectedBeat)) return true;
    if (value && !isValidChord(value)) return false;
    onChange((s) => setChord(s, selectedBeat, value));
    return true;
  };

  const copy = () => {
    if (!selectedBars) return;
    const copied = copyBars(song, selectedBars.from, selectedBars.to);
    setClipboard(copied);
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(copied));
  };

  const paste = () => {
    if (!clipboard || !selectedBars) return;
    const target = selectedBars.from;
    onChange((s) => pasteBars(s, clipboard, target));
    setSelection({ type: 'bars', anchor: target, focus: target + clipboard.bars.length - 1 });
  };

  const clear = () => {
    if (!selectedBars) return;
    onChange((s) => clearBars(s, selectedBars.from, selectedBars.to));
  };

  const insert = () => {
    if (!selectedBars) return;
    onChange((s) => insertBars(s, selectedBars.from, barCount));
  };

  const remove = () => {
    if (!selectedBars) return;
    const label =
      barCount === 1 ? `bar ${selectedBars.from + 1}` : `bars ${selectedBars.from + 1}–${selectedBars.to + 1}`;
    if (!window.confirm(`Delete ${label}? Their chords are removed and the beats of their syllables are cleared.`)) {
      return;
    }
    onChange((s) => deleteBars(s, selectedBars.from, selectedBars.to));
    setSelection(null);
  };

  const transpose = (semitones: number) => {
    // The open chord editor (already saved on blur) would show the old chord.
    if (selection?.type === 'beat') setSelection(null);
    onChange((s) => transposeSong(s, semitones));
  };

  // Keyboard shortcuts for bar selections: Cmd/Ctrl+C, Cmd/Ctrl+V, Delete, Escape.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === 'KeyC' && selectedBars) {
        e.preventDefault();
        copy();
      } else if (mod && e.code === 'KeyV' && selectedBars) {
        e.preventDefault();
        paste();
      } else if ((e.code === 'Delete' || e.code === 'Backspace') && selectedBars) {
        e.preventDefault();
        clear();
      } else if (e.code === 'Escape') {
        setSelection(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>, beat: number) => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Tab') {
      e.preventDefault();
      if (!commitDraft()) return;
      selectBeat(e.shiftKey ? beat - 1 : beat + 1);
    } else if (e.code === 'Escape') {
      e.stopPropagation();
      setSelection(null);
    }
  };

  const draftInvalid = draft.trim() !== '' && !isValidChord(draft);

  return (
    <div>
      <div className={styles.toolbar}>
        <span className={styles.selectionInfo}>
          {selectedBars
            ? barCount === 1
              ? `Bar ${selectedBars.from + 1} selected`
              : `Bars ${selectedBars.from + 1}–${selectedBars.to + 1} selected`
            : 'Click a bar number to select bars (shift-click for more)'}
        </span>
        <button type="button" className="button" disabled={!selectedBars} onClick={copy}>
          Copy
        </button>
        <button type="button" className="button" disabled={!clipboard || !selectedBars} onClick={paste}>
          Paste
          {clipboard ? ` (${clipboard.bars.length} bar${clipboard.bars.length > 1 ? 's' : ''})` : ''}
        </button>
        <button type="button" className="button" disabled={!selectedBars} onClick={clear}>
          Clear chords
        </button>
        <span className={styles.divider} />
        <button
          type="button"
          className="button"
          disabled={!selectedBars}
          title="Insert empty bars before the selection (moves chords and lyrics)"
          onClick={insert}
        >
          Insert {barCount > 1 ? `${barCount} bars` : 'bar'}
        </button>
        <button
          type="button"
          className="button"
          disabled={!selectedBars}
          title="Delete the selected bars (moves chords and lyrics)"
          onClick={remove}
        >
          Delete {barCount > 1 ? `${barCount} bars` : 'bar'}
        </button>
        <button type="button" className="button" onClick={() => onChange(addBarAtEnd)}>
          + Bar at end
        </button>
        <span className={styles.divider} />
        <label className={styles.keyPicker} title="Key from the selected beat (or bar) on">
          Key
          <select
            className="input"
            disabled={keyBeat === undefined}
            value={keyBeat === undefined ? '' : (song.keys?.[keyBeat] ?? '')}
            onChange={(e) =>
              keyBeat !== undefined && onChange((s) => setKey(s, keyBeat, e.target.value || undefined))
            }
          >
            <option value="">
              {keyBeat === undefined ? 'Select a beat' : `${keyName(inheritedKey, names)} (no change)`}
            </option>
            {[false, true].map((minor) => (
              <optgroup key={String(minor)} label={minor ? 'Minor' : 'Major'}>
                {KEYS.filter((k) => k.minor === minor).map((k) => (
                  <option key={k.id} value={k.id}>
                    {keyName(k.id, names)}
                    {k.fifths === 0 ? '' : ` (${Math.abs(k.fifths)}${k.fifths > 0 ? '♯' : '♭'})`}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <span className={styles.divider} />
        <TransposeControl song={song} onTranspose={transpose} />
      </div>

      {cells.length === 0 && (
        <p className={styles.empty}>
          No bars yet. Mark syllables as beats in the Beats tab, or add bars here.
        </p>
      )}

      <div className={styles.grid} style={{ '--beats': perBar } as CSSProperties}>
        {bars.map((barCells, bar) => {
          const barSelected = selectedBars && bar >= selectedBars.from && bar <= selectedBars.to;
          return (
            <div key={bar} className={`${styles.bar} ${barSelected ? styles.barSelected : ''}`}>
              <button
                type="button"
                className={styles.barHeader}
                title="Select bar (shift-click to extend)"
                onClick={(e) => selectBar(bar, e)}
              >
                {bar + 1}
              </button>
              <div className={styles.beats}>
                {barCells.map((cell) => {
                  const editing = selectedBeat === cell.beat;
                  const keyChange = keyChanges.get(cell.beat);
                  return (
                    <div
                      key={cell.beat}
                      role="button"
                      tabIndex={editing ? -1 : 0}
                      aria-label={`Beat ${cell.beatInBar + 1} of bar ${bar + 1}`}
                      className={`${styles.beat} ${editing ? styles.beatSelected : ''}`}
                      onClick={() => !editing && selectBeat(cell.beat)}
                      onKeyDown={(e) => {
                        if (!editing && (e.code === 'Enter' || e.code === 'Space')) {
                          e.preventDefault();
                          selectBeat(cell.beat);
                        }
                      }}
                    >
                      {keyChange && (
                        <span className={styles.keyBadge} title="Key">
                          {keyName(keyChange.id, names)}
                        </span>
                      )}
                      <div className={styles.chord}>
                        {editing ? (
                          <input
                            autoFocus
                            className={`${styles.chordInput} ${draftInvalid ? styles.invalid : ''}`}
                            value={draft}
                            placeholder="Chord"
                            aria-label="Chord"
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => onInputKeyDown(e, cell.beat)}
                            onBlur={commitDraft}
                          />
                        ) : (
                          chordOf(cell.beat)
                        )}
                      </div>
                      <div className={`${styles.lyrics} ${cell.onBeat ? '' : styles.rest}`}>
                        {cell.lyrics || '·'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
