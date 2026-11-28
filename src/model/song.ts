import { newId } from './id';
import { DEFAULT_LANGUAGE, syllabify } from './syllabify';
import type { LanguageCode, Line, Song, Stanza, Syllable, TimeSignature, Word } from './types';

export const DEFAULT_TIME_SIGNATURE: TimeSignature = { beatsPerBar: 4, beatUnit: 4 };

export function createSong(title = 'Untitled song'): Song {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title,
    language: DEFAULT_LANGUAGE,
    timeSignature: { ...DEFAULT_TIME_SIGNATURE },
    bars: 0,
    chords: {},
    rawLyrics: '',
    parsedFrom: '',
    stanzas: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** Copy of a song with new ids, e.g. to write new lyrics over the same music. */
export function duplicateSong(song: Song): Song {
  const now = new Date().toISOString();
  const copy = structuredClone(song);
  return { ...copy, id: newId(), title: `${song.title} (copy)`, createdAt: now, updatedAt: now };
}

export function createWord(text: string, language: LanguageCode): Word {
  return {
    id: newId(),
    syllables: syllabify(text, language).map((s) => ({ id: newId(), text: s })),
  };
}

/** Splits lyrics text into lines of word tokens, grouped in stanzas by blank lines. */
export function splitLyricsText(text: string): string[][][] {
  const stanzas: string[][][] = [];
  let current: string[][] | undefined;
  for (const rawLine of text.split(/\r?\n/)) {
    const tokens = rawLine.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      current = undefined;
      continue;
    }
    if (!current) {
      current = [];
      stanzas.push(current);
    }
    current.push(tokens);
  }
  return stanzas;
}

/** Splits pasted lyrics into stanzas, lines, words and syllables (without any beats). */
export function parseLyrics(text: string, language: LanguageCode): Stanza[] {
  return splitLyricsText(text).map((lines) => ({
    id: newId(),
    lines: lines.map((tokens) => ({
      id: newId(),
      words: tokens.map((t) => createWord(t, language)),
    })),
  }));
}

/** Replaces the lyrics structure with a fresh split of rawLyrics (no beats). */
export function applyLyrics(song: Song): Song {
  return {
    ...song,
    stanzas: parseLyrics(song.rawLyrics, song.language),
    parsedFrom: song.rawLyrics,
  };
}

export function allLines(song: Song): Line[] {
  return song.stanzas.flatMap((stanza) => stanza.lines);
}

export function* allSyllables(song: Song): Generator<Syllable> {
  for (const line of allLines(song)) {
    for (const word of line.words) {
      yield* word.syllables;
    }
  }
}

export interface SyllableInContext {
  syllable: Syllable;
  wordId: string;
  lineId: string;
  /** Syllable text with a trailing hyphen when the word continues. */
  displayText: string;
  lineStart: boolean;
}

export function* syllablesInContext(song: Song): Generator<SyllableInContext> {
  for (const line of allLines(song)) {
    let lineStart = true;
    for (const word of line.words) {
      for (const [i, syllable] of word.syllables.entries()) {
        const wordEnd = i === word.syllables.length - 1;
        yield {
          syllable,
          wordId: word.id,
          lineId: line.id,
          displayText: wordEnd ? syllable.text : `${syllable.text}-`,
          lineStart,
        };
        lineStart = false;
      }
    }
  }
}

