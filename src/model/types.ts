/** BCP 47-ish language code used to pick a syllabifier, e.g. "sv". */
export type LanguageCode = string;

export interface TimeSignature {
  /** Beats per bar (the upper number): 3 in 3/4, 6 in 6/8. */
  beatsPerBar: number;
  /** Note value of one beat (the lower number): 4 in 3/4, 8 in 6/8. */
  beatUnit: number;
}

/**
 * Beats are counted by walking the syllables in order. For each syllable:
 * its empty beats before, then the syllable itself (taking one beat if onBeat),
 * then its empty beats after. Beat 0 is the first beat of bar 1.
 * Empty beats represent rests, held notes and pickups.
 */
export interface Syllable {
  id: string;
  /** Text including any attached punctuation, e.g. "hej," or "(sjun". */
  text: string;
  /** True when the syllable lands on a beat. */
  onBeat?: boolean;
  /** Beats without a new syllable right before this syllable. */
  emptyBeatsBefore?: number;
  /** Beats without a new syllable right after this syllable (e.g. a held note). */
  emptyBeatsAfter?: number;
}

export interface Word {
  id: string;
  /** Concatenating all syllable texts gives the word as written. */
  syllables: Syllable[];
}

export interface Line {
  id: string;
  words: Word[];
}

/** A verse/chorus block; separated by blank lines in the pasted text. */
export interface Stanza {
  id: string;
  lines: Line[];
}

export interface Song {
  id: string;
  title: string;
  language: LanguageCode;
  timeSignature: TimeSignature;
  /** The lyrics as pasted/typed by the user. */
  rawLyrics: string;
  /** The rawLyrics value that `stanzas` was generated from. */
  parsedFrom: string;
  stanzas: Stanza[];
  /**
   * Chord symbols keyed by the beat they start on (see BeatSlot.ref in chords.ts):
   * an on-beat syllable ("<syllableId>") or one of its empty beats
   * ("<syllableId><0" before, "<syllableId>>0" after). Chords therefore follow
   * the lyrics when beats are added or removed elsewhere.
   */
  chords?: Record<string, string>;
  /** Last used playback tempo in beats per minute. */
  tempo?: number;
  createdAt: string;
  updatedAt: string;
}
