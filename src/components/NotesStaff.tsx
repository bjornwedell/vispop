import type { ReactNode } from 'react';
import { signatureSteps } from '../model/music/key';
import type { BeatNotes, StaffNote } from '../model/music/noteTrack';
import styles from './PlayView.module.css';

/**
 * Staff geometry in stage pixels. Everything scales with the line gap; STAFF_BOTTOM is the
 * y of the bottom line (E4) and must match the stage layout in PlayView.module.css.
 */
export const STAFF_GAP = 13;
export const STAFF_BOTTOM = 282;
/** Vertical distance between stacked staves (concert and transposed). */
export const STAFF_SPACING = 10 * STAFF_GAP;
const STAFF_TOP = STAFF_BOTTOM - 4 * STAFF_GAP;
const STEP = STAFF_GAP / 2;
const E4 = 30;
const B4 = 34;
const RX = 0.6 * STAFF_GAP;
const RY = 0.43 * STAFF_GAP;
const STEM = 3.5 * STAFF_GAP;
const LEDGER_EXTRA = 0.35 * STAFF_GAP;
const CLEF_SIZE = 6 * STAFF_GAP;
/** Accidentals are drawn a bit larger than engraving standard, for reading at a distance. */
const ACCIDENTAL_SIZE = 2.1 * STAFF_GAP;
const ACCIDENTAL_WIDTH = 0.9 * STAFF_GAP;
/** Baseline offset that centers ♯/♭/♮ on their staff position. */
const ACCIDENTAL_DY = 0.3 * ACCIDENTAL_SIZE;
const KEY_NAME_DY = 2 * STAFF_GAP + 4;
/** Notes are drawn slightly right of the beat so they start where the syllable starts. */
const OFFSET = RX + 1;

const y = (step: number) => STAFF_BOTTOM - (step - E4) * STEP;

export type Clef = 'treble' | 'bass';

/**
 * Notes are drawn at treble clef positions; bass clef notes are moved up 12 steps so that
 * G2 lands on the bottom line. Key signatures sit one line lower in bass clef.
 */
const NOTE_SHIFT: Record<Clef, number> = { treble: 0, bass: 12 };
const SIGNATURE_SHIFT: Record<Clef, number> = { treble: 0, bass: -2 };
const CLEF_GLYPH: Record<Clef, string> = { treble: '𝄞', bass: '𝄢' };
/** The G clef reaches above and below the staff, so it is drawn larger than the F clef. */
const CLEF_FONT_SIZE: Record<Clef, number> = { treble: 9.5 * STAFF_GAP, bass: CLEF_SIZE };
const CLEF_Y: Record<Clef, number> = {
  // The curl of the G clef wraps around the G line.
  treble: y(E4 + 2) + 0.21 * CLEF_FONT_SIZE.treble,
  // The two dots of the F clef straddle the F line.
  bass: y(E4 + 6) + 0.45 * CLEF_SIZE,
};

const SIGNS: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '♮', 1: '♯', 2: '𝄪' };

const SIGNATURE_SPACING = 0.8 * STAFF_GAP;

/** Key signature symbols starting at x (naturals cancel `cancel` when changing to C/Am). */
function Signature({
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

const signatureWidth = (fifths: number, cancel = 0) =>
  Math.abs(fifths === 0 ? cancel : fifths) * SIGNATURE_SPACING;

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
  const signatureX = 0.7 * CLEF_SIZE;
  const width = signatureX + Math.max(0, ...staves.map((s) => signatureWidth(s.fifths))) + STAFF_GAP;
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
          <text
            className={styles.clef}
            x="6"
            y={CLEF_Y[staff.clef]}
            fontSize={CLEF_FONT_SIZE[staff.clef]}
          >
            {CLEF_GLYPH[staff.clef]}
          </text>
          <Signature x={signatureX} fifths={staff.fifths} clef={staff.clef} />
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
  notes: StaffNote[];
  beatUnit: number;
}

function StaffChord({ x, notes, beatUnit }: ChordProps) {
  const steps = notes.map((n) => n.step);
  const low = Math.min(...steps);
  const high = Math.max(...steps);
  const stemUp = (low + high) / 2 < B4;
  const hollow = beatUnit <= 2;
  const flags = beatUnit >= 16 ? 2 : beatUnit === 8 ? 1 : 0;

  // Seconds can't share a column: every other note of a cluster moves to the other side.
  const sorted = [...notes].sort((a, b) => (stemUp ? a.step - b.step : b.step - a.step));
  const heads = sorted.map((note) => ({ note, dx: 0 }));
  heads.forEach((head, i) => {
    const previous = heads[i - 1];
    if (previous && Math.abs(head.note.step - previous.note.step) === 1 && previous.dx === 0) {
      head.dx = stemUp ? 2 * RX : -2 * RX;
    }
  });

  // Accidentals stack in columns to the left so they don't collide.
  const columns: number[][] = [];
  const accidentals = [...notes]
    .filter((n) => n.sign !== undefined)
    .sort((a, b) => b.step - a.step)
    .map((note) => {
      let column = 0;
      while (columns[column]?.some((step) => Math.abs(step - note.step) < 6)) column++;
      (columns[column] ??= []).push(note.step);
      return { note, column };
    });
  const leftmost = Math.min(0, ...heads.map((h) => h.dx));

  const cx = x + OFFSET;
  const stemX = stemUp ? cx + RX - 0.7 : cx - RX + 0.7;
  const stemFrom = stemUp ? y(low) : y(high);
  const stemTo = stemUp ? y(high) - STEM : y(low) + STEM;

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
          x={cx + leftmost - RX - 0.3 * STAFF_GAP - column * ACCIDENTAL_WIDTH}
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
          notes={notes.map((note) => ({ ...note, step: note.step + NOTE_SHIFT[clef] }))}
          beatUnit={beatUnit}
        />
      ))}
    </>
  );
}
