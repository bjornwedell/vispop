import { describe, expect, it } from 'vitest';
import { createSong } from '../model/song';
import { createExport, exportFileName, mergeSongs, parseImport } from './transfer';

const song = (title: string) => ({ ...createSong(title), chords: { 0: 'C' } });

describe('export / import', () => {
  it('round-trips songs through the export file', () => {
    const songs = [song('Nu tändas'), song('Vinter')];
    expect(parseImport(JSON.stringify(createExport(songs)))).toEqual(songs);
  });

  it('migrates songs exported by an older version', () => {
    const { bars: _bars, chords: _chords, ...old } = createSong('Old');
    const file = { format: 'vispop-songs', version: 2, songs: [old] };
    const [migrated] = parseImport(JSON.stringify(file));
    expect(migrated).toMatchObject({ title: 'Old', bars: 0, chords: {} });
  });

  it.each([
    ['not json', 'not valid JSON'],
    ['{"songs": []}', 'not a vispop song export'],
    ['{"format": "vispop-songs", "version": 99, "songs": []}', 'newer version'],
    ['{"format": "vispop-songs", "version": 3, "songs": [{"id": 1}]}', 'invalid songs'],
  ])('rejects %s', (text, message) => {
    expect(() => parseImport(text)).toThrow(message);
  });

  it('names the file after a single song, or by date for several', () => {
    expect(exportFileName([song('Nu tändas tusen!')])).toBe('nu-tandas-tusen.vispop.json');
    expect(exportFileName([song('a'), song('b')], new Date('2026-11-28T12:00:00Z'))).toBe(
      'vispop-songs-2026-11-28.json',
    );
  });
});

describe('mergeSongs', () => {
  const existing = song('Existing');
  const updated = { ...existing, title: 'Existing v2' };
  const fresh = song('Fresh');

  it('replaces songs with the same id and appends new ones', () => {
    expect(mergeSongs([existing], [updated, fresh], 'replace')).toEqual({
      songs: [updated, fresh],
      importedIds: [existing.id, fresh.id],
    });
  });

  it('keeps both when importing as copies', () => {
    const { songs, importedIds } = mergeSongs([existing], [updated], 'copy');
    expect(songs).toHaveLength(2);
    expect(songs[0]).toBe(existing);
    expect(songs[1]).toMatchObject({ title: 'Existing v2 (imported)', chords: { 0: 'C' } });
    expect(songs[1].id).not.toBe(existing.id);
    expect(importedIds).toEqual([songs[1].id]);
  });
});
