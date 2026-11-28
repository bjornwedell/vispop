import { newId } from './id';
import { allLines, createWord, splitLyricsText } from './song';
import type { Line, Song, Stanza, Syllable, Word } from './types';

type Segment =
  | { kind: 'same'; a: number; b: number }
  | { kind: 'changed'; a: number[]; b: number[] };

/** Longest-common-subsequence alignment: equal items match, the rest form changed segments. */
export function align<T>(a: T[], b: T[], equal: (x: T, y: T) => boolean): Segment[] {
  const lengths = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] = equal(a[i], b[j])
        ? lengths[i + 1][j + 1] + 1
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const segments: Segment[] = [];
  let changedA: number[] = [];
  let changedB: number[] = [];
  const flush = () => {
    if (changedA.length || changedB.length) segments.push({ kind: 'changed', a: changedA, b: changedB });
    changedA = [];
    changedB = [];
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && equal(a[i], b[j])) {
      flush();
      segments.push({ kind: 'same', a: i++, b: j++ });
    } else if (j >= b.length || (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])) {
      changedA.push(i++);
    } else {
      changedB.push(j++);
    }
  }
  flush();
  return segments;
}

interface SegmentSyllable {
  beat?: number;
  wordStart: boolean;
}

/**
 * Picks beats for new syllables from the old syllables they replace. Same count: copied one
 * to one. Otherwise the old beats are spread over the new syllables, preferring word starts
 * (stressed in Swedish), and `guessed` is set.
 */
export function mapSegment(
  old: SegmentSyllable[],
  next: SegmentSyllable[],
): { beats: (number | undefined)[]; guessed: boolean } {
  if (old.length === next.length) return { beats: old.map((s) => s.beat), guessed: false };
  const oldOnBeat = old.flatMap((s, index) => (s.beat !== undefined ? [{ index, beat: s.beat }] : []));
  const beats: (number | undefined)[] = next.map(() => undefined);
  if (oldOnBeat.length === 0) return { beats, guessed: false };
  if (next.length === 0) return { beats, guessed: true };

  const count = Math.min(oldOnBeat.length, next.length);
  const kept =
    count === oldOnBeat.length
      ? oldOnBeat
      : Array.from({ length: count }, (_, i) =>
          oldOnBeat[count === 1 ? 0 : Math.round((i * (oldOnBeat.length - 1)) / (count - 1))],
        );
  const scale = old.length > 1 ? (next.length - 1) / (old.length - 1) : 0;
  let last = -1;
  kept.forEach(({ index, beat }, k) => {
    const ideal = index * scale;
    const highest = next.length - (count - k);
    let best = last + 1;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = last + 1; i <= highest; i++) {
      const score = Math.abs(i - ideal) + (next[i].wordStart ? 0 : 1.25);
      if (score < bestScore) {
        best = i;
        bestScore = score;
      }
    }
    beats[best] = beat;
    last = best;
  });
  return { beats, guessed: true };
}

const cloneWord = (word: Word): Word => ({
  id: newId(),
  syllables: word.syllables.map((s) => ({ ...s, id: newId() })),
});

const segmentSyllables = (words: Word[]): (Syllable & SegmentSyllable)[] =>
  words.flatMap((w) => w.syllables.map((s, i) => ({ ...s, wordStart: i === 0 })));

const wordText = (word: Word) => word.syllables.map((s) => s.text).join('');

/** New words for a line, with beats transferred from the old version of the line. */
function transferLine(
  old: Line,
  tokens: string[],
  song: Song,
  keepSyllables: boolean,
): { words: Word[]; guessed: boolean } {
  const segments: Segment[] = keepSyllables
    ? align(old.words.map(wordText), tokens, (x, y) => x === y)
    : [{ kind: 'changed', a: old.words.map((_, i) => i), b: tokens.map((_, i) => i) }];
  const words: Word[] = [];
  let guessed = false;
  for (const segment of segments) {
    if (segment.kind === 'same') {
      words.push(cloneWord(old.words[segment.a]));
      continue;
    }
    const fresh = segment.b.map((j) => createWord(tokens[j], song.language));
    const mapped = mapSegment(
      segmentSyllables(segment.a.map((i) => old.words[i])),
      segmentSyllables(fresh),
    );
    guessed ||= mapped.guessed;
    let k = 0;
    for (const word of fresh) {
      for (const syllable of word.syllables) {
        const beat = mapped.beats[k++];
        if (beat !== undefined) syllable.beat = beat;
      }
    }
    words.push(...fresh);
  }
  return { words, guessed };
}

export interface LyricsUpdate {
  song: Song;
  /** Number of lines whose beats were guessed or are missing and should be checked. */
  reviewLines: number;
}

/**
 * Re-splits song.rawLyrics while keeping the sync with the beat grid: unchanged lines and
 * words keep their syllables and beats, changed lines get beats from the line they replace.
 * Chords and bars are not touched (they belong to the grid).
 *
 * keepSyllables=false re-syllabifies every word (e.g. after a language change).
 */
export function updateLyrics(song: Song, keepSyllables = true): LyricsUpdate {
  const oldLines = allLines(song);
  const hadBeats = oldLines.some((l) => l.words.some((w) => w.syllables.some((s) => s.beat !== undefined)));
  const newStanzaTokens = splitLyricsText(song.rawLyrics);
  const newLineTokens = newStanzaTokens.flat();
  const lineText = (tokens: string[]) => tokens.join(' ');

  const segments = keepSyllables
    ? align(
        oldLines.map((l) => lineText(l.words.map(wordText))),
        newLineTokens.map(lineText),
        (x, y) => x === y,
      )
    : [
        {
          kind: 'changed' as const,
          a: oldLines.map((_, i) => i),
          b: newLineTokens.map((_, i) => i),
        },
      ];

  const newLines: Line[] = [];
  for (const segment of segments) {
    if (segment.kind === 'same') {
      const old = oldLines[segment.a];
      newLines[segment.b] = { ...old, id: newId(), words: old.words.map(cloneWord) };
      continue;
    }
    segment.b.forEach((j, n) => {
      const old = oldLines[segment.a[n]];
      if (!old) {
        newLines[j] = {
          id: newId(),
          words: newLineTokens[j].map((t) => createWord(t, song.language)),
          ...(hadBeats && { review: true }),
        };
        return;
      }
      const { words, guessed } = transferLine(old, newLineTokens[j], song, keepSyllables);
      newLines[j] = { id: newId(), words, ...((guessed || old.review) && { review: true }) };
    });
  }

  // Beats must keep increasing through the song; drop any that would go backwards.
  let lastBeat = -1;
  for (const line of newLines) {
    for (const syllable of line.words.flatMap((w) => w.syllables)) {
      if (syllable.beat === undefined) continue;
      if (syllable.beat <= lastBeat) {
        delete syllable.beat;
        line.review = true;
      } else {
        lastBeat = syllable.beat;
      }
    }
  }

  let lineIndex = 0;
  const stanzas: Stanza[] = newStanzaTokens.map((lines) => ({
    id: newId(),
    lines: lines.map(() => newLines[lineIndex++]),
  }));
  return {
    song: { ...song, stanzas, parsedFrom: song.rawLyrics },
    reviewLines: newLines.filter((l) => l.review).length,
  };
}
