import { describe, expect, it } from 'vitest';
import {
  clearBars,
  computeBeatSlots,
  copyBars,
  isValidChord,
  pasteBars,
  setChord,
} from './chords';
import { allSyllables, applyLyrics, changeEmptyBeats, createSong, toggleBeat } from './song';
import { computeTimeline } from './timeline';
import type { Song } from './types';

/** 2/4 song where every syllable is on a beat: 3 bars of "a b". */
function song(): Song {
  let s = applyLyrics({
    ...createSong(),
    rawLyrics: 'a b c d e f',
    timeSignature: { beatsPerBar: 2, beatUnit: 4 },
  });
  for (const syl of [...allSyllables(s)]) s = toggleBeat(s, syl.id);
  return s;
}

const chordsByBeat = (s: Song) => computeBeatSlots(s).map((slot) => s.chords?.[slot.ref] ?? '');

describe('computeBeatSlots', () => {
  it('lists every beat with its lyrics, including empty beats and off-beat syllables', () => {
    let s = applyLyrics({ ...createSong(), rawLyrics: 'och ljus tändas' });
    const [och, ljus, tän] = [...allSyllables(s)];
    s = toggleBeat(s, ljus.id);
    s = toggleBeat(s, tän.id);
    s = changeEmptyBeats(s, och.id, 'before', 1);
    s = changeEmptyBeats(s, ljus.id, 'after', 1);
    expect(computeBeatSlots(s).map((slot) => [slot.beat, slot.onBeat, slot.lyrics])).toEqual([
      [0, false, 'och'],
      [1, true, 'ljus'],
      [2, false, ''],
      [3, true, 'tän-das'],
    ]);
  });
});

describe('isValidChord', () => {
  it.each(['C', 'Am', 'D#m7', 'Bb', 'Hm', 'Gsus4', 'C/E', 'Cmaj7(#11)', 'F#m7b5', 'N.C.'])(
    'accepts %s',
    (chord) => expect(isValidChord(chord)).toBe(true),
  );
  it.each(['', 'X', 'c', 'C D', 'C/x'])('rejects "%s"', (chord) =>
    expect(isValidChord(chord)).toBe(false),
  );
});

describe('chord editing', () => {
  it('keeps a chord on its syllable when beats are inserted before it', () => {
    let s = song();
    const slots = computeBeatSlots(s);
    s = setChord(s, slots, slots[2].ref, 'G');
    const first = [...allSyllables(s)][0];
    s = changeEmptyBeats(s, first.id, 'before', 1);
    expect(chordsByBeat(s)).toEqual(['', '', '', 'G', '', '', '']);
  });

  it('copies bars and pastes them over other bars, replacing their chords', () => {
    let s = song();
    let slots = computeBeatSlots(s);
    s = setChord(s, slots, slots[0].ref, 'C');
    s = setChord(s, slots, slots[1].ref, 'Am');
    s = setChord(s, slots, slots[5].ref, 'F');
    const clipboard = copyBars(s, slots, 0, 0);
    expect(clipboard).toEqual({ bars: [['C', 'Am']] });

    slots = computeBeatSlots(s);
    s = pasteBars(s, slots, clipboard, 2);
    expect(chordsByBeat(s)).toEqual(['C', 'Am', '', '', 'C', 'Am']);
  });

  it('skips pasted beats past the end of the song', () => {
    let s = song();
    const slots = computeBeatSlots(s);
    s = pasteBars(s, slots, { bars: [['D', ''], ['E', 'E7']] }, 2);
    expect(chordsByBeat(s)).toEqual(['', '', '', '', 'D', '']);
  });

  it('clears the chords of a bar range', () => {
    let s = song();
    const slots = computeBeatSlots(s);
    for (const slot of slots) s = setChord(s, slots, slot.ref, 'C');
    s = clearBars(s, slots, 1, 2);
    expect(chordsByBeat(s)).toEqual(['C', 'C', '', '', '', '']);
  });

  it('exposes chords on the play timeline', () => {
    let s = song();
    const slots = computeBeatSlots(s);
    s = setChord(s, slots, slots[3].ref, 'Dm');
    expect(computeTimeline(s).chords).toEqual([{ beat: 3, chord: 'Dm' }]);
  });
});
