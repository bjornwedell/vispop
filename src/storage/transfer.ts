import { newId } from '../model/id';
import type { Song } from '../model/types';
import { CURRENT_VERSION, migrateSongs } from './migrate';

export const EXPORT_FORMAT = 'vispop-songs';

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  songs: Song[];
}

export type ImportMode = 'replace' | 'copy';

export function createExport(songs: Song[]): ExportFile {
  return {
    format: EXPORT_FORMAT,
    version: CURRENT_VERSION,
    exportedAt: new Date().toISOString(),
    songs,
  };
}

export function exportFileName(songs: Song[], date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  if (songs.length === 1) {
    const slug = songs[0].title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return `${slug || 'song'}.vispop.json`;
  }
  return `vispop-songs-${day}.json`;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function looksLikeSong(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    isObject(value.timeSignature) &&
    Array.isArray(value.stanzas)
  );
}

/** Parses an exported file (any known version). Throws an Error with a readable message. */
export function parseImport(text: string): Song[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (!isObject(data) || data.format !== EXPORT_FORMAT || !Array.isArray(data.songs)) {
    throw new Error('The file is not a vispop song export.');
  }
  if (typeof data.version !== 'number') throw new Error('The file has no format version.');
  if (data.version > CURRENT_VERSION) {
    throw new Error('The file was exported by a newer version of vispop. Update this app first.');
  }
  if (!data.songs.every(looksLikeSong)) throw new Error('The file contains invalid songs.');
  const songs = migrateSongs(data.version, data.songs);
  if (!songs) throw new Error(`Unknown file version ${data.version}.`);
  return songs;
}

/**
 * Adds imported songs to the library. Songs whose id already exists are replaced in place
 * ('replace') or added as a copy with a new id ('copy'). Returns the ids of the imported songs.
 */
export function mergeSongs(
  library: Song[],
  imported: Song[],
  mode: ImportMode,
): { songs: Song[]; importedIds: string[] } {
  const songs = [...library];
  const importedIds: string[] = [];
  for (const song of imported) {
    const index = songs.findIndex((s) => s.id === song.id);
    if (index >= 0 && mode === 'replace') {
      songs[index] = song;
      importedIds.push(song.id);
    } else {
      const added = index < 0 ? song : { ...song, id: newId(), title: `${song.title} (imported)` };
      songs.push(added);
      importedIds.push(added.id);
    }
  }
  return { songs, importedIds };
}
