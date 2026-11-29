import type { ReactNode } from 'react';
import { signatureSteps } from '../model/music/key';
import type { BeatNotes, StaffNote } from '../model/music/noteTrack';
import styles from './PlayView.module.css';
import {
  ACCIDENTAL_DY,
  ACCIDENTAL_SIZE,
  CLEF_FONT_SIZE,
  CLEF_GLYPH,
  CLEF_Y,
  type Clef,
  chordGeometry,
  chordShape,
  clefNotes,
  E4,
  LEDGER_EXTRA,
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
  beatUnit: number;
}

export function StaffChord({ x, notes, beatUnit }: ChordProps) {
  const shape = chordShape(notes, beatUnit);
  const { heads, accidentals, stemUp, hollow, flags } = shape;
  const { cx, stemX, stemFrom, stemTo, accidentalX } = chordGeometry(shape, x);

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
      {beatUnit > 1 && <line className={styles.stem} x1={stemX} x2={stemX} y1={stemFrom} y2={stemTo} />}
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

export interface StaffKeyChange {
  beat: number;
  fifths: number;
  previousFifths: number;
  name: string;
}

export interface StaffContent {
  clef: Clef;
  track: BeatNotes[];
  keyChanges: StaffKeyChange[];
}

interface NotesProps {
  staves: StaffContent[];
  pxPerBeat: number;
  beatUnit: number;
}

/** All chords and key changes of each staff, positioned on the scrolling track. */
export function StaffNotes({ staves, pxPerBeat, beatUnit }: NotesProps) {
  const lastBeat = Math.max(
    0,
    ...staves.map(({ track, keyChanges }) =>
      Math.max(track[track.length - 1]?.beat ?? 0, keyChanges[keyChanges.length - 1]?.beat ?? 0),
    ),
  );
  return (
    <svg className={styles.staffNotes} width={(lastBeat + 2) * pxPerBeat} aria-hidden="true">
      {staves.map((staff, index) => (
        <Stacked key={index} index={index}>
          <StaffContentNotes {...staff} pxPerBeat={pxPerBeat} beatUnit={beatUnit} />
        </Stacked>
      ))}
    </svg>
  );
}

function StaffContentNotes({
  clef,
  track,
  keyChanges,
  pxPerBeat,
  beatUnit,
}: StaffContent & { pxPerBeat: number; beatUnit: number }) {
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
      {track.map(({ beat, notes }) => (
        <StaffChord
          key={beat}
          x={beat * pxPerBeat}
          notes={clefNotes(notes, clef)}
          beatUnit={beatUnit}
        />
      ))}
    </>
  );
}
