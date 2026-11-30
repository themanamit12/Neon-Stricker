// Procedural Web Audio API Sound Engine for Neon Striker
// Zero external audio assets required; unlocks cleanly on first user gesture.

class NeonAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.45;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _ready() {
    if (this.muted) return false;
    if (!this.ctx) this.unlock();
    return Boolean(this.ctx && this.master);
  }

  playPaddleHit(speedRatio = 0.5, isHyper = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0.1, Math.min(1.5, speedRatio));

    // Crisp mallet click + resonant synth transient
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isHyper ? 'sawtooth' : 'triangle';
    const baseFreq = isHyper ? 420 : 220 + clamped * 260;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + (isHyper ? 0.14 : 0.09));

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(Math.min(0.65, 0.22 + clamped * 0.38), t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isHyper ? 0.16 : 0.1));

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.17);

    if (isHyper) {
      // High-energy harmonic shimmer
      const shimmer = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(880, t);
      shimmer.frequency.exponentialRampToValueAtTime(1760, t + 0.12);
      sGain.gain.setValueAtTime(0.22, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      shimmer.connect(sGain);
      sGain.connect(this.master);
      shimmer.start(t);
      shimmer.stop(t + 0.15);
    }
  }

  playWallHit(speedRatio = 0.4) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0.08, Math.min(1.2, speedRatio));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170 + clamped * 140, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.075);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.12 + clamped * 0.22, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  playGoal(isPlayerOneGoal = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Sub-bass impact drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.55);
    subGain.gain.setValueAtTime(0.65, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(t);
    sub.stop(t + 0.62);

    // Dual-oscillator arena synth horn chord
    const notes = isPlayerOneGoal ? [261.63, 329.63, 392.0, 523.25] : [220.0, 261.63, 329.63, 440.0];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + idx * 0.035);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(420, t + 0.65);

      gain.gain.setValueAtTime(0.001, t + idx * 0.035);
      gain.gain.linearRampToValueAtTime(0.12, t + idx * 0.035 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t + idx * 0.035);
      osc.stop(t + 0.75);
    });
  }

  playCountdown(go = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(go ? 880 : 440, t);
    if (go) osc.frequency.exponentialRampToValueAtTime(1320, t + 0.14);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(go ? 0.3 : 0.18, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (go ? 0.22 : 0.12));

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  playPowerup() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.045);
      gain.gain.setValueAtTime(0.15, t + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.16);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.18);
    });
  }

  playClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.04);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.05);
  }
}

window.NeonAudio = NeonAudio;
