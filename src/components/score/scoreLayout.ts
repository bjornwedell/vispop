import { beatsPerBar, totalBars } from '../../model/grid';
import type { Staff, StaffNote } from '../../model/music/noteTrack';
import { computeTimeline } from '../../model/timeline';
import type { Song } from '../../model/types';
import {
  type Clef,
  chordExtent,
  clefNotes,
  SIGNATURE_X,
  STAFF_GAP,
  signatureWidth,
} from '../staffGeometry';

/** A4 in CSS px (96 per inch). */
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export const MARGIN = 48;
/** Line gap of the printed staves; staff geometry is drawn scaled by SCALE. */
export const GAP = 7;
export const SCALE = GAP / STAFF_GAP;

export const FONT_SIZE = {
  title: 22,
  header: 10,
  lyric: 13,
  chord: 13,
  label: 11,
  timeSignature: 2.9 * GAP,
};

export const TITLE_Y = MARGIN + FONT_SIZE.title;
export const HEADER_Y = MARGIN;
export const FOOTER_Y = PAGE_HEIGHT - 28;
export const CONTENT_RIGHT = PAGE_WIDTH - MARGIN;
const FIRST_PAGE_TOP = TITLE_Y + 2 * FONT_SIZE.title;
const PAGE_TOP = HEADER_Y + 3 * GAP;
const PAGE_BOTTOM = PAGE_HEIGHT - MARGIN;

/** Narrowest beat, so that notes and empty beats get some room. */
const MIN_BEAT = 3 * GAP;
/** Space between a bar line (or the row header) and the first beat of the bar. */
const BAR_PAD = 1.2 * GAP;
/** Space after the notes of a beat. */
const NOTE_PAD = 0.8 * GAP;
const LYRIC_PAD = 0.4 * FONT_SIZE.lyric;
const CHORD_PAD = 0.6 * FONT_SIZE.chord;
const LABEL_PAD = GAP;
const SIGNATURE_PAD = 0.8 * GAP;
const ROW_GAP = 2 * GAP;
/** Room above the top staff (high notes, stems) and below the bottom staff. */
const ABOVE_STAVES = 4 * GAP;
const BELOW_STAVES = 3 * GAP;
export const STAFF_HEIGHT = 4 * GAP;
const STAFF_DISTANCE = 10 * GAP;
const DIGIT_WIDTH = 0.6 * FONT_SIZE.timeSignature;

export type TextKind = 'lyric' | 'chord' | 'label';
/** Width of `text` in px when drawn with the font for `kind`. */
export type MeasureText = (text: string, kind: TextKind) => number;

export interface ScoreStaffInput {
  label: string;
  clef: Clef;
  staff: Staff;
}

export interface ScoreInput {
  song: Song;
  staves: ScoreStaffInput[];
  chords: boolean;
  measure: MeasureText;
}

export interface PlacedText {
  x: number;
  text: string;
}

export interface PlacedNotes {
  x: number;
  /** At their drawing positions for the staff's clef. */
  notes: StaffNote[];
}

export interface PlacedKeyChange {
  x: number;
  /** Per staff: the new key signature and the one it replaces. */
  fifths: number[];
  cancel: number[];
}

interface RowContent {
  /** x of the bar line ending the last bar of the row. */
  endX: number;
  /** x of the bar lines between the bars of the row. */
  barLines: number[];
  chords: PlacedText[];
  syllables: PlacedText[];
  /** Per staff. */
  notes: PlacedNotes[][];
  keyChanges: PlacedKeyChange[];
}

interface RowLine extends RowContent {
  /** x of the line joining the staves before the clef. */
  systemX: number;
  /** Key signature of each staff at the start of the row. */
  fifths: number[];
  /** x of the time signature (first row only). */
  timeSignatureX?: number;
  /** The last row of the song ends with a final double bar line. */
  final: boolean;
  /** Bar numbers in the row (1-based; a pickup is bar 0). */
  firstBar: number;
  lastBar: number;
}

export interface ScoreRow extends RowLine {
  top: number;
  height: number;
  /** Baselines of the chord symbols (when included) and the lyrics. */
  chordsY?: number;
  lyricsY: number;
  /** y of the top line of each staff. */
  staffTops: number[];
}

