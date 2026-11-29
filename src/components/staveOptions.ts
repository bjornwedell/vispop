import type { Interval } from '../model/music/notes';
import type { StaffPart } from '../model/music/noteTrack';
import { TRANSPOSITIONS } from '../model/music/transposition';
import type { Clef } from './staffGeometry';

export interface StaveOption {
  id: string;
  name: string;
  description: string;
  /** Shown above the staff in play mode. */
  legend: string;
  /** Shown left of the staff on the printed score. */
  label: string;
  interval: Interval;
  part: StaffPart;
  clef: Clef;
}

export const STAVE_OPTIONS: StaveOption[] = [
  ...TRANSPOSITIONS.map((t) => ({
    ...t,
    legend: t.id === 'C' ? 'Concert' : `Written ${t.name}`,
    label: t.id === 'C' ? 'Concert' : `in ${t.name}`,
    part: 'chords' as const,
    clef: 'treble' as const,
  })),
  {
    id: 'bass',
    name: 'Bass',
    description: 'Bass clef with only the bass note: the root, or the bass of a slash chord',
    legend: 'Bass',
    label: 'Bass',
    interval: [0, 0],
    part: 'bass',
    clef: 'bass',
  },
];

const STAVES_KEY = 'vispop.staves';

/** The staves chosen in play mode. */
export function loadStaves(): string[] {
  try {
    const raw = localStorage.getItem(STAVES_KEY);
    if (raw) return JSON.parse(raw) as string[];
  } catch {
    // Fall through to the default.
  }
  // Earlier versions had a single on/off setting for the concert staff.
  return localStorage.getItem('vispop.showNotes') === 'false' ? [] : ['C'];
}

export const saveStaves = (ids: string[]) => localStorage.setItem(STAVES_KEY, JSON.stringify(ids));
