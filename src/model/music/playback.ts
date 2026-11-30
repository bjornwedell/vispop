import type { Song } from '../types';
import { computeStaff } from './noteTrack';

export interface BeatSound {
  beat: number;
  /** MIDI note numbers, lowest first. */
  midi: number[];
}

/**
 * The concert-pitch notes to sound on every beat for pre-listening: the chord voicing with
 * its bass note (the root, or the bass of a slash chord) doubled in the octave below.
 */
export function computePlaybackTrack(song: Song): BeatSound[] {
  const bass = new Map(
    computeStaff(song, [0, 0], 'bass').track.map(({ beat, notes }) => [beat, notes[0].midi % 12]),
  );
  return computeStaff(song).track.map(({ beat, notes }) => {
    const midi = notes.map((n) => n.midi);
    const pc = bass.get(beat) ?? midi[0] % 12;
    const below = ((((midi[0] - pc) % 12) + 12) % 12) || 12;
    return { beat, midi: [midi[0] - below, ...midi] };
  });
}