export interface ScorePage {
  /** 1-based. */
  number: number;
  rows: ScoreRow[];
}

export interface ScoreLayout {
  pages: ScorePage[];
  /** Right edge of the staff labels. */
  labelX: number;
}

interface BarMeasure {
  /** -1 for a pickup before bar 1. */
  bar: number;
  startBeat: number;
  /** Natural width of each beat. */
  widths: number[];
  /** Room for the accidentals of the first beat. */
  noteLeft: number;
  /** Room for a key signature at the start of the bar, when it isn't the first in a row. */
  keyWidth: number;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

const barWidth = (bar: BarMeasure, firstInRow: boolean) =>
  BAR_PAD + (firstInRow ? 0 : bar.keyWidth) + bar.noteLeft + sum(bar.widths);

/** Width of the time signature digits. */
export function timeSignatureWidth(song: Song): number {
  const { beatsPerBar, beatUnit } = song.timeSignature;
  return Math.max(String(beatsPerBar).length, String(beatUnit).length) * DIGIT_WIDTH;
}

/**
 * Lays out the song as rows of whole bars on A4 pages. Every beat gets room for its notes,
 * and bars grow where chord symbols or lyrics need more room. Space left at the end of a
 * row is spread evenly over its beats.
 */
export function layoutScore({ song, staves, chords: withChords, measure }: ScoreInput): ScoreLayout {
  const perBar = beatsPerBar(song);
  const { beatUnit } = song.timeSignature;
  const timeline = computeTimeline(song);
  const syllables = timeline.syllables.map((s) => ({ beat: s.beat, text: s.displayText }));
  const chords = withChords ? timeline.chords.map((c) => ({ beat: c.beat, text: c.chord })) : [];

  const notesByBeat = staves.map(
    ({ staff, clef }) => new Map(staff.track.map((t) => [t.beat, clefNotes(t.notes, clef)])),
  );
  const extents = new Map<number, { left: number; right: number }>();
  /** How far the notes of a beat reach left and right of it, on any staff. */
  const extentAt = (beat: number) => {
    let extent = extents.get(beat);
    if (!extent) {
      extent = { left: 0, right: 0 };
      for (const notes of notesByBeat) {
        const e = chordExtent(notes.get(beat) ?? [], beatUnit);
        extent.left = Math.max(extent.left, e.left * SCALE);
        extent.right = Math.max(extent.right, e.right * SCALE);
      }
      extents.set(beat, extent);
    }
    return extent;
  };

  // All staves change key on the same beats.
  const keyBeats = staves[0]?.staff.keyChanges.map((c) => c.beat) ?? [0];
  const keyIndexAt = (beat: number) => {
    let index = 0;
    keyBeats.forEach((b, i) => {
      if (b <= beat) index = i;
    });
    return index;
  };
  const fifthsAt = (beat: number) =>
    staves.map(({ staff }) => staff.keyChanges[keyIndexAt(beat)].key.fifths);
  /** The key signature change on `beat`, if any (relative keys share the signature). */
  const keyChangeAt = (beat: number): PlacedKeyChange | undefined => {
    const index = keyBeats.indexOf(beat);
    if (index <= 0) return undefined;
    const fifths = fifthsAt(beat);
    const cancel = fifthsAt(keyBeats[index - 1]);
    if (fifths.every((f, i) => f === cancel[i])) return undefined;
    return { x: 0, fifths, cancel };
  };
  const keyWidthAt = (beat: number) => {
    const change = keyChangeAt(beat);
    if (!change) return 0;
    const width = Math.max(...change.fifths.map((f, i) => signatureWidth(f, change.cancel[i])));
    return width * SCALE + SIGNATURE_PAD;
  };

  function measureBar(bar: number, startBeat: number, count: number): BarMeasure {
    const widths = Array.from({ length: count }, (_, i) => {
      const beat = startBeat + i;
      const next = i < count - 1 ? keyWidthAt(beat + 1) + extentAt(beat + 1).left : 0;
      return Math.max(MIN_BEAT, extentAt(beat).right + next + NOTE_PAD);
    });
    const end = startBeat + count;
    const xOf = (position: number) => {
      const relative = position - startBeat;
      let x = 0;
      for (let i = 0; i < count && i < relative; i++) x += widths[i] * Math.min(1, relative - i);
      return x;
    };
    /**
     * Widens the beats between positions p and q until they are `distance` apart. Each beat
     * grows in proportion to how much of it lies between them: that is the least growth in
     * total, and growing never moves other items closer together.
     */
    const separate = (p: number, q: number, distance: number) => {
      const missing = distance - (xOf(q) - xOf(p));
      if (missing <= 0) return;
      const cover = widths.map((_, i) =>
        Math.max(0, Math.min(q, startBeat + i + 1) - Math.max(p, startBeat + i)),
      );
      const squares = sum(cover.map((c) => c * c));
      if (squares === 0) return;
      cover.forEach((c, i) => {
        widths[i] += (missing * c) / squares;
      });
    };
    // Text must end before the next text, or before the end of the bar.
    const makeRoom = (items: { beat: number; text: string }[], kind: TextKind, pad: number) => {
      const inBar = items.filter((item) => item.beat >= startBeat && item.beat < end);
      inBar.forEach((item, i) => {
        separate(item.beat, inBar[i + 1]?.beat ?? end, measure(item.text, kind) + pad);
      });
    };
    makeRoom(chords, 'chord', CHORD_PAD);
    makeRoom(syllables, 'lyric', LYRIC_PAD);
    return {
      bar,
      startBeat,
      widths,
      noteLeft: extentAt(startBeat).left,
      keyWidth: keyWidthAt(startBeat),
    };
  }

  const lastSyllable = syllables[syllables.length - 1]?.beat ?? 0;
  const barCount = Math.max(totalBars(song), Math.floor(lastSyllable / perBar) + 1);
  const bars: BarMeasure[] = [];
  // Syllables sung before the first beat form a pickup.
  if (syllables.some((s) => s.beat < 0)) bars.push(measureBar(-1, -1, 1));
  for (let bar = 0; bar < barCount; bar++) bars.push(measureBar(bar, bar * perBar, perBar));

  const labelWidth =
    staves.length > 0 ? Math.max(...staves.map((s) => measure(s.label, 'label'))) + LABEL_PAD : 0;
  const systemX = MARGIN + labelWidth;
  /** Clef, key signature and (first row) time signature at the start of a row. */
  const rowHeader = (first: BarMeasure, timeSignature: boolean) => {
    const signature = Math.max(0, ...fifthsAt(first.startBeat).map((f) => signatureWidth(f)));
    const header = systemX + (SIGNATURE_X + signature) * SCALE + (signature > 0 ? SIGNATURE_PAD : 0);
    const time = timeSignature ? timeSignatureWidth(song) + SIGNATURE_PAD : 0;
    return { end: header + time, timeSignatureX: header };
  };
  const minBarWidth = BAR_PAD + perBar * MIN_BEAT;

  function placeRow(rowBars: BarMeasure[], start: number, extra: number, scale: number): RowContent {
    const row: RowContent = {
      endX: start,
      barLines: [],
      chords: [],
      syllables: [],
      notes: staves.map(() => []),
      keyChanges: [],
    };
    let x = start;
    rowBars.forEach((bar, barIndex) => {
      if (barIndex > 0) {
        row.barLines.push(x);
        const change = keyChangeAt(bar.startBeat);
        if (change) {
          row.keyChanges.push({ ...change, x: x + BAR_PAD });
          x += bar.keyWidth;
        }
      }
      const widths = bar.widths.map((w) => w * scale + extra);
      const beatX = [x + BAR_PAD + bar.noteLeft];
      for (const w of widths) beatX.push(beatX[beatX.length - 1] + w);
      const end = bar.startBeat + widths.length;
      const inBar = (beat: number) => beat >= bar.startBeat && beat < end;
      const xAt = (position: number) => {
        const i = Math.min(widths.length - 1, Math.floor(position - bar.startBeat));
        return beatX[i] + (position - bar.startBeat - i) * widths[i];
      };

      for (let beat = bar.startBeat + 1; beat < end; beat++) {
        const change = keyChangeAt(beat);
        if (change) {
          // Just before the accidentals of the beat's notes.
          row.keyChanges.push({ ...change, x: xAt(beat) - extentAt(beat).left - keyWidthAt(beat) });
        }
      }
      for (const c of chords) if (inBar(c.beat)) row.chords.push({ x: xAt(c.beat), text: c.text });
      for (const s of syllables) {
        if (inBar(s.beat)) row.syllables.push({ x: xAt(s.beat), text: s.text });
      }
      notesByBeat.forEach((byBeat, staff) => {
        for (let beat = Math.max(0, bar.startBeat); beat < end; beat++) {
          const notes = byBeat.get(beat);
          if (notes) row.notes[staff].push({ x: xAt(beat), notes });
        }
      });
      x = beatX[beatX.length - 1];
    });
    row.endX = x;
    return row;
  }

  const lines: RowLine[] = [];
  for (let index = 0; index < bars.length; ) {
    const first = index === 0;
    const header = rowHeader(bars[index], first);
    const room = CONTENT_RIGHT - header.end;
    const rowBars = [bars[index]];
    let used = barWidth(bars[index], true);
    const take = () => {
      const next = bars[index + rowBars.length];
      rowBars.push(next);
      used += barWidth(next, false);
    };
    // A pickup always shares the row with bar 1.
    if (bars[index].bar === -1 && bars[index + 1]) take();
    while (
      index + rowBars.length < bars.length &&
      used + barWidth(bars[index + rowBars.length], false) <= room
    ) {
      take();
    }
    index += rowBars.length;
    const final = index === bars.length;

    // Spread what is left evenly over the beats, unless another bar would have fitted
    // (only possible on the last row). Squeeze the beats if a single bar is too wide.
    const left = room - used;
    const beats = sum(rowBars.map((b) => b.widths.length));
    const beatWidths = sum(rowBars.map((b) => sum(b.widths)));
    const extra = left > 0 && (!final || left < minBarWidth) ? left / beats : 0;
    const scale = left < 0 ? Math.max(0.1, (beatWidths + left) / beatWidths) : 1;

    lines.push({
      ...placeRow(rowBars, header.end, extra, scale),
      systemX,
      fifths: fifthsAt(rowBars[0].startBeat),
      timeSignatureX: first ? header.timeSignatureX : undefined,
      final,
      firstBar: rowBars[0].bar + 1,
      lastBar: rowBars[rowBars.length - 1].bar + 1,
    });
  }

  return { pages: paginate(lines, withChords, staves.length), labelX: systemX - LABEL_PAD };
}

/** Stacks the rows and puts as many as fit on each page. */
function paginate(lines: RowLine[], withChords: boolean, staffCount: number): ScorePage[] {
  // Vertical positions within a row.
  const chordsY = withChords ? FONT_SIZE.chord : undefined;
  const lyricsY = (chordsY !== undefined ? chordsY + 0.4 * FONT_SIZE.chord : 0) + FONT_SIZE.lyric;
  const staffTops = Array.from(
    { length: staffCount },
    (_, i) => lyricsY + ABOVE_STAVES + i * STAFF_DISTANCE,
  );
  const height =
    staffCount > 0
      ? staffTops[staffCount - 1] + STAFF_HEIGHT + BELOW_STAVES
      : lyricsY + 0.5 * FONT_SIZE.lyric;

  const pages: ScorePage[] = [];
  let page: ScorePage = { number: 1, rows: [] };
  let y = FIRST_PAGE_TOP;
  for (const line of lines) {
    if (page.rows.length > 0 && y + height > PAGE_BOTTOM) {
      pages.push(page);
      page = { number: page.number + 1, rows: [] };
      y = PAGE_TOP;
    }
    page.rows.push({
      ...line,
      top: y,
      height,
      chordsY: chordsY !== undefined ? y + chordsY : undefined,
      lyricsY: y + lyricsY,
      staffTops: staffTops.map((top) => y + top),
    });
    y += height + ROW_GAP;
  }
  pages.push(page);
  return pages;
}
