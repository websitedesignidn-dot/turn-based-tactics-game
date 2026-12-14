// Procedural WebAudio: sword, bow, ember, heal, death and victory sting.
// No audio files, no network. Starts muted until the first user gesture.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur, type = 'sine', gain = 0.12, slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noise(dur, gain = 0.1, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = gain;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 1800;
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
  }
  play(kind) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    if (kind === 'move') this.noise(0.08, 0.03);
    else if (kind === 'select') this.tone(660, 0.07, 'triangle', 0.06);
    else if (kind === 'hit') { this.noise(0.14, 0.16); this.tone(150, 0.16, 'square', 0.08, -70); }
    else if (kind === 'crit') { this.noise(0.2, 0.2); this.tone(880, 0.22, 'sawtooth', 0.09, -520); }
    else if (kind === 'miss') this.noise(0.16, 0.05);
    else if (kind === 'heal') { this.tone(523, 0.25, 'sine', 0.09); this.tone(784, 0.3, 'sine', 0.09, 0, 0.12); }
    else if (kind === 'death') this.tone(220, 0.5, 'triangle', 0.12, -160);
    else if (kind === 'turn') this.tone(392, 0.12, 'triangle', 0.07);
    else if (kind === 'victory') [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.11, 0, i * 0.16));
    else if (kind === 'defeat') [330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.11, 0, i * 0.2));
  }
}
