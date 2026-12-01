import { type PointerEvent, useMemo } from 'react';
import type { Song } from '../../model/types';
import { ClefSymbol, Signature, StaffEvents } from '../NotesStaff';
import { type Clef, SIGNATURE_X, STAFF_TOP } from '../staffGeometry';
import { chooseStaves, loadParts, type PartId } from '../staveOptions';
import {
  FONT_SIZE,
  FOOTER_Y,
  GAP,
  HEADER_Y,
  layoutScore,
  MARGIN,
  type MeasureText,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  SCALE,
  STAFF_HEIGHT,
  type ScoreRow,
  type TextKind,
  TITLE_Y,
  timeSignatureWidth,
} from './scoreLayout';
import styles from './ScoreSheet.module.css';

export interface ScoreOptions {
  /** Ids of STAVE_OPTIONS; they are stacked in STAVE_OPTIONS order. */
  staves: string[];
  /** What the treble staves show (saved options from before the melody have none). */
  parts?: PartId[];
  chords: boolean;
}

const FONT_FAMILY = 'Helvetica, Arial, sans-serif';
const FONTS: Record<TextKind, string> = {
  lyric: `${FONT_SIZE.lyric}px ${FONT_FAMILY}`,
  chord: `bold ${FONT_SIZE.chord}px ${FONT_FAMILY}`,
  label: `${FONT_SIZE.label}px ${FONT_FAMILY}`,
};

export function canvasMeasure(): MeasureText {
  const context = document.createElement('canvas').getContext('2d');
  return (text, kind) => {
    if (!context) return text.length * 0.6 * FONT_SIZE[kind];
    context.font = FONTS[kind];
    return context.measureText(text).width;
  };
}

const songTitle = (song: Song) => song.title.trim() || 'Untitled song';

interface Props {
  song: Song;
  options: ScoreOptions;
}

/** The song as printable A4 pages: chords, lyrics and the chosen staves, row by row. */
export function ScoreSheet({ song, options }: Props) {
  const staves = useMemo(
    () =>
      chooseStaves(options.staves, options.parts ?? loadParts()).map((option) => ({
        label: option.label,
        clef: option.clef,
        staff: option.compute(song),
      })),
    [song, options.staves, options.parts],
  );
  const layout = useMemo(
    () => layoutScore({ song, staves, chords: options.chords, measure: canvasMeasure() }),
    [song, staves, options.chords],
  );
  const title = songTitle(song);
  const total = layout.pages.length;

  return (
    <div className={styles.pages}>
      {layout.pages.map((page) => (
        <svg
          key={page.number}
          className={styles.page}
          viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
          role="img"
          aria-label={`${title}, page ${page.number} of ${total}`}
        >
          <rect width={PAGE_WIDTH} height={PAGE_HEIGHT} fill="#fff" />
          {page.number === 1 ? (
            <text className={styles.title} x={PAGE_WIDTH / 2} y={TITLE_Y} fontSize={FONT_SIZE.title}>
              {title}
            </text>
          ) : (
            <text className={styles.header} x={MARGIN} y={HEADER_Y} fontSize={FONT_SIZE.header}>
              {title}
            </text>
          )}
          <text className={styles.footer} x={PAGE_WIDTH / 2} y={FOOTER_Y} fontSize={FONT_SIZE.header}>
            Page {page.number} of {total}
          </text>
          {page.rows.map((row) => (
            <Row
              key={row.firstBar}
              row={row}
              song={song}
              labelX={layout.labelX}
              staves={staves.map(({ label, clef }) => ({ label, clef }))}
            />
          ))}
        </svg>
      ))}
    </div>
  );
}

interface RowProps {
  row: ScoreRow;
  song: Song;
  labelX: number;
  staves: { label: string; clef: Clef }[];
  /** Highlights the notes of a syllable (its id) with `highlightClass`. */
  highlight?: string;
  highlightClass?: string;
  onSyllablePointerDown?: (id: string, event: PointerEvent) => void;
}

