// All sound is synthesised with WebAudio: engine hum, item chimes, drift
// charge rising in pitch, boost whoosh and a little finish fanfare.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  setEngine(speedRatio, boosting, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 62 + speedRatio * 190 + (boosting ? 55 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    const gain = racing && !this.muted ? 0.028 + speedRatio * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(gain, t, 0.09);
  }

  tone(freq, duration, type = "sine", volume = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  noise(duration, volume = 0.12, delay = 0) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * duration, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
  }

  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.42 : 0.16, "square", 0.13); }
  itemPickup() { this.tone(740, 0.12, "triangle", 0.16); this.tone(1108, 0.18, "triangle", 0.16, null, 0.09); }
  boost() { this.noise(0.5, 0.16); this.tone(320, 0.45, "sawtooth", 0.07, 940); }
  driftTier(tier) { this.tone(520 + tier * 260, 0.14, "triangle", 0.12); }
  hit() { this.noise(0.28, 0.2); this.tone(220, 0.34, "square", 0.13, 70); }
  shieldPop() { this.tone(980, 0.2, "sine", 0.16, 420); }
  lap() { this.tone(660, 0.14, "triangle", 0.15); this.tone(990, 0.22, "triangle", 0.15, null, 0.12); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.17, null, i * 0.15));
    this.noise(0.7, 0.05, 0.1);
  }
  click() { this.tone(620, 0.07, "triangle", 0.1); }
}
