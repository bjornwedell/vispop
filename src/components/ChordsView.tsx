import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  type BeatSlot,
  type ChordClipboard,
  clearBars,
  computeBeatSlots,
  copyBars,
  isValidChord,
  pasteBars,
  setChord,
} from '../model/chords';
import type { Song } from '../model/types';
import styles from './ChordsView.module.css';

const CLIPBOARD_KEY = 'vispop.chordClipboard';

type Selection =
  | { type: 'beat'; ref: string }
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
  const slots = useMemo(() => computeBeatSlots(song), [song]);
  const beatsPerBar = Math.max(1, song.timeSignature.beatsPerBar);
  const bars = useMemo(() => {
    const result: BeatSlot[][] = [];
    for (const slot of slots) (result[slot.bar] ??= []).push(slot);
    return result;
  }, [slots]);

  const [selection, setSelection] = useState<Selection>(null);
  const [draft, setDraft] = useState('');
  const [clipboard, setClipboard] = useState<ChordClipboard | null>(loadClipboard);

  const chordOf = (ref: string) => song.chords?.[ref] ?? '';
  const selectedBars =
    selection?.type === 'bars'
      ? {
          from: Math.min(selection.anchor, selection.focus),
          to: Math.max(selection.anchor, selection.focus),
        }
      : null;
  const selectedSlot =
    selection?.type === 'beat' ? slots.find((s) => s.ref === selection.ref) : undefined;
  const pasteTarget = selectedBars?.from;

  const selectBeat = (slot: BeatSlot | undefined) => {
    if (!slot) {
      setSelection(null);
      return;
    }
    setSelection({ type: 'beat', ref: slot.ref });
    setDraft(chordOf(slot.ref));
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
    if (!selectedSlot) return true;
    const value = draft.trim();
    if (value === chordOf(selectedSlot.ref)) return true;
    if (value && !isValidChord(value)) return false;
    onChange((s) => setChord(s, computeBeatSlots(s), selectedSlot.ref, value));
    return true;
  };

  const copy = () => {
    if (!selectedBars) return;
    const copied = copyBars(song, slots, selectedBars.from, selectedBars.to);
    setClipboard(copied);
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(copied));
  };

  const paste = () => {
    if (!clipboard || pasteTarget === undefined) return;
    onChange((s) => pasteBars(s, computeBeatSlots(s), clipboard, pasteTarget));
    const last = Math.min(pasteTarget + clipboard.bars.length - 1, bars.length - 1);
    setSelection({ type: 'bars', anchor: pasteTarget, focus: last });
  };

  const clear = () => {
    if (!selectedBars) return;
    onChange((s) => clearBars(s, computeBeatSlots(s), selectedBars.from, selectedBars.to));
  };

  // Keyboard shortcuts for bar selections: Cmd/Ctrl+C, Cmd/Ctrl+V, Delete, Escape.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === 'KeyC' && selectedBars) {
        e.preventDefault();
        copy();
      } else if (mod && e.code === 'KeyV' && pasteTarget !== undefined) {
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

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>, slot: BeatSlot) => {
    const index = slots.indexOf(slot);
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Tab') {
      e.preventDefault();
      if (!commitDraft()) return;
      selectBeat(slots[e.shiftKey ? index - 1 : index + 1]);
    } else if (e.code === 'Escape') {
      e.stopPropagation();
      setSelection(null);
    }
  };

  if (slots.length === 0) {
    return <p className={styles.empty}>Mark some syllables as beats in the Beats tab first.</p>;
  }

  const draftInvalid = draft.trim() !== '' && !isValidChord(draft);

  return (
    <div>
      <div className={styles.toolbar}>
        <span className={styles.selectionInfo}>
          {selectedBars
            ? selectedBars.from === selectedBars.to
              ? `Bar ${selectedBars.from + 1} selected`
              : `Bars ${selectedBars.from + 1}–${selectedBars.to + 1} selected`
            : 'Click a bar number to select bars (shift-click for more)'}
        </span>
        <button type="button" className="button" disabled={!selectedBars} onClick={copy}>
          Copy
        </button>
        <button
          type="button"
          className="button"
          disabled={!clipboard || pasteTarget === undefined}
          onClick={paste}
        >
          Paste{clipboard ? ` (${clipboard.bars.length} bar${clipboard.bars.length > 1 ? 's' : ''})` : ''}
        </button>
        <button type="button" className="button" disabled={!selectedBars} onClick={clear}>
          Clear chords
        </button>
      </div>

      <div className={styles.grid} style={{ '--beats': beatsPerBar } as CSSProperties}>
        {bars.map((barSlots, bar) => {
          const barSelected = selectedBars && bar >= selectedBars.from && bar <= selectedBars.to;
          const padding = beatsPerBar - barSlots.length;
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
                {barSlots.map((slot) => {
                  const editing = selectedSlot?.ref === slot.ref;
                  return (
                    <div
                      key={slot.ref}
                      role="button"
                      tabIndex={editing ? -1 : 0}
                      aria-label={`Beat ${slot.beatInBar + 1} of bar ${bar + 1}`}
                      className={`${styles.beat} ${editing ? styles.beatSelected : ''}`}
                      onClick={() => !editing && selectBeat(slot)}
                      onKeyDown={(e) => {
                        if (!editing && (e.code === 'Enter' || e.code === 'Space')) {
                          e.preventDefault();
                          selectBeat(slot);
                        }
                      }}
                    >
                      <div className={styles.chord}>
                        {editing ? (
                          <input
                            autoFocus
                            className={`${styles.chordInput} ${draftInvalid ? styles.invalid : ''}`}
                            value={draft}
                            placeholder="Chord"
                            aria-label="Chord"
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => onInputKeyDown(e, slot)}
                            onBlur={() => {
                              commitDraft();
                              setSelection((prev) =>
                                prev?.type === 'beat' && prev.ref === slot.ref ? null : prev,
                              );
                            }}
                          />
                        ) : (
                          chordOf(slot.ref)
                        )}
                      </div>
                      <div className={`${styles.lyrics} ${slot.onBeat ? '' : styles.rest}`}>
                        {slot.lyrics || '·'}
                      </div>
                    </div>
                  );
                })}
                {Array.from({ length: padding }, (_, i) => (
                  <div key={`pad-${i}`} className={styles.padding} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
