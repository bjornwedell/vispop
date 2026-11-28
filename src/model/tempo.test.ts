import { describe, expect, it } from 'vitest';
import { addTap, bpmFromTaps } from './tempo';

describe('tap tempo', () => {
  it('needs two taps and averages the intervals', () => {
    let taps = addTap([], 1000);
    expect(bpmFromTaps(taps)).toBeUndefined();
    taps = addTap(taps, 1500);
    taps = addTap(taps, 2010);
    taps = addTap(taps, 2490);
    taps = addTap(taps, 3000);
    // average interval (3000 - 1000) / 4 = 500 ms
    expect(bpmFromTaps(taps)).toBe(120);
  });

  it('starts over after a long pause', () => {
    const taps = addTap([1000, 1500], 5000);
    expect(taps).toEqual([5000]);
  });

  it('keeps only the latest taps', () => {
    let taps: number[] = [];
    for (let t = 0; t < 20; t++) taps = addTap(taps, t * 1000 + 1);
    expect(taps).toHaveLength(8);
    expect(bpmFromTaps(taps)).toBe(60);
  });
});
