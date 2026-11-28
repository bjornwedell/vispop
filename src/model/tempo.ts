export const MIN_BPM = 20;
export const MAX_BPM = 300;
export const DEFAULT_BPM = 100;

/** Taps further apart than this start a new tap sequence. */
export const TAP_RESET_MS = 2000;
const MAX_TAPS = 8;

export const clampBpm = (bpm: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));

/** Adds a tap (ms timestamp) to the sequence, starting over after a long pause. */
export function addTap(taps: number[], time: number): number[] {
  const last = taps[taps.length - 1];
  if (last === undefined || time - last > TAP_RESET_MS || time <= last) return [time];
  return [...taps, time].slice(-MAX_TAPS);
}

/** BPM from the average interval between taps, or undefined with fewer than two taps. */
export function bpmFromTaps(taps: number[]): number | undefined {
  if (taps.length < 2) return undefined;
  const average = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
  return clampBpm(60000 / average);
}
