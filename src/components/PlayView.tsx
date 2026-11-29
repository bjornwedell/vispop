import { type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addTap, bpmFromTaps, clampBpm, DEFAULT_BPM } from '../model/tempo';
import { computeKeyChanges, keyName } from '../model/music/key';
import type { Interval } from '../model/music/notes';
import { computeStaff, type StaffPart } from '../model/music/noteTrack';
import { TRANSPOSITIONS } from '../model/music/transposition';
import { computeTimeline } from '../model/timeline';
import type { Song } from '../model/types';
import {
  type Clef,
  STAFF_SPACING,
  type StaffContent,
  StaffHeader,
  type StaffHeading,
  StaffLines,
  StaffNotes,
} from './NotesStaff';
import styles from './PlayView.module.css';

const ZOOM_KEY = 'vispop.playZoom';
const STAVES_KEY = 'vispop.staves';
/** Stage height with one staff; each extra staff adds STAFF_SPACING. */
const STAGE_HEIGHT_ONE_STAFF = 380;

function loadStaves(): string[] {
  try {
    const raw = localStorage.getItem(STAVES_KEY);
    if (raw) return JSON.parse(raw) as string[];
  } catch {
    // Fall through to the default.
  }
  // Earlier versions had a single on/off setting for the concert staff.
  return localStorage.getItem('vispop.showNotes') === 'false' ? [] : ['C'];
}
interface StaveOption {
  id: string;
  name: string;
  description: string;
  legend: string;
  interval: Interval;
  part: StaffPart;
  clef: Clef;
}

const STAVE_OPTIONS: StaveOption[] = [
  ...TRANSPOSITIONS.map((t) => ({
    ...t,
    legend: t.id === 'C' ? 'Concert' : `Written ${t.name}`,
    part: 'chords' as const,
    clef: 'treble' as const,
  })),
  {
    id: 'bass',
    name: 'Bass',
    description: 'Bass clef with only the bass note: the root, or the bass of a slash chord',
    legend: 'Bass',
    interval: [0, 0],
    part: 'bass',
    clef: 'bass',
  },
];

/** Beats shown after the last beat before playback stops by itself. */
const END_MARGIN_BEATS = 4;

interface Props {
  song: Song;
  onTempoChange: (bpm: number) => void;
}

interface Clock {
  playing: boolean;
  /** Beat position at anchorTime. */
  anchorBeat: number;
  /** performance.now() timestamp in ms. */
  anchorTime: number;
  bpm: number;
}

function beatAt(clock: Clock, time: number): number {
  if (!clock.playing) return clock.anchorBeat;
  return clock.anchorBeat + ((time - clock.anchorTime) * clock.bpm) / 60000;
}

