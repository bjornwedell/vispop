import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ChordPlayer } from '../audio/chordPlayer';
import { beatsPerBar } from '../model/grid';
import { gridStep, moveNote, moveNoteTo, resizeNote } from '../model/melodyTiming';
import {
  computeMelody,
  computeMelodyStaff,
  hasMelodyEdits,
  type MelodyNote,
  resetMelody,
  resetNote,
  setPitchStep,
  stepPitch,
} from '../model/music/melody';
import { computePlaybackTrack } from '../model/music/playback';
import { type NoteValue, splitDuration } from '../model/music/staffEvents';
import { DEFAULT_BPM } from '../model/tempo';
import { computeTimeline } from '../model/timeline';
import type { ChordNames, Song } from '../model/types';
import styles from './MelodyView.module.css';
import { layoutScore, SCALE, type ScoreRow } from './score/scoreLayout';
import { canvasMeasure, Row } from './score/ScoreSheet';
import { OFFSET, STAFF_GAP, STAFF_TOP, staffY } from './staffGeometry';

/** The sheet is laid out narrower than the screen and scaled up, for bigger notes. */
const ZOOM = 1.6;
const MARGIN = 14;
/** Pointer movement (sheet px) before a drag decides between moving in time and in pitch. */
const DRAG_THRESHOLD = 5;
const HIT_WIDTH = 14;
const HIT_HEIGHT = 12;
/** Delay before playback starts, so the first notes can be scheduled on time. */
const PLAY_LEAD_MS = 100;
const EPS = 1e-6;

const VALUE_NAMES: Record<number, string> = {
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: 'sixteenth',
  32: '32nd',
  64: '64th',
};
const valueName = (v: NoteValue) => `${v.dots ? 'dotted ' : ''}${VALUE_NAMES[v.base] ?? `1/${v.base}`}`;

/** Note name with octave, e.g. "F♯4"; Swedish names write B as H and B♭ as B. */
function pitchName({ letter, accidental, step }: MelodyNote['note'], names: ChordNames): string {
  const octave = Math.floor(step / 7);
  if (names === 'sv' && letter === 6 && accidental === -1) return `B${octave}`;
  const base = names === 'sv' && letter === 6 ? 'H' : 'CDEFGAB'[letter];
  const sign = accidental > 0 ? '♯' : '♭';
  return `${base}${sign.repeat(Math.abs(accidental))}${octave}`;
}

const decimal = (n: number) => `${Number(n.toFixed(3))}`;

interface Head {
  row: number;
  id: string;
  /** Centre of the note head on the sheet. */
  x: number;
  y: number;
}

interface Drag {
  id: string;
  row: number;
  pointerId: number;
  startX: number;
  startY: number;
  /** Pointer x minus the x of the note head at the start. */
  grabDx: number;
  startStep: number;
  axis?: 'time' | 'pitch';
  lastStart: number;
  lastStep: number;
}

/** The position (beats) at sheet x in a row. */
function positionAt(row: ScoreRow, x: number): number {
  let beat = row.beats[0];
  for (const b of row.beats) if (x >= b.x) beat = b;
  return beat.beat + Math.max(0, Math.min(1, (x - beat.x) / beat.width));
}

interface Props {
  song: Song;
  onChange: (update: (song: Song) => Song) => void;
}

/**
 * Melody editor: the melody on a staff with chords and lyrics. Select a note by clicking it
 * (or its syllable), then drag it or use the arrow keys to move it in time or pitch.
 */
