import { newId } from './id';
import { DEFAULT_LANGUAGE, syllabify } from './syllabify';
import type { LanguageCode, Song, Stanza, Syllable, TimeSignature, Word } from './types';

export const DEFAULT_TIME_SIGNATURE: TimeSignature = { beatsPerBar: 4, beatUnit: 4 };

export function createSong(title = 'Untitled song'): Song {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title,
    language: DEFAULT_LANGUAGE,
    timeSignature: { ...DEFAULT_TIME_SIGNATURE },
    rawLyrics: '',
    parsedFrom: '',
    stanzas: [],
    createdAt: now,
    updatedAt: now,
  };
}

function createWord(text: string, language: LanguageCode): Word {
  return {
    id: newId(),
    syllables: syllabify(text, language).map((s) => ({ id: newId(), text: s })),
  };
}

/** Splits pasted lyrics into stanzas (blank-line separated), lines, words and syllables. */
export function parseLyrics(text: string, language: LanguageCode): Stanza[] {
  const stanzas: Stanza[] = [];
  let current: Stanza | undefined;
  for (const rawLine of text.split(/\r?\n/)) {
    const tokens = rawLine.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      current = undefined;
      continue;
    }
    if (!current) {
      current = { id: newId(), lines: [] };
      stanzas.push(current);
    }
    current.lines.push({ id: newId(), words: tokens.map((t) => createWord(t, language)) });
  }
  return stanzas;
}

export function applyLyrics(song: Song): Song {
  return {
    ...song,
    stanzas: parseLyrics(song.rawLyrics, song.language),
    parsedFrom: song.rawLyrics,
  };
}

export function* allSyllables(song: Song): Generator<Syllable> {
  for (const stanza of song.stanzas) {
    for (const line of stanza.lines) {
      for (const word of line.words) {
        yield* word.syllables;
      }
    }
  }
}

export interface SyllableInContext {
  syllable: Syllable;
  /** Syllable text with a trailing hyphen when the word continues. */
  displayText: string;
  lineStart: boolean;
}

export function* syllablesInContext(song: Song): Generator<SyllableInContext> {
  for (const stanza of song.stanzas) {
    for (const line of stanza.lines) {
      let lineStart = true;
      for (const word of line.words) {
        for (const [i, syllable] of word.syllables.entries()) {
          const wordEnd = i === word.syllables.length - 1;
          yield { syllable, displayText: wordEnd ? syllable.text : `${syllable.text}-`, lineStart };
          lineStart = false;
        }
      }
    }
  }
}

export function hasBeatMarks(song: Song): boolean {
  for (const s of allSyllables(song)) {
    if (s.onBeat || s.emptyBeatsBefore || s.emptyBeatsAfter) return true;
  }
  return false;
}

/** True if re-splitting the lyrics would discard beat marks or manual syllable edits. */
export function hasUserEdits(song: Song): boolean {
  if (hasBeatMarks(song)) return true;
  const fresh = applyLyrics({ ...song, rawLyrics: song.parsedFrom });
  const texts = (s: Song) => [...allSyllables(s)].map((syl) => syl.text).join('|');
  return texts(fresh) !== texts(song);
}

function mapWords(song: Song, fn: (word: Word) => Word): Song {
  return {
    ...song,
    stanzas: song.stanzas.map((stanza) => ({
      ...stanza,
      lines: stanza.lines.map((line) => ({ ...line, words: line.words.map(fn) })),
    })),
  };
}

function mapSyllable(song: Song, syllableId: string, fn: (s: Syllable) => Syllable): Song {
  return mapWords(song, (word) =>
    word.syllables.some((s) => s.id === syllableId)
      ? { ...word, syllables: word.syllables.map((s) => (s.id === syllableId ? fn(s) : s)) }
      : word,
  );
}

/** Builds a syllable, leaving out beat fields that are off/zero to keep storage small. */
function makeSyllable(
  id: string,
  text: string,
  onBeat: boolean,
  emptyBeatsBefore: number,
  emptyBeatsAfter: number,
): Syllable {
  return {
    id,
    text,
    ...(onBeat && { onBeat }),
    ...(emptyBeatsBefore > 0 && { emptyBeatsBefore }),
    ...(emptyBeatsAfter > 0 && { emptyBeatsAfter }),
  };
}

const withBeats = (
  s: Syllable,
  changes: { onBeat?: boolean; emptyBeatsBefore?: number; emptyBeatsAfter?: number },
) =>
  makeSyllable(
    s.id,
    s.text,
    changes.onBeat ?? Boolean(s.onBeat),
    changes.emptyBeatsBefore ?? s.emptyBeatsBefore ?? 0,
    changes.emptyBeatsAfter ?? s.emptyBeatsAfter ?? 0,
  );

export function toggleBeat(song: Song, syllableId: string): Song {
  return mapSyllable(song, syllableId, (s) => withBeats(s, { onBeat: !s.onBeat }));
}

export type EmptyBeatSide = 'before' | 'after';

export function changeEmptyBeats(
  song: Song,
  syllableId: string,
  side: EmptyBeatSide,
  delta: number,
): Song {
  return mapSyllable(song, syllableId, (s) =>
    side === 'before'
      ? withBeats(s, { emptyBeatsBefore: Math.max(0, (s.emptyBeatsBefore ?? 0) + delta) })
      : withBeats(s, { emptyBeatsAfter: Math.max(0, (s.emptyBeatsAfter ?? 0) + delta) }),
  );
}

/** Removes all beat marks, empty beats and the chords attached to them. */
export function clearBeats(song: Song): Song {
  return mapWords({ ...song, chords: {} }, (word) => ({
    ...word,
    syllables: word.syllables.map((s) => ({ id: s.id, text: s.text })),
  }));
}

/**
 * Adds or removes a syllable boundary before code point `charIndex` of the word.
 * Syllables that keep their start position keep their id. A new syllable is on a beat
 * if an old syllable starting inside it was; empty beats before/after follow the old
 * syllables' starts/ends so that no empty beats are lost.
 */
export function toggleSyllableBoundary(song: Song, wordId: string, charIndex: number): Song {
  return mapWords(song, (word) => {
    if (word.id !== wordId) return word;
    const starts: number[] = [];
    let pos = 0;
    for (const s of word.syllables) {
      starts.push(pos);
      pos += Array.from(s.text).length;
    }
    if (charIndex <= 0 || charIndex >= pos) return word;
    const ends = [...starts.slice(1), pos];

    const newStarts = starts.includes(charIndex)
      ? starts.filter((i) => i !== charIndex)
      : [...starts, charIndex].sort((a, b) => a - b);
    const chars = Array.from(word.syllables.map((s) => s.text).join(''));

    const syllables: Syllable[] = newStarts.map((start, i) => {
      const end = newStarts[i + 1] ?? chars.length;
      const startingHere = word.syllables.filter((_, j) => starts[j] >= start && starts[j] < end);
      const endingHere = word.syllables.filter((_, j) => ends[j] > start && ends[j] <= end);
      const sum = (list: Syllable[], key: 'emptyBeatsBefore' | 'emptyBeatsAfter') =>
        list.reduce((total, s) => total + (s[key] ?? 0), 0);
      return makeSyllable(
        word.syllables[starts.indexOf(start)]?.id ?? newId(),
        chars.slice(start, end).join(''),
        startingHere.some((s) => s.onBeat),
        sum(startingHere, 'emptyBeatsBefore'),
        sum(endingHere, 'emptyBeatsAfter'),
      );
    });
    return { ...word, syllables };
  });
}
