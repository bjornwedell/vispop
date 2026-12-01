import type { ReactNode } from 'react';
import { signatureSteps } from '../model/music/key';
import type { StaffNote } from '../model/music/noteTrack';
import type { NoteValue, StaffEvent } from '../model/music/staffEvents';
import styles from './PlayView.module.css';
import {
  ACCIDENTAL_DY,
  ACCIDENTAL_SIZE,
  B4,
  CLEF_FONT_SIZE,
  CLEF_GLYPH,
  CLEF_Y,
  type Clef,
  chordGeometry,
  chordShape,
  clefNotes,
  DOT_R,
  dotY,
  E4,
  LEDGER_EXTRA,
  OFFSET,
  REST_HALF,
  RX,
  RY,
  SIGNATURE_SHIFT,
  SIGNATURE_SPACING,
  SIGNATURE_X,
  SIGNS,
  STAFF_GAP,
  STAFF_SPACING,
  STAFF_TOP,
  signatureWidth,
  staffY as y,
} from './staffGeometry';

export { type Clef, STAFF_BOTTOM, STAFF_GAP, STAFF_SPACING } from './staffGeometry';

const KEY_NAME_DY = 2 * STAFF_GAP + 4;

/** Key signature symbols starting at x (naturals cancel `cancel` when changing to C/Am). */
export function Signature({
  x,
  fifths,
  cancel = 0,
  clef,
}: {
  x: number;
  fifths: number;
  cancel?: number;
  clef: Clef;
}) {
  const naturals = fifths === 0 ? signatureSteps(cancel) : [];
  const steps = fifths === 0 ? naturals : signatureSteps(fifths);
  const glyph = fifths === 0 ? '♮' : fifths > 0 ? '♯' : '♭';
  return (
    <>
      {steps.map((step, i) => (
        <text
          key={`${step}-${i}`}
          className={styles.signature}
          x={x + i * SIGNATURE_SPACING}
          y={y(step + SIGNATURE_SHIFT[clef]) + ACCIDENTAL_DY}
          fontSize={ACCIDENTAL_SIZE}
        >
          {glyph}
        </text>
      ))}
    </>
  );
}

export function ClefSymbol({ x, clef }: { x: number; clef: Clef }) {
  return (
    <text className={styles.clef} x={x} y={CLEF_Y[clef]} fontSize={CLEF_FONT_SIZE[clef]}>
      {CLEF_GLYPH[clef]}
    </text>
  );
}

/** Moves the content of staff number `index` down to its place in the stack. */
const Stacked = ({ index, children }: { index: number; children: ReactNode }) => (
  <g transform={`translate(0 ${index * STAFF_SPACING})`}>{children}</g>
);

/** The five lines of each staff; they stay in place while the notes scroll. */
export function StaffLines({ count }: { count: number }) {
  return (
    <svg className={styles.staff} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <Stacked key={index} index={index}>
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1="0" x2="100%" y1={y(E4 + 2 * i)} y2={y(E4 + 2 * i)} />
          ))}
        </Stacked>
      ))}
    </svg>
  );
}

export interface StaffHeading {
  /** "Concert", "Written B♭" or "Bass". */
  legend: string;
  clef: Clef;
  keyName: string;
  fifths: number;
}

/**
 * Legend, clef, current key signature and key name at the left edge of each staff, drawn
 * over the scrolling notes.
 */
export function StaffHeader({ staves }: { staves: StaffHeading[] }) {
  const width =
    SIGNATURE_X + Math.max(0, ...staves.map((s) => signatureWidth(s.fifths))) + STAFF_GAP;
  return (
    <svg className={styles.staffHeader} width={width} aria-hidden="true">
      <defs>
        <linearGradient id="staff-header-fade" x1="0" x2="1">
          <stop offset="80%" stopColor="#090d16" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#090d16" stopOpacity="0" />
        </linearGradient>
      </defs>
      {staves.map((staff, index) => (
        <Stacked key={staff.legend} index={index}>
          <rect
            x="0"
            y={STAFF_TOP - 4 * STAFF_GAP}
            width={width}
            height={STAFF_SPACING}
            fill="url(#staff-header-fade)"
          />
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={i}
              className={styles.headerLine}
              x1="0"
              x2={width}
              y1={y(E4 + 2 * i)}
              y2={y(E4 + 2 * i)}
            />
          ))}
          <ClefSymbol x={6} clef={staff.clef} />
          <Signature x={SIGNATURE_X} fifths={staff.fifths} clef={staff.clef} />
          <text className={styles.keyName} x="6" y={STAFF_TOP - KEY_NAME_DY}>
            <tspan className={styles.legend}>{staff.legend}</tspan>
            <tspan dx="8">{staff.keyName}</tspan>
          </text>
        </Stacked>
      ))}
    </svg>
  );
}

