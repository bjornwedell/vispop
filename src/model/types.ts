/** BCP 47-ish language code used to pick a syllabifier, e.g. "sv". */
export type LanguageCode = string;

/** How chord roots are read: Swedish H = B natural and B = B♭, or international B / B♭. */
export type ChordNames = 'sv' | 'intl';

export interface TimeSignature {
  /** Beats per bar (the upper number): 3 in 3/4, 6 in 6/8. */
  beatsPerBar: number;
  /** Note value of one beat (the lower number): 4 in 3/4, 8 in 6/8. */
  beatUnit: number;
}

/**
 * The song is a grid of beats (0 = first beat of bar 1). Lyrics are placed on the grid:
 * an on-beat syllable stores the beat it lands on, off-beat syllables lie between the
 * on-beat syllables around them. Beats without a syllable are rests / held notes.
 * Chords are stored per beat, independent of the lyrics.
 */
export interface Syllable {
  id: string;
  /** Text including any attached punctuation, e.g. "hej," or "(sjun". */
  text: string;
  /** Beat this syllable lands on. On-beat syllables have strictly increasing beats. */
  beat?: number;
}

export interface Word {
  id: string;
  /** Concatenating all syllable texts gives the word as written. */
  syllables: Syllable[];
}

export interface Line {
  id: string;
  words: Word[];
  /** Set when beats were guessed from previous lyrics and should be checked by the user. */
  review?: boolean;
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
  /**
   * Minimum song length in bars. The actual length also grows to fit all lyrics and
   * chords; this is only raised/lowered by explicit bar edits (add/insert/delete bars).
   */
  bars: number;
  /** Chord symbol per beat. */
  chords: Record<number, string>;
  /** Key changes per beat (international names, e.g. "G", "Bb", "F#m"); C until the first. */
  keys?: Record<number, string>;
  /** How chord symbols are read (default Swedish). */
  chordNames?: ChordNames;
  /** Last used playback tempo in beats per minute. */
  tempo?: number;
  /** The lyrics as pasted/typed by the user. */
  rawLyrics: string;
  /** The rawLyrics value that `stanzas` was generated from. */
  parsedFrom: string;
  stanzas: Stanza[];
  createdAt: string;
  updatedAt: string;
}