/** One row of the score: chords, lyrics and staves. */
export function Row({
  row,
  song,
  labelX,
  staves,
  highlight,
  highlightClass,
  onSyllablePointerDown,
}: RowProps) {
  const { beatUnit, beatsPerBar } = song.timeSignature;
  const top = row.staffTops[0];
  const bottom = row.staffTops[row.staffTops.length - 1] + STAFF_HEIGHT;
  const timeX =
    row.timeSignatureX !== undefined ? row.timeSignatureX + timeSignatureWidth(song) / 2 : 0;
  /** From page x to staff units inside the scaled staff group. */
  const u = (x: number) => x / SCALE;

  return (
    <g>
      {row.chordsY !== undefined &&
        row.chords.map((c, i) => (
          <text key={i} className={styles.chord} x={c.x} y={row.chordsY} fontSize={FONT_SIZE.chord}>
            {c.text}
          </text>
        ))}
      {row.syllables.map((s, i) => (
        <text
          key={i}
          className={`${styles.lyric} ${s.id === highlight && highlightClass ? highlightClass : ''}`}
          x={s.x}
          y={row.lyricsY}
          fontSize={FONT_SIZE.lyric}
          onPointerDown={
            onSyllablePointerDown && s.id ? (e) => onSyllablePointerDown(s.id as string, e) : undefined
          }
        >
          {s.text}
        </text>
      ))}

      {staves.map((staff, index) => {
        const staffTop = row.staffTops[index];
        return (
          <g key={staff.label}>
            <text
              className={styles.label}
              x={labelX}
              y={staffTop + 2 * GAP + 0.35 * FONT_SIZE.label}
              fontSize={FONT_SIZE.label}
            >
              {staff.label}
            </text>
            {[0, 1, 2, 3, 4].map((i) => (
              <line
                key={i}
                className={styles.line}
                x1={row.systemX}
                x2={row.endX}
                y1={staffTop + i * GAP}
                y2={staffTop + i * GAP}
              />
            ))}
            {row.barLines.map((x) => (
              <line key={x} className={styles.line} x1={x} x2={x} y1={staffTop} y2={staffTop + STAFF_HEIGHT} />
            ))}
            {row.timeSignatureX !== undefined && (
              <text className={styles.timeSignature} x={timeX} fontSize={FONT_SIZE.timeSignature}>
                <tspan x={timeX} y={staffTop + 2 * GAP}>
                  {beatsPerBar}
                </tspan>
                <tspan x={timeX} y={staffTop + 4 * GAP}>
                  {beatUnit}
                </tspan>
              </text>
            )}
            <g
              className={styles.music}
              transform={`translate(0 ${staffTop - STAFF_TOP * SCALE}) scale(${SCALE})`}
            >
              <ClefSymbol x={u(row.systemX) + 6} clef={staff.clef} />
              <Signature x={u(row.systemX) + SIGNATURE_X} fifths={row.fifths[index]} clef={staff.clef} />
              {row.keyChanges.map((change) => (
                <Signature
                  key={change.x}
                  x={u(change.x)}
                  fifths={change.fifths[index]}
                  cancel={change.cancel[index]}
                  clef={staff.clef}
                />
              ))}
              <StaffEvents
                placed={row.notes[index].map(({ x, event }) => ({ x: u(x), event }))}
                highlight={highlight}
                highlightClass={highlightClass}
              />
            </g>
          </g>
        );
      })}

      {staves.length > 0 && (
        <>
          <line className={styles.line} x1={row.systemX} x2={row.systemX} y1={top} y2={bottom} />
          {row.final ? (
            <>
              <line className={styles.line} x1={row.endX - 5} x2={row.endX - 5} y1={top} y2={bottom} />
              <line className={styles.thick} x1={row.endX - 1.5} x2={row.endX - 1.5} y1={top} y2={bottom} />
            </>
          ) : (
            <line className={styles.line} x1={row.endX} x2={row.endX} y1={top} y2={bottom} />
          )}
        </>
      )}
    </g>
  );
}
