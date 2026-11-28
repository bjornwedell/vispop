import type { TimeSignature } from '../model/types';
import styles from './SongEditor.module.css';

const PRESETS: TimeSignature[] = [
  { beatsPerBar: 2, beatUnit: 4 },
  { beatsPerBar: 3, beatUnit: 4 },
  { beatsPerBar: 4, beatUnit: 4 },
  { beatsPerBar: 6, beatUnit: 8 },
  { beatsPerBar: 12, beatUnit: 8 },
];

const BEAT_UNITS = [1, 2, 4, 8, 16];

interface Props {
  value: TimeSignature;
  onChange: (value: TimeSignature) => void;
}

export function TimeSignatureInput({ value, onChange }: Props) {
  return (
    <div className={styles.field}>
      <span className={styles.label}>Time signature</span>
      <div className={styles.timeSignature}>
        <input
          className={`input ${styles.beatsPerBar}`}
          type="number"
          min={1}
          max={32}
          aria-label="Beats per bar"
          value={value.beatsPerBar}
          onChange={(e) => {
            const beatsPerBar = Math.round(Number(e.target.value));
            if (beatsPerBar >= 1 && beatsPerBar <= 32) onChange({ ...value, beatsPerBar });
          }}
        />
        <span>/</span>
        <select
          className="input"
          aria-label="Beat unit"
          value={value.beatUnit}
          onChange={(e) => onChange({ ...value, beatUnit: Number(e.target.value) })}
        >
          {BEAT_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
        <div className={styles.presets}>
          {PRESETS.map((preset) => {
            const active =
              preset.beatsPerBar === value.beatsPerBar && preset.beatUnit === value.beatUnit;
            return (
              <button
                key={`${preset.beatsPerBar}/${preset.beatUnit}`}
                type="button"
                className={`${styles.preset} ${active ? styles.presetActive : ''}`}
                onClick={() => onChange(preset)}
              >
                {preset.beatsPerBar}/{preset.beatUnit}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
