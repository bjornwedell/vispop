import { beatPosition } from './beats';
import { syllablesInContext } from './song';
import type { Song } from './types';

/** One beat of the song and what is sung on it. */
export interface BeatSlot {
  /** Stable reference used as chord storage key (follows the lyrics, not the beat number). */
  ref: string;
  beat: number;
  bar: number;
  beatInBar: number;
  /** True for an on-beat syllable, false for an empty beat. */
  onBeat: boolean;
  /** The on-beat syllable plus any off-beat syllables until the next beat. */
  lyrics: string;
}

/** Chords copied from whole bars; '' means no chord on that beat. */
export interface ChordClipboard {
  bars: string[][];
}

const joinLyrics = (a: string, b: string) => {
  if (!a) return b;
  if (!b) return a;
  return a.endsWith('-') ? a + b : `${a} ${b}`;
};

export function computeBeatSlots(song: Song): BeatSlot[] {
  const slots: BeatSlot[] = [];
  let leading = '';
  const push = (ref: string, onBeat: boolean, lyrics: string) => {
    const position = beatPosition(slots.length, song.timeSignature);
    slots.push({ ref, ...position, onBeat, lyrics });
  };
  const appendLyrics = (text: string) => {
    const last = slots[slots.length - 1];
    if (last) last.lyrics = joinLyrics(last.lyrics, text);
    else leading = joinLyrics(leading, text);
  };

  for (const { syllable, displayText } of syllablesInContext(song)) {
    for (let i = 0; i < (syllable.emptyBeatsBefore ?? 0); i++) push(`${syllable.id}<${i}`, false, '');
    if (syllable.onBeat) push(syllable.id, true, displayText);
    else appendLyrics(displayText);
    for (let i = 0; i < (syllable.emptyBeatsAfter ?? 0); i++) push(`${syllable.id}>${i}`, false, '');
  }
  if (leading && slots[0]) slots[0].lyrics = joinLyrics(leading, slots[0].lyrics);
  return slots;
}

const CHORD_PATTERN =
  /^(?:N\.?C\.?|[A-H][#b♯♭]?[a-zA-Z0-9#♯♭+°ø()\-]*(?:\/[A-H][#b♯♭]?)?)$/;

/** Accepts common chord symbols: C, Am, D#m7, Bb, Hm, Gsus4, C/E, Cmaj7(#11), N.C. */
export function isValidChord(chord: string): boolean {
  return CHORD_PATTERN.test(chord.trim());
}

/** Applies chord changes by slot ref ('' clears) and drops chords whose beat no longer exists. */
function updateChords(song: Song, slots: BeatSlot[], changes: Map<string, string>): Song {
  const chords: Record<string, string> = {};
  for (const slot of slots) {
    const chord = changes.has(slot.ref) ? changes.get(slot.ref) : song.chords?.[slot.ref];
    if (chord) chords[slot.ref] = chord;
  }
  return { ...song, chords };
}

export function setChord(song: Song, slots: BeatSlot[], ref: string, chord: string): Song {
  return updateChords(song, slots, new Map([[ref, chord.trim()]]));
}

const slotsInBars = (slots: BeatSlot[], fromBar: number, toBar: number) =>
  slots.filter((s) => s.bar >= fromBar && s.bar <= toBar);

export function copyBars(
  song: Song,
  slots: BeatSlot[],
  fromBar: number,
  toBar: number,
): ChordClipboard {
  const perBar = Math.max(1, song.timeSignature.beatsPerBar);
  const bars = Array.from({ length: toBar - fromBar + 1 }, () => Array<string>(perBar).fill(''));
  for (const slot of slotsInBars(slots, fromBar, toBar)) {
    bars[slot.bar - fromBar][slot.beatInBar] = song.chords?.[slot.ref] ?? '';
  }
  return { bars };
}

/** Replaces the chords of the bars starting at `targetBar`; beats past the song end are skipped. */
export function pasteBars(
  song: Song,
  slots: BeatSlot[],
  clipboard: ChordClipboard,
  targetBar: number,
): Song {
  const changes = new Map<string, string>();
  const lastBar = targetBar + clipboard.bars.length - 1;
  for (const slot of slotsInBars(slots, targetBar, lastBar)) {
    changes.set(slot.ref, clipboard.bars[slot.bar - targetBar][slot.beatInBar] ?? '');
  }
  return updateChords(song, slots, changes);
}

export function clearBars(song: Song, slots: BeatSlot[], fromBar: number, toBar: number): Song {
  const changes = new Map(slotsInBars(slots, fromBar, toBar).map((s) => [s.ref, '']));
  return updateChords(song, slots, changes);
}