const isTextInput = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export function PlayView({ song, onTempoChange }: Props) {
  const { stanzas, chords, bars: minBars, timeSignature, chordNames, keys } = song;
  // Tempo or title changes must not rebuild the timeline.
  const timeline = useMemo(() => computeTimeline(song), [stanzas, chords, minBars, timeSignature]);
  const keyChanges = useMemo(() => computeKeyChanges(song), [keys]);
  const [keyIndex, setKeyIndex] = useState(0);
  const [staveIds, setStaveIds] = useState(loadStaves);
  const staves = useMemo(
    () =>
      STAVE_OPTIONS.filter((option) => staveIds.includes(option.id)).map((option) => ({
        option,
        staff: computeStaff(song, option.interval, option.part),
      })),
    [stanzas, chords, minBars, timeSignature, chordNames, keys, staveIds],
  );
  const staffContents: StaffContent[] = staves.map(({ option, staff }) => ({
    clef: option.clef,
    track: staff.track,
    keyChanges: staff.keyChanges.slice(1).map((change, i) => ({
      beat: change.beat,
      fifths: change.key.fifths,
      previousFifths: staff.keyChanges[i].key.fifths,
      name: keyName(change.key.id, chordNames),
    })),
  }));
  // All staves change key on the same beats, so the concert key index applies to each.
  const staffHeadings: StaffHeading[] = staves.map(({ option, staff }) => {
    const { key: current } = staff.keyChanges[keyIndex] ?? staff.keyChanges[0];
    return {
      legend: option.legend,
      clef: option.clef,
      keyName: keyName(current.id, chordNames),
      fifths: current.fifths,
    };
  });
  const beatsPerBar = Math.max(1, timeSignature.beatsPerBar);
  const startBeat = Math.min(0, Math.floor(timeline.syllables[0]?.beat ?? 0));

  const [bpm, setBpm] = useState(song.tempo ?? DEFAULT_BPM);
  const [playing, setPlaying] = useState(false);
  const [pxPerBeat, setPxPerBeat] = useState(() => Number(localStorage.getItem(ZOOM_KEY)) || 160);
  const [tapCount, setTapCount] = useState(0);
  const notesVisible = staves.length > 0 && staves[0].staff.track.length > 0;

  const clock = useRef<Clock>({ playing: false, anchorBeat: startBeat, anchorTime: 0, bpm });
  const taps = useRef<number[]>([]);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<HTMLDivElement>(null);
  const syllableRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pxPerBeatRef = useRef(pxPerBeat);
  pxPerBeatRef.current = pxPerBeat;

  /** Moves the clock to `beat` at `time` (keeps running if playing). */
  const anchor = (beat: number, time: number) => {
    clock.current.anchorBeat = beat;
    clock.current.anchorTime = time;
  };

  const changeBpm = useCallback(
    (next: number) => {
      const value = clampBpm(next);
      const now = performance.now();
      anchor(beatAt(clock.current, now), now);
      clock.current.bpm = value;
      setBpm(value);
      onTempoChange(value);
    },
    [onTempoChange],
  );

  const stop = useCallback(() => {
    const now = performance.now();
    anchor(beatAt(clock.current, now), now);
    clock.current.playing = false;
    setPlaying(false);
  }, []);

  const restart = () => {
    clock.current.playing = false;
    anchor(startBeat, performance.now());
    setPlaying(false);
  };

  const jumpTo = (beat: number, event: PointerEvent) => {
    // Use the event time, not "now", so the sync is as close to the actual click as possible.
    anchor(beat, event.timeStamp);
    clock.current.playing = true;
    setPlaying(true);
  };

  // Tap tempo with the space bar; every tap also snaps the song to the nearest beat.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target)) return;
      if (e.code === 'Escape') {
        stop();
        return;
      }
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      const time = e.timeStamp;
      taps.current = addTap(taps.current, time);
      setTapCount(taps.current.length);
      const tapped = bpmFromTaps(taps.current);
      const c = clock.current;
      if (c.playing) {
        anchor(Math.round(beatAt(c, time)), time);
      }
      if (tapped !== undefined) {
        c.bpm = tapped;
        setBpm(tapped);
        onTempoChange(tapped);
      }
    };
    // Stop space from also "clicking" a focused button.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTextInput(e.target)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [onTempoChange, stop]);

  // Animation loop: scroll the track, pulse the pointer on beats, highlight the current syllable.
  useEffect(() => {
    let frame = 0;
    let active = -1;
    let shownKey = -1;
    const endBeat = timeline.totalBeats + END_MARGIN_BEATS;
    const tick = () => {
      const now = performance.now();
      const c = clock.current;
      let beat = beatAt(c, now);
      if (c.playing && beat > endBeat) {
        anchor(endBeat, now);
        c.playing = false;
        setPlaying(false);
        beat = endBeat;
      }
      if (trackRef.current) {
        trackRef.current.style.transform = `translateX(${-beat * pxPerBeatRef.current}px)`;
      }
      if (pointerRef.current) {
        const phase = beat - Math.floor(beat);
        const pulse = c.playing ? Math.max(0, 1 - phase / 0.3) : 0;
        pointerRef.current.style.setProperty('--pulse', pulse.toFixed(3));
        const downbeat = c.playing && Math.floor(beat) % beatsPerBar === 0 && Math.floor(beat) >= 0;
        pointerRef.current.classList.toggle(styles.downbeat, downbeat);
      }
      let keyAtPointer = 0;
      keyChanges.forEach((change, i) => {
        if (change.beat <= beat + 0.001) keyAtPointer = i;
      });
      if (keyAtPointer !== shownKey) {
        shownKey = keyAtPointer;
        setKeyIndex(keyAtPointer);
      }
      let current = -1;
      for (let i = 0; i < timeline.syllables.length; i++) {
        if (timeline.syllables[i].beat <= beat + 0.001) current = i;
        else break;
      }
      if (current !== active) {
        syllableRefs.current[active]?.classList.remove(styles.current);
        syllableRefs.current[current]?.classList.add(styles.current);
        active = current;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [timeline, beatsPerBar, keyChanges]);

  const changeZoom = (value: number) => {
    setPxPerBeat(value);
    localStorage.setItem(ZOOM_KEY, String(value));
  };

  const toggleStave = (id: string) => {
    const next = staveIds.includes(id) ? staveIds.filter((s) => s !== id) : [...staveIds, id];
    setStaveIds(next);
    localStorage.setItem(STAVES_KEY, JSON.stringify(next));
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrapperRef.current?.requestFullscreen();
  };

  if (timeline.totalBeats === 0) {
    return <p className={styles.empty}>Mark some syllables as beats in the Beats tab first.</p>;
  }

  const bars = Math.ceil(timeline.totalBeats / beatsPerBar);

  return (
    <div ref={wrapperRef} className={styles.wrapper}>
      <div className={styles.controls}>
        <div className={styles.tempo}>
          <button type="button" className="button" onClick={() => changeBpm(bpm - 5)}>
            −5
          </button>
          <button type="button" className="button" onClick={() => changeBpm(bpm - 1)}>
            −1
          </button>
          <span className={styles.bpm}>
            {bpm} <small>BPM</small>
          </span>
          <button type="button" className="button" onClick={() => changeBpm(bpm + 1)}>
            +1
          </button>
          <button type="button" className="button" onClick={() => changeBpm(bpm + 5)}>
            +5
          </button>
        </div>
        <span className={styles.hint}>
          {tapCount > 0 ? `Tap ${tapCount}` : 'Tap space to set tempo'}
        </span>
        <label className={styles.zoom}>
          Zoom
          <input
            type="range"
            min={60}
            max={400}
            step={10}
            value={pxPerBeat}
            onChange={(e) => changeZoom(Number(e.target.value))}
          />
        </label>
        <div className={styles.staves} role="group" aria-label="Note staves">
          <span title="Show the chords as notes, in concert pitch, written for transposing instruments or as a bass line">
            Staves
          </span>
          {STAVE_OPTIONS.map((t) => {
            const on = staveIds.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className={`${styles.staveToggle} ${on ? styles.staveOn : ''}`}
                aria-pressed={on}
                title={t.description}
                onClick={() => toggleStave(t.id)}
              >
                {t.name}
              </button>
            );
          })}
        </div>
        <div className={styles.buttons}>
          <button type="button" className="button" onClick={stop} disabled={!playing}>
            Stop
          </button>
          <button type="button" className="button" onClick={restart}>
            Restart
          </button>
          <button type="button" className="button" onClick={toggleFullscreen}>
            Fullscreen
          </button>
        </div>
      </div>

      <div className={styles.status}>
        {playing ? 'Playing – click a syllable to re-sync' : 'Click a syllable to start playing from it'}
      </div>
      <div
        className={`${styles.stage} ${notesVisible ? styles.withNotes : ''}`}
        style={
          notesVisible
            ? { height: STAGE_HEIGHT_ONE_STAFF + (staves.length - 1) * STAFF_SPACING }
            : undefined
        }
      >
        {notesVisible && <StaffLines count={staves.length} />}
        <div ref={pointerRef} className={styles.pointer} />
        {notesVisible && <StaffHeader staves={staffHeadings} />}
        <div ref={trackRef} className={styles.track}>
          {notesVisible && (
            <StaffNotes
              staves={staffContents}
              pxPerBeat={pxPerBeat}
              beatUnit={timeSignature.beatUnit}
            />
          )}
          {Array.from({ length: timeline.totalBeats - startBeat }, (_, i) => {
            const beat = startBeat + i;
            const isBarStart = beat >= 0 && beat % beatsPerBar === 0;
            return (
              <span
                key={beat}
                className={isBarStart ? styles.barLine : styles.beatTick}
                style={{ left: beat * pxPerBeat }}
              >
                {isBarStart && <span className={styles.barNumber}>{beat / beatsPerBar + 1}</span>}
              </span>
            );
          })}
          <span className={styles.barLine} style={{ left: bars * beatsPerBar * pxPerBeat }} />
          {timeline.chords.map((c) => (
            <span key={`chord-${c.beat}`} className={styles.chord} style={{ left: c.beat * pxPerBeat }}>
              {c.chord}
            </span>
          ))}
          {timeline.syllables.map((s, i) => (
            <button
              key={s.id}
              ref={(el) => {
                syllableRefs.current[i] = el;
              }}
              type="button"
              className={`${styles.syllable} ${s.onBeat ? styles.onBeat : ''} ${
                s.lineStart ? styles.lineStart : ''
              }`}
              style={{ left: s.beat * pxPerBeat }}
              onPointerDown={(e) => jumpTo(s.beat, e)}
            >
              {s.displayText}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