export function hasBeatMarks(song: Song): boolean {
  for (const s of allSyllables(song)) {
    if (s.beat !== undefined) return true;
  }
  return false;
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

const withBeat = (s: Syllable, beat: number | undefined): Syllable =>
  beat === undefined ? { id: s.id, text: s.text } : { id: s.id, text: s.text, beat };

/** Sets/removes beats by syllable id. */
export function setBeats(song: Song, changes: Map<string, number | undefined>): Song {
  if (changes.size === 0) return song;
  return mapWords(song, (word) =>
    word.syllables.some((s) => changes.has(s.id))
      ? {
          ...word,
          syllables: word.syllables.map((s) =>
            changes.has(s.id) ? withBeat(s, changes.get(s.id)) : s,
          ),
        }
      : word,
  );
}

/** On-beat syllables in song order. */
function onBeatList(song: Song): Required<Syllable>[] {
  return [...allSyllables(song)].filter((s): s is Required<Syllable> => s.beat !== undefined);
}

/**
 * Moves the on-beat syllable at `index` (in the on-beat list) to `beat` and pushes the
 * following syllables forward only as far as needed: a rest further on absorbs the shift.
 */
function placeAndRipple(list: Required<Syllable>[], index: number, beat: number) {
  const changes = new Map<string, number | undefined>([[list[index].id, beat]]);
  let last = beat;
  for (let i = index + 1; i < list.length && list[i].beat <= last; i++) {
    last += 1;
    changes.set(list[i].id, last);
  }
  return changes;
}

/**
 * Toggles whether a syllable is on a beat. A syllable put on a beat lands on the beat after
 * the previous on-beat syllable; removing a beat leaves a rest (nothing else moves).
 */
export function toggleBeat(song: Song, syllableId: string): Song {
  const syllables = [...allSyllables(song)];
  const index = syllables.findIndex((s) => s.id === syllableId);
  const syllable = syllables[index];
  if (!syllable) return song;
  if (syllable.beat !== undefined) return setBeats(song, new Map([[syllableId, undefined]]));

  const previous = syllables
    .slice(0, index)
    .reverse()
    .find((s) => s.beat !== undefined);
  const beat = previous?.beat !== undefined ? previous.beat + 1 : 0;
  const list = onBeatList(setBeats(song, new Map([[syllableId, beat]])));
  return setBeats(song, placeAndRipple(list, list.findIndex((s) => s.id === syllableId), beat));
}

/** Moves an on-beat syllable one beat later (adds a rest before it). */
export function delaySyllable(song: Song, syllableId: string): Song {
  const list = onBeatList(song);
  const index = list.findIndex((s) => s.id === syllableId);
  if (index < 0) return song;
  return setBeats(song, placeAndRipple(list, index, list[index].beat + 1));
}

/** Holds an on-beat syllable one beat longer by delaying the next on-beat syllable. */
export function holdSyllable(song: Song, syllableId: string): Song {
  const list = onBeatList(song);
  const next = list[list.findIndex((s) => s.id === syllableId) + 1];
  return next ? delaySyllable(song, next.id) : song;
}

/** True if the on-beat syllable has a rest right before it that can be removed. */
export function canPullBack(song: Song, syllableId: string): boolean {
  const list = onBeatList(song);
  const index = list.findIndex((s) => s.id === syllableId);
  if (index < 0) return false;
  const floor = index > 0 ? list[index - 1].beat + 1 : 0;
  return list[index].beat > floor;
}

/**
 * Moves an on-beat syllable one beat earlier (removes the rest before it), together with
 * the syllables directly following it on consecutive beats.
 */
export function pullBack(song: Song, syllableId: string): Song {
  if (!canPullBack(song, syllableId)) return song;
  const list = onBeatList(song);
  const index = list.findIndex((s) => s.id === syllableId);
  const changes = new Map<string, number | undefined>();
  for (let i = index; i < list.length; i++) {
    if (i > index && list[i].beat !== list[i - 1].beat + 1) break;
    changes.set(list[i].id, list[i].beat - 1);
  }
  return setBeats(song, changes);
}

/** Removes all syllable beats. Chords and the bar grid are kept. */
export function clearBeats(song: Song): Song {
  return mapWords(song, (word) => ({
    ...word,
    syllables: word.syllables.map((s) => withBeat(s, undefined)),
  }));
}

export function setLineReviewed(song: Song, lineId: string): Song {
  return {
    ...song,
    stanzas: song.stanzas.map((stanza) => ({
      ...stanza,
      lines: stanza.lines.map((line) => {
        if (line.id !== lineId) return line;
        const { review: _review, ...rest } = line;
        return rest;
      }),
    })),
  };
}

/**
 * Adds or removes a syllable boundary before code point `charIndex` of the word.
 * Syllables that keep their start position keep their id. A new syllable gets the beat
 * of the first old syllable that starts inside it.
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

    const newStarts = starts.includes(charIndex)
      ? starts.filter((i) => i !== charIndex)
      : [...starts, charIndex].sort((a, b) => a - b);
    const chars = Array.from(word.syllables.map((s) => s.text).join(''));

    const syllables: Syllable[] = newStarts.map((start, i) => {
      const end = newStarts[i + 1] ?? chars.length;
      const startingHere = word.syllables.filter((_, j) => starts[j] >= start && starts[j] < end);
      const syllable = {
        id: word.syllables[starts.indexOf(start)]?.id ?? newId(),
        text: chars.slice(start, end).join(''),
      };
      return withBeat(syllable, startingHere.find((s) => s.beat !== undefined)?.beat);
    });
    return { ...word, syllables };
  });
}