interface ChordProps {
  x: number;
  /** Notes at their drawing positions (see clefNotes). */
  notes: StaffNote[];
  value: NoteValue;
}

export function StaffChord({ x, notes, value }: ChordProps) {
  const shape = chordShape(notes, value);
  const { heads, accidentals, stemUp, hollow, flags } = shape;
  const { cx, stemX, stemFrom, stemTo, accidentalX, dotX } = chordGeometry(shape, x);

  return (
    <g>
      {heads.map(({ note, dx }) => {
        const ledgers: number[] = [];
        for (let s = E4 - 2; s >= note.step; s -= 2) ledgers.push(s);
        for (let s = E4 + 10; s <= note.step; s += 2) ledgers.push(s);
        return ledgers.map((s) => (
          <line
            key={`${note.step}-${s}`}
            className={styles.ledger}
            x1={cx + dx - RX - LEDGER_EXTRA}
            x2={cx + dx + RX + LEDGER_EXTRA}
            y1={y(s)}
            y2={y(s)}
          />
        ));
      })}
      {heads.map(({ note, dx }) => (
        <ellipse
          key={note.step}
          className={hollow ? styles.hollowHead : styles.head}
          cx={cx + dx}
          cy={y(note.step)}
          rx={RX}
          ry={RY}
          transform={`rotate(-20 ${cx + dx} ${y(note.step)})`}
        />
      ))}
      {shape.dots > 0 &&
        heads.map(({ note }) => (
          <circle key={`dot-${note.step}`} className={styles.head} cx={dotX} cy={dotY(note.step)} r={DOT_R} />
        ))}
      {shape.stem && <line className={styles.stem} x1={stemX} x2={stemX} y1={stemFrom} y2={stemTo} />}
      {Array.from({ length: flags }, (_, i) => {
        const g = STAFF_GAP / 10;
        const start = stemTo + (stemUp ? i * 7 * g : -i * 7 * g);
        const dir = stemUp ? 1 : -1;
        return (
          <path
            key={i}
            className={styles.flag}
            d={`M ${stemX} ${start} q ${9 * g} ${6 * g * dir} ${7 * g} ${18 * g * dir}`}
          />
        );
      })}
      {accidentals.map(({ note, column }) => (
        <text
          key={note.step}
          className={styles.accidental}
          x={accidentalX(column)}
          y={y(note.step) + ACCIDENTAL_DY}
          fontSize={ACCIDENTAL_SIZE}
        >
          {SIGNS[note.sign ?? 0]}
        </text>
      ))}
    </g>
  );
}

/** A rest of `value` drawn at beat position x (a whole-bar rest is centred on x). */
export function StaffRest({ x, value, centred = false }: { x: number; value: NoteValue; centred?: boolean }) {
  const g = STAFF_GAP;
  const c = centred ? x : x + OFFSET;
  const m = y(B4);
  if (value.base <= 2) {
    // Whole rests hang from the fourth line, half rests sit on the middle line.
    const top = value.base === 1 ? y(B4 + 2) : m - 0.5 * g;
    return <rect className={styles.head} x={c - REST_HALF} y={top} width={2 * REST_HALF} height={0.5 * g} />;
  }
  const dot = value.dots > 0 && <circle className={styles.head} cx={c + REST_HALF + 0.5 * g} cy={y(B4 + 1)} r={DOT_R} />;
  if (value.base === 4) {
    return (
      <g>
        <path
          className={styles.rest}
          d={`M ${c - 0.2 * g} ${m - 1.5 * g} L ${c + 0.35 * g} ${m - 0.8 * g} L ${c - 0.25 * g} ${m - 0.1 * g} L ${c + 0.35 * g} ${m + 0.6 * g} Q ${c - 0.55 * g} ${m + 0.35 * g} ${c - 0.05 * g} ${m + 1.3 * g}`}
        />
        {dot}
      </g>
    );
  }
  const flags = Math.round(Math.log2(value.base)) - 2;
  const top = m - 0.6 * g - Math.max(0, flags - 2) * 0.5 * g;
  const stemX = (yy: number) => c + 0.45 * g - 0.3 * (yy - top);
  const bottom = top + (flags + 1) * g;
  return (
    <g>
      <line className={styles.stem} x1={stemX(top)} y1={top} x2={stemX(bottom)} y2={bottom} />
      {Array.from({ length: flags }, (_, i) => {
        const fy = top + i * g;
        const fx = stemX(fy) - 0.8 * g;
        return (
          <g key={i}>
            <circle className={styles.head} cx={fx} cy={fy + 0.15 * g} r={0.22 * g} />
            <path className={styles.flag} d={`M ${fx} ${fy + 0.3 * g} Q ${fx + 0.45 * g} ${fy + 0.45 * g} ${stemX(fy)} ${fy}`} />
          </g>
        );
      })}
      {dot}
    </g>
  );
}

