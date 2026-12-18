/**
 * 100% procedural Web Audio API sound engine for Vitazza Showroom.
 * Zero external audio assets (.mp3/.wav). Activates strictly after user gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private enabled = false;
  private unlocked = false;
  private lastHoverAt = 0;
  private lastImpactAt = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.55 : 0;
      this.masterGain.connect(this.ctx.destination);
      this.convolver = this.createImpulseReverb(this.ctx, 0.42, 2.8);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.28;
      this.convolver.connect(reverbGain);
      reverbGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended' && this.unlocked) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createImpulseReverb(ctx: AudioContext, duration: number, decay: number): ConvolverNode {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.unlocked = true;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(next ? 0.55 : 0, now, 0.05);
    this.setAmbience(next);
  }

  private setAmbience(active: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    if (active && !this.ambienceSource) {
      const len = ctx.sampleRate * 4;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.08;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start();
      this.ambienceSource = src;
      this.ambienceGain = gain;
    }

    if (this.ambienceGain) {
      const now = ctx.currentTime;
      this.ambienceGain.gain.cancelScheduledValues(now);
      this.ambienceGain.gain.setTargetAtTime(active ? 0.055 : 0.0001, now, 0.25);
    }
  }

  /** Subtle glassy hover tap (1800–2400 Hz, ~40 ms) */
  public playHover(): void {
    if (!this.enabled || !this.unlocked) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 90) return;
    this.lastHoverAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const baseFreq = 1850 + Math.random() * 520;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(baseFreq * 1.503, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.22;

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.05);
    harm.stop(now + 0.05);
  }

  /** Harmonic recycled-glass resonance click routed through procedural convolver */
  public playClick(): void {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const freqs = [1174.66, 1760.0, 2637.02];
    const gains = [0.09, 0.05, 0.025];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.996, now + 0.26);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gains[idx], now + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24 + idx * 0.04);

      osc.connect(env);
      env.connect(this.masterGain!);
      if (this.convolver) {
        env.connect(this.convolver);
      }
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  /** Velocity-scaled glass letter impact resonance for cannon-es footer */
  public playGlassImpact(impactSpeed: number): void {
    if (!this.enabled || !this.unlocked) return;
    const clamped = Math.min(Math.max(impactSpeed, 0.2), 12);
    if (clamped < 0.45) return;

    const nowMs = performance.now();
    if (nowMs - this.lastImpactAt < 38) return;
    this.lastImpactAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const intensity = Math.min(1, clamped / 8.5);
    const fundamental = 1320 + intensity * 780 + (Math.random() - 0.5) * 180;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(fundamental, now);
    osc2.frequency.setValueAtTime(fundamental * 2.756, now);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.16;

    const peak = 0.02 + intensity * 0.11;
    const dur = 0.07 + intensity * 0.16;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    env.connect(this.masterGain);
    if (this.convolver) {
      env.connect(this.convolver);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  public dispose(): void {
    try {
      this.ambienceSource?.stop();
    } catch {
      // ignore if already stopped
    }
    this.ambienceSource = null;
    this.ambienceGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.convolver = null;
  }
}

export const soundEngine = new SoundEngine();
