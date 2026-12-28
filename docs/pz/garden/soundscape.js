/**
 * Pure Web Audio API ambient soundscape (zero external audio files, muted by default).
 * Crossfades smoothly between:
 *   - Day ("Sulla carta"): airy crystalline harmonic triad + soft breeze
 *   - Night ("Di fatto"): warm deep contemplative drone
 * Plus delicate blown-glass pentatonic chimes on user interaction.
 */

export function computeSoundMix({ dayFactor = 0, inFocus = false } = {}) {
  const d = Math.max(0, Math.min(1, Number(dayFactor) || 0));
  const n = 1.0 - d;
  return {
    dayPad: d * (inFocus ? 0.14 : 0.18),
    breeze: d * 0.06 + n * 0.025,
    nightDrone: n * (inFocus ? 0.22 : 0.16),
  };
}

export class GardenSoundscape {
  constructor({ onStateChange = null } = {}) {
    this.muted = true;
    this.initialized = false;
    this.ctx = null;
    this.nodes = null;
    this.onStateChange = onStateChange;
    this.lastMix = computeSoundMix({ dayFactor: 0, inFocus: false });
  }

  _buildPinkNoise(ctx, seconds = 3) {
    const sr = ctx.sampleRate || 44100;
    const len = Math.max(1, Math.floor(sr * seconds));
    const buf = ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      b3 = 0.840 * b3 + w * 0.095;
      ch[i] = (b0 + b1 + b2 + b3 + w * 0.06) * 0.35;
    }
    return buf;
  }

  _ensureGraph() {
    if (this.initialized || typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Day airy crystalline triad (C4, G4, D5)
    const dayGain = ctx.createGain();
    dayGain.gain.value = 0.0;
    const dayFilter = ctx.createBiquadFilter();
    dayFilter.type = "lowpass";
    dayFilter.frequency.value = 780;
    dayFilter.connect(dayGain);
    dayGain.connect(master);

    const dayOscs = [261.63, 392.0, 587.33].map((freq, idx) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.42 : idx === 1 ? 0.32 : 0.16;
      o.connect(g);
      g.connect(dayFilter);
      o.start();
      return o;
    });

    // Night warm contemplative drone (C2, G2, D3)
    const nightGain = ctx.createGain();
    nightGain.gain.value = 0.0;
    const nightFilter = ctx.createBiquadFilter();
    nightFilter.type = "lowpass";
    nightFilter.frequency.value = 260;
    nightFilter.connect(nightGain);
    nightGain.connect(master);

    const nightOscs = [65.41, 98.0, 146.83].map((freq, idx) => {
      const o = ctx.createOscillator();
      o.type = idx === 2 ? "triangle" : "sine";
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.55 : idx === 1 ? 0.35 : 0.14;
      o.connect(g);
      g.connect(nightFilter);
      o.start();
      return o;
    });

    // Soft filtered wind breeze
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = this._buildPinkNoise(ctx, 3);
    breezeSrc.loop = true;
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = "bandpass";
    breezeFilter.frequency.value = 540;
    breezeFilter.Q.value = 1.6;
    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.0;
    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(master);
    breezeSrc.start();

    this.ctx = ctx;
    this.nodes = { master, dayGain, nightGain, breezeGain, dayOscs, nightOscs, breezeSrc };
    this.initialized = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) {
      this._ensureGraph();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }
    if (this.nodes && this.ctx) {
      const now = this.ctx.currentTime;
      this.nodes.master.gain.cancelScheduledValues(now);
      this.nodes.master.gain.setTargetAtTime(this.muted ? 0.0 : 0.42, now, 0.25);
    }
    if (typeof this.onStateChange === "function") {
      this.onStateChange({ muted: this.muted, initialized: this.initialized });
    }
    return this.muted;
  }

  update({ dayFactor = 0, inFocus = false } = {}) {
    this.lastMix = computeSoundMix({ dayFactor, inFocus });
    if (this.muted || !this.nodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.nodes.dayGain.gain.setTargetAtTime(this.lastMix.dayPad, now, 0.35);
    this.nodes.nightGain.gain.setTargetAtTime(this.lastMix.nightDrone, now, 0.35);
    this.nodes.breezeGain.gain.setTargetAtTime(this.lastMix.breeze, now, 0.35);
  }

  playChime(kind = "select") {
    if (this.muted || !this.ctx || !this.nodes) return;
    const now = this.ctx.currentTime;
    const freqMap = {
      day: 587.33,
      night: 293.66,
      law: 523.25,
      apertura: 659.25,
      frattura: 329.63,
      select: 440.0,
    };
    const freq = freqMap[kind] || 440.0;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    osc.connect(env);
    env.connect(this.nodes.master);
    osc.start(now);
    osc.stop(now + 0.95);
  }
}
