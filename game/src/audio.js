// Tiny synthesized sound effects: every sound is an oscillator or a burst of filtered
// noise made on the spot, so the game needs no audio files. The context is created lazily
// on the first real key press or click (browsers refuse sound before a gesture), and every
// call is guarded: a machine with no audio simply plays silent.

export class Sfx {
  constructor() {
    this.context = null;
    this.master = null;
  }

  unlock() {
    if (this.context !== null) {
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
      return;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.context = new AudioCtor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.14;
      this.master.connect(this.context.destination);
    } catch {
      this.context = null;
    }
  }

  tone(freqFrom, freqTo, seconds, type, volume) {
    if (this.context === null || this.master === null) return;
    try {
      const now = this.context.currentTime;
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), now + seconds);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch {
      // Sound is decoration; never let it break the game.
    }
  }

  noise(seconds, filterFreq, volume) {
    if (this.context === null || this.master === null) return;
    try {
      const now = this.context.currentTime;
      const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = this.context.createGain();
      gain.gain.value = volume;
      source.connect(filter).connect(gain).connect(this.master);
      source.start(now);
    } catch {
      // As above.
    }
  }

  chop() { this.noise(0.09, 900, 0.9); }
  mine() { this.tone(190, 90, 0.08, 'square', 0.5); this.noise(0.05, 2400, 0.4); }
  pickup() { this.tone(620, 940, 0.09, 'sine', 0.6); }
  eat() { this.tone(300, 180, 0.12, 'triangle', 0.7); this.noise(0.06, 500, 0.3); }
  cook() { this.noise(0.25, 3000, 0.25); this.tone(500, 760, 0.12, 'sine', 0.4); }
  place() { this.noise(0.12, 400, 0.9); this.tone(120, 70, 0.12, 'sine', 0.8); }
  craft() { this.tone(440, 660, 0.1, 'triangle', 0.6); setTimeout(() => this.tone(660, 880, 0.12, 'triangle', 0.6), 90); }
  hurt() { this.tone(220, 110, 0.16, 'sawtooth', 0.6); }
  wolfHit() { this.tone(340, 140, 0.1, 'square', 0.5); this.noise(0.08, 1200, 0.5); }
  howl() {
    this.tone(420, 780, 0.7, 'sine', 0.35);
    setTimeout(() => this.tone(500, 860, 0.8, 'sine', 0.3), 250);
  }
  dawnChime() { this.tone(523, 523, 0.14, 'sine', 0.5); setTimeout(() => this.tone(784, 784, 0.2, 'sine', 0.5), 130); }
}