export function MelodyView({ song, onChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [hear, setHear] = useState(true);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const player = useRef<ChordPlayer | null>(null);
  /** Set when the next pitch change of the selected note should be heard. */
  const audition = useRef(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [withChords, setWithChords] = useState(true);
  const playFrame = useRef(0);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(
    () => () => {
      cancelAnimationFrame(playFrame.current);
      player.current?.close();
    },
    [],
  );

  const melody = useMemo(() => computeMelody(song), [song]);
  const texts = useMemo(
    () => new Map(computeTimeline(song).syllables.map((s) => [s.id, s.displayText])),
    [song],
  );
  const measure = useMemo(() => canvasMeasure(), []);
  const pageWidth = width / ZOOM;
  const layout = useMemo(
    () =>
      pageWidth > 0
        ? layoutScore({
            song,
            staves: [{ label: '', clef: 'treble', staff: computeMelodyStaff(song) }],
            chords: true,
            measure,
            page: { width: pageWidth, margin: MARGIN, continuous: true },
          })
        : null,
    [song, pageWidth, measure],
  );
  const rows = layout?.pages.flatMap((page) => page.rows) ?? [];
  const lastRow = rows[rows.length - 1];
  const height = lastRow ? lastRow.top + lastRow.height + MARGIN : 0;
  const perBar = beatsPerBar(song);

  const heads: Head[] = rows.flatMap((row, index) =>
    row.notes[0].flatMap(({ x, event }) =>
      event.syllableId && event.notes[0]
        ? [
            {
              row: index,
              id: event.syllableId,
              x: x + OFFSET * SCALE,
              y: row.staffTops[0] + (staffY(event.notes[0].step) - STAFF_TOP) * SCALE,
            },
          ]
        : [],
    ),
  );

  const selectedIndex = melody.findIndex((n) => n.syllableId === selected);
  const current = selectedIndex >= 0 ? melody[selectedIndex] : undefined;

  const getPlayer = () => {
    player.current ??= new ChordPlayer();
    player.current.resume();
    return player.current;
  };

  const stopPlaying = () => {
    cancelAnimationFrame(playFrame.current);
    player.current?.stop();
    setPlayingId(null);
  };

  /** Plays the melody (and chords) at the song tempo, from the selected note or the start. */
  const play = () => {
    const first = Math.max(0, selectedIndex);
    const from = melody[first].start;
    const audio = getPlayer();
    audio.stop();
    cancelAnimationFrame(playFrame.current);
    const msPerBeat = 60000 / (song.tempo ?? DEFAULT_BPM);
    const startTime = performance.now() + PLAY_LEAD_MS;
    const timeOf = (beat: number) => startTime + (beat - from) * msPerBeat;
    const notes = melody.slice(first);
    let end = from;
    for (const { start, length, note } of notes) {
      audio.play([note.midi], timeOf(start), length * msPerBeat * 0.95, 'melody');
      end = Math.max(end, start + length);
    }
    if (withChords) {
      for (const { beat, midi } of computePlaybackTrack(song)) {
        if (beat + 1 <= from + EPS || beat >= end) continue;
        const at = Math.max(beat, from);
        audio.play(midi, timeOf(at), (beat + 1 - at) * msPerBeat * 0.9);
      }
    }
    setPlayingId(notes[0].syllableId);
    let shown = 0;
    const tick = () => {
      const now = performance.now();
      if (now > timeOf(end)) {
        setPlayingId(null);
        return;
      }
      const beat = from + (now - startTime) / msPerBeat;
      let index = shown;
      while (index + 1 < notes.length && notes[index + 1].start <= beat + EPS) index++;
      if (index !== shown) {
        shown = index;
        setPlayingId(notes[index].syllableId);
      }
      playFrame.current = requestAnimationFrame(tick);
    };
    playFrame.current = requestAnimationFrame(tick);
  };
  const playing = playingId !== null;

  const hearNote = (midi: number) => {
    if (playing) stopPlaying();
    if (!hear) return;
    const audio = getPlayer();
    audio.stop();
    audio.play([midi], performance.now(), 450, 'melody');
  };

  // Play the selected note when its pitch was changed by the user.
  const currentMidi = current?.note.midi;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a pitch change plays the note.
  useEffect(() => {
    if (audition.current && currentMidi !== undefined) hearNote(currentMidi);
    audition.current = false;
  }, [currentMidi]);

  const select = (id: string | null) => {
    setSelected(id);
    const note = melody.find((n) => n.syllableId === id);
    if (note) hearNote(note.note.midi);
  };

  const highlighted = playingId ?? selected;
  useEffect(() => {
    if (!highlighted) return;
    svgRef.current
      ?.querySelector(`[data-note="${CSS.escape(highlighted)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [highlighted]);

  const changePitch = (direction: number, chromatic: boolean) => {
    if (!selected) return;
    audition.current = true;
    onChange((s) => stepPitch(s, selected, direction, chromatic));
  };
  const move = (direction: number) => selected && onChange((s) => moveNote(s, selected, direction));
  const resize = (direction: number) =>
    selected && onChange((s) => resizeNote(s, selected, direction));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === ' ') {
      if (playing) stopPlaying();
      else play();
    } else if (e.key === 'Tab' && melody.length > 0 && (selected || !e.shiftKey)) {
      const next = selectedIndex + (e.shiftKey ? -1 : 1);
      if (next < 0 || next >= melody.length) return;
      select(melody[next].syllableId);
    } else if (!selected) {
      return;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const direction = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) resize(direction);
      else move(direction);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      changePitch(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      onChange((s) => resetNote(s, selected));
    } else if (e.key === 'Escape') {
      setSelected(null);
    } else {
      return;
    }
    e.preventDefault();
  };

  const toSheet = (e: PointerEvent) => {
    const matrix = svgRef.current?.getScreenCTM()?.inverse();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
  };

  const startDrag = (head: Head, e: PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    containerRef.current?.focus();
    const note = melody.find((n) => n.syllableId === head.id);
    if (!note) return;
    if (head.id !== selected) select(head.id);
    const point = toSheet(e);
    svgRef.current?.setPointerCapture(e.pointerId);
    drag.current = {
      id: head.id,
      row: head.row,
      pointerId: e.pointerId,
      startX: point.x,
      startY: point.y,
      grabDx: point.x - head.x,
      startStep: note.note.step,
      lastStart: note.start,
      lastStep: note.note.step,
    };
    setDragging(true);
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const point = toSheet(e);
    const dx = point.x - d.startX;
    const dy = point.y - d.startY;
    if (!d.axis) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'time' : 'pitch';
    }
    if (d.axis === 'time') {
      const row = rows[Math.min(d.row, rows.length - 1)];
      const step = gridStep(song);
      const position = positionAt(row, point.x - d.grabDx - OFFSET * SCALE);
      const target = Math.round(position / step) * step;
      if (target === d.lastStart) return;
      d.lastStart = target;
      onChange((s) => moveNoteTo(s, d.id, target));
    } else {
      const step = d.startStep + Math.round(-dy / ((STAFF_GAP / 2) * SCALE));
      if (step === d.lastStep) return;
      d.lastStep = step;
      audition.current = true;
      onChange((s) => setPitchStep(s, d.id, step));
    }
  };

  const endDrag = (e: PointerEvent) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  if (melody.length === 0) {
    return <p className={styles.empty}>Add lyrics first: every syllable gets a melody note.</p>;
  }

  const describe = (note: MelodyNote) => {
    const bar = note.start < 0 ? 'pickup' : `bar ${Math.floor(note.start / perBar) + 1}`;
    const beat = note.start < 0 ? note.start + 2 : (note.start % perBar) + 1;
    const length = splitDuration(note.length / song.timeSignature.beatUnit)
      .map(valueName)
      .join(' + ');
    return (
      <>
        <b>{texts.get(note.syllableId)}</b> · <b>{pitchName(note.note, song.chordNames ?? 'sv')}</b> ·{' '}
        {bar}, beat {decimal(beat)} · {length || 'very short'}
      </>
    );
  };

  return (
    <div>
      <div className={styles.toolbar}>
        <span className={styles.info}>{current ? describe(current) : 'Click a note to select it.'}</span>
        <div className={styles.group}>
          <button
            type="button"
            className="button"
            title={`Play from the ${current ? 'selected' : 'first'} note at ${song.tempo ?? DEFAULT_BPM} BPM (Space)`}
            onClick={play}
          >
            ▶ Play
          </button>
          <button type="button" className="button" disabled={!playing} title="Stop (Space)" onClick={stopPlaying}>
            ■ Stop
          </button>
          <button
            type="button"
            className={`${styles.toggle} ${withChords ? styles.toggleOn : ''}`}
            aria-pressed={withChords}
            title="Play the chords along with the melody"
            onClick={() => setWithChords(!withChords)}
          >
            Chords
          </button>
        </div>
        <div className={styles.group}>
          <span>Time</span>
          <button type="button" className="button" disabled={!current} title="Earlier (←)" onClick={() => move(-1)}>
            ◀
          </button>
          <button type="button" className="button" disabled={!current} title="Later (→)" onClick={() => move(1)}>
            ▶
          </button>
          <button
            type="button"
            className="button"
            disabled={!current}
            title="Shorter (Shift+←)"
            onClick={() => resize(-1)}
          >
            Shorter
          </button>
          <button
            type="button"
            className="button"
            disabled={!current}
            title="Longer (Shift+→)"
            onClick={() => resize(1)}
          >
            Longer
          </button>
        </div>
        <div className={styles.group}>
          <span>Pitch</span>
          <button
            type="button"
            className="button"
            disabled={!current}
            title="Up a step in the key (↑)"
            onClick={() => changePitch(1, false)}
          >
            ▲
          </button>
          <button
            type="button"
            className="button"
            disabled={!current}
            title="Down a step in the key (↓)"
            onClick={() => changePitch(-1, false)}
          >
            ▼
          </button>
          <button
            type="button"
            className="button"
            disabled={!current}
            title="Up a semitone (Shift+↑)"
            onClick={() => changePitch(1, true)}
          >
            ♯
          </button>
          <button
            type="button"
            className="button"
            disabled={!current}
            title="Down a semitone (Shift+↓)"
            onClick={() => changePitch(-1, true)}
          >
            ♭
          </button>
        </div>
        <div className={styles.right}>
          <button
            type="button"
            className={`${styles.toggle} ${hear ? styles.toggleOn : ''}`}
            aria-pressed={hear}
            title="Play a note when it is selected or its pitch changes"
            onClick={() => setHear(!hear)}
          >
            Hear notes
          </button>
          <button
            type="button"
            className="button"
            disabled={!current || !song.melody?.[current.syllableId]}
            title="Back to the default timing and pitch (Delete)"
            onClick={() => selected && onChange((s) => resetNote(s, selected))}
          >
            Reset note
          </button>
          <button
            type="button"
            className="button"
            disabled={!hasMelodyEdits(song)}
            onClick={() => {
              if (window.confirm('Reset every note to its default timing and pitch?')) {
                onChange(resetMelody);
              }
            }}
          >
            Reset melody
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={styles.sheetWrap}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the sheet takes keyboard edits of the selected note.
        tabIndex={0}
        role="application"
        aria-label="Melody editor"
        onKeyDown={onKeyDown}
      >
        {layout && (
          <svg
            ref={svgRef}
            className={`${styles.sheet} ${dragging ? styles.dragging : ''}`}
            viewBox={`0 0 ${pageWidth} ${height}`}
            onPointerDown={() => setSelected(null)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <title>Melody</title>
            {rows.map((row) => (
              <g key={row.firstBar} className={styles.lyrics}>
                {row.beats
                  .filter((b) => b.beat >= 0 && b.beat % perBar === 0)
                  .map((b) => (
                    <text key={b.beat} className={styles.barNumber} x={b.x - 6} y={row.top - 2}>
                      {b.beat / perBar + 1}
                    </text>
                  ))}
                <Row
                  row={row}
                  song={song}
                  labelX={layout.labelX}
                  staves={[{ label: '', clef: 'treble' }]}
                  highlight={highlighted ?? undefined}
                  highlightClass={styles.selected}
                  onSyllablePointerDown={(id, e) => {
                    e.stopPropagation();
                    containerRef.current?.focus();
                    select(id);
                  }}
                />
              </g>
            ))}
            {heads.map((head, i) => (
              <rect
                key={`${head.id}-${i}`}
                data-note={head.id}
                className={styles.hit}
                x={head.x - HIT_WIDTH / 2}
                y={head.y - HIT_HEIGHT / 2}
                width={HIT_WIDTH}
                height={HIT_HEIGHT}
                rx={3}
                onPointerDown={(e) => startDrag(head, e)}
              />
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}
