interface Voice {
  osc: OscillatorNode;
  gain: GainNode;
  start: number;
}

const NOTE_LEVEL = 0.12;

/** Chords are soft and decaying; the melody is brighter and sustained, to stand out. */
export type PlayerVoice = 'chord' | 'melody';
const VOICES: Record<PlayerVoice, { type: OscillatorType; level: number; sustain: number }> = {
  chord: { type: 'triangle', level: NOTE_LEVEL, sustain: 0.25 },
  melody: { type: 'sawtooth', level: 0.09, sustain: 0.6 },
};
const ATTACK = 0.008;
const RELEASE = 0.06;

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A simple Web Audio synth for pre-listening to chords and the melody. */
export class ChordPlayer {
  private ctx = new AudioContext();
  private out: AudioNode;
  private voices = new Set<Voice>();

  constructor() {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    const compressor = this.ctx.createDynamicsCompressor();
    filter.connect(compressor).connect(this.ctx.destination);
    this.out = filter;
  }

  /** Must be called from a user gesture, as browsers start audio suspended. */
  resume() {
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Plays the notes at `time` (a performance.now() timestamp; now if past), decaying over `durationMs`. */
  play(midi: number[], time: number, durationMs: number, voice: PlayerVoice = 'chord') {
    const { type, level, sustain } = VOICES[voice];
    const start = Math.max(this.ctx.currentTime, this.contextTime(time));
    const end = start + Math.max(0.1, durationMs / 1000);
    for (const note of midi) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency(note);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + ATTACK);
      gain.gain.exponentialRampToValueAtTime(level * sustain, end);
      gain.gain.linearRampToValueAtTime(0, end + RELEASE);
      osc.connect(gain).connect(this.out);
      const voice = { osc, gain, start };
      this.voices.add(voice);
      osc.onended = () => {
        gain.disconnect();
        this.voices.delete(voice);
      };
      osc.start(start);
      osc.stop(end + RELEASE);
    }
  }

  /** Drops scheduled notes and, unless `pendingOnly`, fades out the sounding ones. */
  stop(pendingOnly = false) {
    const now = this.ctx.currentTime;
    for (const voice of this.voices) {
      if (voice.start > now) {
        voice.osc.stop(now);
        voice.gain.disconnect();
        this.voices.delete(voice);
      } else if (!pendingOnly) {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0, now, 0.01);
        voice.osc.stop(now + RELEASE);
      }
    }
  }

  /**
   * The audio clock time that is heard at performance time `time`. currentTime advances in
   * coarse steps, so the output timestamp is used where available for even beats.
   */
  private contextTime(time: number): number {
    const stamp = this.ctx.getOutputTimestamp?.();
    if (stamp?.contextTime && stamp.performanceTime) {
      return stamp.contextTime + (time - stamp.performanceTime) / 1000;
    }
    return this.ctx.currentTime + (time - performance.now()) / 1000;
  }

  close() {
    this.ctx.close();
  }
}