/** A tie from the note at x1 to the note at x2 (beat positions), on the side away from the stem. */
export function StaffTie({ x1, x2, step }: { x1: number; x2: number; step: number }) {
  const below = step < B4;
  const dir = below ? 1 : -1;
  const yy = y(step) + dir * 0.7 * STAFF_GAP;
  const a = x1 + OFFSET + 0.5 * RX;
  const b = x2 + OFFSET - 0.5 * RX;
  const mid = (a + b) / 2;
  const depth = Math.min(0.8 * STAFF_GAP, 0.15 * (b - a) + 0.3 * STAFF_GAP) * dir;
  return (
    <path
      className={styles.head}
      d={`M ${a} ${yy} Q ${mid} ${yy + depth * 1.6} ${b} ${yy} Q ${mid} ${yy + depth * 1.2} ${a} ${yy} Z`}
    />
  );
}

export interface PlacedEvent {
  x: number;
  /** Notes at their drawing positions (see clefNotes). */
  event: StaffEvent;
}

/**
 * Notes and rests of a staff with the ties between them. A tie to a note that isn't shown
 * (on the next score row) ends just after the note. Events of the note `highlight` (a
 * syllable id) get `highlightClass`.
 */
export function StaffEvents({
  placed,
  highlight,
  highlightClass,
}: {
  placed: PlacedEvent[];
  highlight?: string;
  highlightClass?: string;
}) {
  return (
    <>
      {placed.map(({ x, event }, i) => {
        const next = placed[i + 1];
        const className =
          highlight !== undefined && event.syllableId === highlight ? highlightClass : undefined;
        return (
          <g key={`${event.position}-${i}`} className={className}>
            {event.notes.length === 0 ? (
              <StaffRest x={x} value={event.value} centred={event.wholeBar} />
            ) : (
              <StaffChord x={x} notes={event.notes} value={event.value} />
            )}
            {event.tie && event.notes[0] && (
              <StaffTie
                x1={x}
                x2={next?.event.syllableId === event.syllableId ? next.x : x + 3 * STAFF_GAP}
                step={event.notes[0].step}
              />
            )}
          </g>
        );
      })}
    </>
  );
}

export interface StaffKeyChange {
  beat: number;
  fifths: number;
  previousFifths: number;
  name: string;
}

export interface StaffContent {
  clef: Clef;
  /** Concert or written notes, at treble clef positions. */
  events: StaffEvent[];
  keyChanges: StaffKeyChange[];
}

interface NotesProps {
  staves: StaffContent[];
  pxPerBeat: number;
}

/** All notes, rests and key changes of each staff, positioned on the scrolling track. */
export function StaffNotes({ staves, pxPerBeat }: NotesProps) {
  const lastBeat = Math.max(
    0,
    ...staves.map(({ events, keyChanges }) =>
      Math.max(events[events.length - 1]?.position ?? 0, keyChanges[keyChanges.length - 1]?.beat ?? 0),
    ),
  );
  return (
    <svg className={styles.staffNotes} width={(lastBeat + 2) * pxPerBeat} aria-hidden="true">
      {staves.map((staff, index) => (
        <Stacked key={index} index={index}>
          <StaffContentNotes {...staff} pxPerBeat={pxPerBeat} />
        </Stacked>
      ))}
    </svg>
  );
}

function StaffContentNotes({
  clef,
  events,
  keyChanges,
  pxPerBeat,
}: StaffContent & { pxPerBeat: number }) {
  return (
    <>
      {keyChanges.map((change) => {
        // The new signature sits just left of the beat, before any accidentals of its chord.
        // Relative keys (D -> Hm) share the signature, so only the name is shown.
        const sameSignature = change.fifths === change.previousFifths;
        const width = sameSignature ? 0 : signatureWidth(change.fifths, change.previousFifths);
        const x = change.beat * pxPerBeat - STAFF_GAP - width;
        return (
          <g key={`key-${change.beat}`}>
            {!sameSignature && (
              <Signature
                x={x}
                fifths={change.fifths}
                cancel={change.previousFifths}
                clef={clef}
              />
            )}
            <text className={styles.keyName} x={x} y={STAFF_TOP - KEY_NAME_DY}>
              {change.name}
            </text>
          </g>
        );
      })}
      <StaffEvents
        placed={events.map((event) => ({
          x: event.position * pxPerBeat,
          event: { ...event, notes: clefNotes(event.notes, clef) },
        }))}
      />
    </>
  );
}
