import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Song } from '../model/types';
import styles from './TransferDialogs.module.css';

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className={styles.dialog} onClose={onClose}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </dialog>
  );
}

function SongChecklist({
  songs,
  selected,
  onChange,
  note,
}: {
  songs: Song[];
  selected: Set<string>;
  onChange: (selected: Set<string>) => void;
  note?: (song: Song) => string | undefined;
}) {
  const allSelected = songs.length > 0 && songs.every((s) => selected.has(s.id));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  return (
    <div className={styles.checklist}>
      <label className={`${styles.row} ${styles.all}`}>
        <input
          type="checkbox"
          checked={allSelected}
          onChange={() => onChange(allSelected ? new Set() : new Set(songs.map((s) => s.id)))}
        />
        All songs ({songs.length})
      </label>
      <ul className={styles.list}>
        {songs.map((song) => (
          <li key={song.id}>
            <label className={styles.row}>
              <input
                type="checkbox"
                checked={selected.has(song.id)}
                onChange={() => toggle(song.id)}
              />
              <span className={styles.songTitle}>{song.title.trim() || 'Untitled song'}</span>
              {note?.(song) && <span className={styles.note}>{note(song)}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ExportProps {
  songs: Song[];
  initialSelected: Set<string>;
  onExport: (songs: Song[]) => void;
  onClose: () => void;
}

export function ExportDialog({ songs, initialSelected, onExport, onClose }: ExportProps) {
  const [selected, setSelected] = useState(initialSelected);
  const chosen = songs.filter((s) => selected.has(s.id));
  return (
    <Modal title="Export songs" onClose={onClose}>
      <p className={styles.help}>
        Choose the songs to save to a file. Import the file in another browser to copy them there.
      </p>
      <SongChecklist songs={songs} selected={selected} onChange={setSelected} />
      <div className={styles.actions}>
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button primary"
          disabled={chosen.length === 0}
          onClick={() => onExport(chosen)}
        >
          Export {chosen.length} song{chosen.length === 1 ? '' : 's'}
        </button>
      </div>
    </Modal>
  );
}

interface ImportProps {
  fileName: string;
  songs: Song[];
  existingIds: Set<string>;
  onImport: (songs: Song[], mode: 'replace' | 'copy') => void;
  onClose: () => void;
}

export function ImportDialog({ fileName, songs, existingIds, onImport, onClose }: ImportProps) {
  const [selected, setSelected] = useState(() => new Set(songs.map((s) => s.id)));
  const [mode, setMode] = useState<'replace' | 'copy'>('replace');
  const chosen = songs.filter((s) => selected.has(s.id));
  const conflicts = chosen.filter((s) => existingIds.has(s.id)).length;
  return (
    <Modal title="Import songs" onClose={onClose}>
      <p className={styles.help}>
        Songs in <b>{fileName}</b>:
      </p>
      <SongChecklist
        songs={songs}
        selected={selected}
        onChange={setSelected}
        note={(song) => (existingIds.has(song.id) ? 'already here' : undefined)}
      />
      {conflicts > 0 && (
        <fieldset className={styles.conflicts}>
          <legend>
            {conflicts} song{conflicts === 1 ? ' is' : 's are'} already here
          </legend>
          <label className={styles.row}>
            <input
              type="radio"
              name="import-mode"
              checked={mode === 'replace'}
              onChange={() => setMode('replace')}
            />
            Replace with the imported version
          </label>
          <label className={styles.row}>
            <input
              type="radio"
              name="import-mode"
              checked={mode === 'copy'}
              onChange={() => setMode('copy')}
            />
            Keep both (import as a copy)
          </label>
        </fieldset>
      )}
      <div className={styles.actions}>
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button primary"
          disabled={chosen.length === 0}
          onClick={() => onImport(chosen, mode)}
        >
          Import {chosen.length} song{chosen.length === 1 ? '' : 's'}
        </button>
      </div>
    </Modal>
  );
}
