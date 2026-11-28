import { beatPosition, beatsPerBar } from './grid';
import { computeTimeline } from './timeline';
import type { Song } from './types';

/** One beat of the song grid and what is sung on it. */
export interface BeatCell {
  beat: number;
  bar: number;
  beatInBar: number;
  /** True if a syllable lands exactly on this beat. */
  onBeat: boolean;
  /** Syllables sung from this beat until the next one. */
  lyrics: string;
}

/** Chords copied from whole bars; '' means no chord on that beat. */
export interface ChordClipboard {
  bars: string[][];
}

const joinLyrics = (a: string, b: string) => {
  if (!a) return b;
  return a.endsWith('-') ? a + b : `${a} ${b}`;
};

export function computeBeatCells(song: Song): BeatCell[] {
  const timeline = computeTimeline(song);
  const cells: BeatCell[] = Array.from({ length: timeline.totalBeats }, (_, beat) => ({
    ...beatPosition(beat, song.timeSignature),
    onBeat: false,
    lyrics: '',
  }));
  if (cells.length === 0) return cells;
  for (const s of timeline.syllables) {
    const cell = cells[Math.min(cells.length - 1, Math.max(0, Math.floor(s.beat)))];
    cell.lyrics = joinLyrics(cell.lyrics, s.displayText);
    if (s.onBeat) cell.onBeat = true;
  }
  return cells;
}

const CHORD_PATTERN =
  /^(?:N\.?C\.?|[A-H][#b♯♭]?[a-zA-Z0-9#♯♭+°ø()\-]*(?:\/[A-H][#b♯♭]?)?)$/;

/** Accepts common chord symbols: C, Am, D#m7, Bb, Hm, Gsus4, C/E, Cmaj7(#11), N.C. */
export function isValidChord(chord: string): boolean {
  return CHORD_PATTERN.test(chord.trim());
}

/** Sets ('' removes) chords per beat. */
function updateChords(song: Song, changes: Map<number, string>): Song {
  const chords = { ...song.chords };
  for (const [beat, chord] of changes) {
    if (chord) chords[beat] = chord;
    else delete chords[beat];
  }
  return { ...song, chords };
}

export function setChord(song: Song, beat: number, chord: string): Song {
  return updateChords(song, new Map([[beat, chord.trim()]]));
}

export function copyBars(song: Song, fromBar: number, toBar: number): ChordClipboard {
  const perBar = beatsPerBar(song);
  const bars = Array.from({ length: toBar - fromBar + 1 }, (_, i) =>
    Array.from({ length: perBar }, (_, j) => song.chords[(fromBar + i) * perBar + j] ?? ''),
  );
  return { bars };
}

/** Replaces the chords of the bars starting at `targetBar`, extending the song if needed. */
export function pasteBars(song: Song, clipboard: ChordClipboard, targetBar: number): Song {
  const perBar = beatsPerBar(song);
  const changes = new Map<number, string>();
  clipboard.bars.forEach((bar, i) => {
    for (let j = 0; j < perBar; j++) changes.set((targetBar + i) * perBar + j, bar[j] ?? '');
  });
  const bars = Math.max(song.bars, targetBar + clipboard.bars.length);
  return { ...updateChords(song, changes), bars };
}

export function clearBars(song: Song, fromBar: number, toBar: number): Song {
  const perBar = beatsPerBar(song);
  const changes = new Map<number, string>();
  for (let beat = fromBar * perBar; beat < (toBar + 1) * perBar; beat++) changes.set(beat, '');
  return updateChords(song, changes);
}
