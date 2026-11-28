import { computeBeatSlots } from './chords';
import { syllablesInContext } from './song';
import type { Song } from './types';

export interface TimelineSyllable {
  id: string;
  /** Syllable text with a trailing hyphen when the word continues. */
  displayText: string;
  /** Position in beats. On-beat syllables get whole beats; off-beat ones lie in between. */
  beat: number;
  onBeat: boolean;
  lineStart: boolean;
}

export interface TimelineChord {
  beat: number;
  chord: string;
}

export interface Timeline {
  syllables: TimelineSyllable[];
  chords: TimelineChord[];
  totalBeats: number;
}

/**
 * Places every syllable on a continuous beat axis. Off-beat syllables between two beats
 * are spread evenly between them (k syllables after beat n land at n + i/(k+1)).
 */
export function computeTimeline(song: Song): Timeline {
  const syllables: TimelineSyllable[] = [];
  let nextBeat = 0;
  let pending: TimelineSyllable[] = [];

  const flush = () => {
    pending.forEach((s, i) => {
      s.beat = nextBeat - 1 + (i + 1) / (pending.length + 1);
    });
    pending = [];
  };

  for (const { syllable, displayText, lineStart } of syllablesInContext(song)) {
    const item: TimelineSyllable = {
      id: syllable.id,
      displayText,
      beat: 0,
      onBeat: Boolean(syllable.onBeat),
      lineStart,
    };
    syllables.push(item);

    if (syllable.emptyBeatsBefore) {
      flush();
      nextBeat += syllable.emptyBeatsBefore;
    }
    if (syllable.onBeat) {
      flush();
      item.beat = nextBeat;
      nextBeat += 1;
    } else {
      pending.push(item);
    }
    if (syllable.emptyBeatsAfter) {
      flush();
      nextBeat += syllable.emptyBeatsAfter;
    }
  }
  flush();

  const chords = computeBeatSlots(song).flatMap((slot) => {
    const chord = song.chords?.[slot.ref];
    return chord ? [{ beat: slot.beat, chord }] : [];
  });

  return { syllables, chords, totalBeats: nextBeat };
}
