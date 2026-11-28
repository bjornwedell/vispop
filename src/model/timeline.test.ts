import { describe, expect, it } from 'vitest';
import { computeBeatLayout, computeTimeline } from './timeline';
import { songWith, sync, syllables } from './testUtils';

const positions = (lyrics: string, beats: (number | null)[]) =>
  computeTimeline(sync(songWith(lyrics), beats)).syllables.map((s) => [s.displayText, s.beat]);

describe('computeTimeline', () => {
  it('spreads off-beat syllables evenly between adjacent beats', () => {
    expect(positions('tusen, tusen', [0, null, 1, null])).toEqual([
      ['tu-', 0],
      ['sen,', 0.5],
      ['tu-', 1],
      ['sen', 1.5],
    ]);
  });

  it('puts word endings right after their beat and other syllables just before the next', () => {
    // "ljus" held, "och" is a pickup into "nu"; "le" finishes the word "jule".
    expect(positions('jule ljus och nu', [0, null, 1, null, 4])).toEqual([
      ['ju-', 0],
      ['le', 0.5],
      ['ljus', 1],
      ['och', 3.5],
      ['nu', 4],
    ]);
    expect(positions('sjunga nu', [0, null, 3])).toEqual([
      ['sjun-', 0],
      ['ga', 0.5],
      ['nu', 3],
    ]);
  });

  it('treats syllables before the first beat as pickups', () => {
    expect(positions('och nu', [null, 3])).toEqual([
      ['och', 2.5],
      ['nu', 3],
    ]);
  });

  it('marks line starts and lists chords by beat', () => {
    const song = { ...sync(songWith('a b\nc'), [0, 1, 2]), chords: { 4: 'G', 0: 'C' } };
    const timeline = computeTimeline(song);
    expect(timeline.syllables.map((s) => s.lineStart)).toEqual([true, false, true]);
    expect(timeline.chords).toEqual([
      { beat: 0, chord: 'C' },
      { beat: 4, chord: 'G' },
    ]);
    expect(timeline.totalBeats).toBe(8);
  });
});

describe('computeBeatLayout', () => {
  it('shows rests before pickups, owned by the next on-beat syllable', () => {
    const song = sync(songWith('ljus och nu'), [1, null, 4]);
    const [ljus, och, nu] = syllables(song);
    const layout = computeBeatLayout(song);
    expect(layout.get(ljus.id)?.position?.beat).toBe(1);
    expect(layout.get(ljus.id)?.restsAfter.map((r) => [r.beat, r.owner])).toEqual([
      [2, nu.id],
      [3, nu.id],
    ]);
    expect(layout.get(ljus.id)?.hasNextOnBeat).toBe(true);
    expect(layout.has(och.id)).toBe(false);
    // Rests until the end of bar 2 have no owner.
    expect(layout.get(nu.id)?.restsAfter.map((r) => [r.beat, r.owner])).toEqual([
      [5, undefined],
      [6, undefined],
      [7, undefined],
    ]);
  });

  it('shows rests at the start of the song before the first syllable', () => {
    const song = sync(songWith('och nu'), [null, 3]);
    const [och] = syllables(song);
    expect(computeBeatLayout(song).get(och.id)?.restsBefore.map((r) => r.beat)).toEqual([0, 1, 2]);
  });
});
