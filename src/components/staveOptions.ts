import { computeMelodyStaff } from '../model/music/melody';
import type { Interval } from '../model/music/notes';
import { computeStaff, type StaffPart } from '../model/music/noteTrack';
import { chordEvents, type EventStaff } from '../model/music/staffEvents';
import { TRANSPOSITIONS } from '../model/music/transposition';
import type { Song } from '../model/types';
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

/** What the treble staves of each chosen transposition show: the melody and/or the chords. */
export type PartId = 'melody' | 'chords';

export const PART_OPTIONS: { id: PartId; name: string; description: string }[] = [
  { id: 'melody', name: 'Melody', description: 'The melody: one note per syllable' },
  { id: 'chords', name: 'Chords', description: 'The chords as notes on every beat' },
];

const PARTS_KEY = 'vispop.staffParts';

export function loadParts(): PartId[] {
  try {
    const raw = localStorage.getItem(PARTS_KEY);
    if (raw) return JSON.parse(raw) as PartId[];
  } catch {
    // Fall through to the default.
  }
  return ['melody', 'chords'];
}

export const saveParts = (ids: PartId[]) => localStorage.setItem(PARTS_KEY, JSON.stringify(ids));

export interface ChosenStaff {
  /** Unique among the chosen staves. */
  id: string;
  legend: string;
  label: string;
  clef: Clef;
  compute: (song: Song) => EventStaff;
}

const melodyStaff = (option: StaveOption): ChosenStaff => ({
  id: `melody-${option.id}`,
  legend: option.id === 'C' ? 'Melody' : `Melody · ${option.legend}`,
  label: option.id === 'C' ? 'Melody' : `Melody ${option.label}`,
  clef: 'treble',
  compute: (song) => computeMelodyStaff(song, option.interval),
});

const chordStaff = (option: StaveOption): ChosenStaff => ({
  id: option.id,
  legend: option.legend,
  label: option.label,
  clef: option.clef,
  compute: (song) => {
    const staff = computeStaff(song, option.interval, option.part);
    return { events: chordEvents(staff.track, song.timeSignature.beatUnit), keyChanges: staff.keyChanges };
  },
});

/**
 * The staves to show, top to bottom: for each chosen transposition its melody staff and/or
 * its chord staff, then the bass.
 */
export function chooseStaves(staveIds: string[], parts: PartId[]): ChosenStaff[] {
  return STAVE_OPTIONS.filter((option) => staveIds.includes(option.id)).flatMap((option) => {
    if (option.part === 'bass') return [chordStaff(option)];
    return [
      ...(parts.includes('melody') ? [melodyStaff(option)] : []),
      ...(parts.includes('chords') ? [chordStaff(option)] : []),
    ];
  });
}
