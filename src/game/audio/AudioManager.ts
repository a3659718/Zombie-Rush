/**
 * Procedural Web Audio: every sound is synthesized at runtime (no external/copyrighted samples).
 * Concurrency is limited per sound so hundreds of simultaneous kills don't stack into noise.
 */
export type SfxName =
  | 'shoot'
  | 'hit'
  | 'kill'
  | 'xp'
  | 'levelup'
  | 'evolve'
  | 'bossWarning'
  | 'bossDefeat'
  | 'victory'
  | 'defeat'
  | 'hurt'
  | 'pickup'
  | 'explosion'
  | 'skill'
  | 'click'
  | 'zap'
  | 'telegraph';

interface SfxDef {
  type: OscillatorType | 'noise';
  f0: number;
  f1: number;
  dur: number;
  vol: number;
  minGap: number; // seconds between plays of the same sound
}

const SFX: Record<SfxName, SfxDef> = {
  shoot: { type: 'square', f0: 880, f1: 440, dur: 0.05, vol: 0.05, minGap: 0.06 },
  hit: { type: 'triangle', f0: 300, f1: 120, dur: 0.05, vol: 0.06, minGap: 0.05 },
  kill: { type: 'noise', f0: 900, f1: 200, dur: 0.08, vol: 0.08, minGap: 0.06 },
  xp: { type: 'sine', f0: 1200, f1: 1800, dur: 0.06, vol: 0.05, minGap: 0.05 },
  levelup: { type: 'triangle', f0: 523, f1: 1046, dur: 0.35, vol: 0.18, minGap: 0.2 },
  evolve: { type: 'sawtooth', f0: 220, f1: 1760, dur: 0.9, vol: 0.18, minGap: 0.5 },
  bossWarning: { type: 'sawtooth', f0: 110, f1: 90, dur: 1.2, vol: 0.2, minGap: 1 },
  bossDefeat: { type: 'noise', f0: 600, f1: 60, dur: 1.2, vol: 0.3, minGap: 1 },
  victory: { type: 'triangle', f0: 523, f1: 1568, dur: 1.0, vol: 0.2, minGap: 1 },
  defeat: { type: 'sawtooth', f0: 330, f1: 82, dur: 1.0, vol: 0.18, minGap: 1 },
  hurt: { type: 'square', f0: 220, f1: 110, dur: 0.12, vol: 0.12, minGap: 0.12 },
  pickup: { type: 'sine', f0: 660, f1: 1320, dur: 0.15, vol: 0.12, minGap: 0.1 },
  explosion: { type: 'noise', f0: 400, f1: 50, dur: 0.35, vol: 0.18, minGap: 0.08 },
  skill: { type: 'sawtooth', f0: 300, f1: 900, dur: 0.25, vol: 0.14, minGap: 0.2 },
  click: { type: 'sine', f0: 700, f1: 900, dur: 0.05, vol: 0.08, minGap: 0.03 },
  zap: { type: 'square', f0: 1600, f1: 200, dur: 0.12, vol: 0.06, minGap: 0.08 },
  telegraph: { type: 'triangle', f0: 880, f1: 880, dur: 0.18, vol: 0.12, minGap: 0.3 },
};

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<SfxName, number>();
  private active = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicRoot = 0;
  private nextNoteTime = 0;
  musicVolume = 0.5;
  sfxVolume = 0.7;
  muted = false;
  intensity = 0; // 0..1 drives music density

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.master);
      this.musicGain.connect(this.master);
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume();
  }

  applyVolumes(): void {
    if (!this.master || !this.sfxGain || !this.musicGain) return;
    this.master.gain.value = this.muted ? 0 : 1;
    this.sfxGain.gain.value = this.sfxVolume;
    this.musicGain.gain.value = this.musicVolume * 0.35;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyVolumes();
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  /** iOS Safari uses the non-standard 'interrupted' state after calls / app switches. */
  resume(): void {
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume();
  }

  play(name: SfxName, pitch = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || this.muted || ctx.state !== 'running') return;
    const def = SFX[name];
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < def.minGap) return;
    if (this.active > 14) return; // global voice cap
    this.last.set(name, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(def.vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + def.dur);
    g.connect(this.sfxGain);
    let src: AudioScheduledSourceNode;
    if (def.type === 'noise') {
      const b = ctx.createBufferSource();
      b.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(def.f0 * pitch, now);
      f.frequency.exponentialRampToValueAtTime(Math.max(30, def.f1 * pitch), now + def.dur);
      b.connect(f);
      f.connect(g);
      src = b;
    } else {
      const o = ctx.createOscillator();
      o.type = def.type;
      o.frequency.setValueAtTime(def.f0 * pitch, now);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, def.f1 * pitch), now + def.dur);
      o.connect(g);
      src = o;
    }
    this.active++;
    src.onended = () => {
      this.active--;
      g.disconnect();
    };
    src.start(now);
    src.stop(now + def.dur + 0.02);
  }

  /** Simple procedural chiptune loop (bass + arpeggio), scheduled ahead with a lookahead timer. */
  startMusic(root = 0): void {
    this.musicRoot = root;
    if (!this.ctx || this.musicTimer !== null) return;
    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 60);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;
    const stepDur = 0.15 - this.intensity * 0.03;
    const prog = [0, 0, -4, -4, -2, -2, -5, -5]; // i - vi - vii - v style minor loop
    const arp = [0, 3, 7, 12, 7, 3];
    while (this.nextNoteTime < ctx.currentTime + 0.25) {
      const bar = Math.floor(this.musicStep / 8) % prog.length;
      const root = 45 + this.musicRoot + prog[bar];
      const t = this.nextNoteTime;
      if (this.musicStep % 2 === 0) this.note(root - 12, t, stepDur * 1.8, 'triangle', 0.5);
      if (this.intensity > 0.15 || this.musicStep % 2 === 1)
        this.note(root + 12 + arp[this.musicStep % arp.length], t, stepDur * 0.9, 'square', 0.12);
      if (this.intensity > 0.5 && this.musicStep % 4 === 0) this.hat(t);
      this.nextNoteTime += stepDur;
      this.musicStep++;
    }
  }

  private note(midi: number, t: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.musicGain!);
    o.start(t);
    o.stop(t + dur + 0.02);
    o.onended = () => g.disconnect();
  }

  private hat(t: number): void {
    const ctx = this.ctx!;
    const b = ctx.createBufferSource();
    b.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    b.connect(f);
    f.connect(g);
    g.connect(this.musicGain!);
    b.start(t);
    b.stop(t + 0.06);
    b.onended = () => g.disconnect();
  }

  dispose(): void {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const audio = new AudioManager();
