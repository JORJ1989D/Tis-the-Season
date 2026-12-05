// Procedural carols (all public domain) played with WebAudio; the beat clock drives light sync.
// Melodies are approximate 32-step phrases, not transcriptions.
export type Carol = 'jingle-bells' | 'we-wish' | 'deck-the-halls';
const MELODIES: Record<Carol, number[]> = {
  'jingle-bells': [64,64,64,0,64,64,64,0,64,67,60,62,64,0,0,0,65,65,65,65,65,64,64,64,64,62,62,64,62,0,67,0],
  'we-wish': [67,0,72,0,72,74,72,71,69,0,69,0,69,0,0,0,74,0,74,76,74,72,71,0,67,0,67,0,76,0,0,0],
  'deck-the-halls': [79,0,77,76,74,0,72,0,74,0,76,0,72,0,0,0,74,76,77,74,76,0,74,72,71,0,72,0,67,0,0,0]
};
export class Music {
  ctx: AudioContext | null = null; gain: GainNode | null = null; sfxGain: GainNode | null = null; volume = 0.5; muted = false; bpm = 132; carol: Carol = 'jingle-bells'; start = 0; last = -1;
  private wind: GainNode | null = null;
  init() {
    if (this.ctx) return; const AC = window.AudioContext ?? (window as any).webkitAudioContext; if (!AC) return;
    this.ctx = new AC(); this.gain = this.ctx.createGain(); this.sfxGain = this.ctx.createGain(); this.gain.connect(this.ctx.destination); this.sfxGain.connect(this.ctx.destination); this.apply(); this.start = this.ctx.currentTime; this.startWind();
  }
  private apply() { const v = this.muted ? 0 : this.volume; if (this.gain) this.gain.gain.value = v * 0.25; if (this.sfxGain) this.sfxGain.gain.value = v * 0.5; if (this.wind) this.wind.gain.value = v * 0.05; }
  setVolume(v: number) { this.volume = v; this.apply(); }
  toggleMute() { this.muted = !this.muted; this.apply(); return this.muted; }
  setTrack(carol: Carol, bpm: number) { this.carol = carol; this.bpm = bpm; this.start = this.ctx?.currentTime ?? 0; this.last = -1; }
  get stepLen() { return 60 / this.bpm / 2; }
  position(now: number) { return this.ctx ? (this.ctx.currentTime - this.start) / this.stepLen : now / this.stepLen; }
  tick() {
    if (!this.ctx || !this.gain) return; const pos = Math.floor(this.position(0));
    for (let s = Math.max(this.last + 1, pos); s <= pos + 2; s++) this.schedule(s); this.last = pos + 2;
  }
  private schedule(step: number) {
    if (!this.ctx || !this.gain) return; const mel = MELODIES[this.carol]; const note = mel[step % mel.length]; const t = this.start + step * this.stepLen; if (t < this.ctx.currentTime - 0.05) return;
    if (note) this.tone(note, t, this.stepLen * 1.6, 'triangle', 0.6, this.gain);
    if (step % 4 === 0) this.tone(31, t, this.stepLen * 2, 'sine', 0.5, this.gain);
    if (step % 2 === 1) this.tone(note ? note + 12 : 84, t, 0.08, 'sine', 0.08, this.gain); // sleigh-bell tick
  }
  private tone(midi: number, t: number, len: number, type: OscillatorType, vol: number, dest: AudioNode) {
    if (!this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(dest); o.start(t); o.stop(t + len + 0.05);
  }
  private noise(len: number, freq: number, vol: number) {
    if (!this.ctx || !this.sfxGain) return; const n = Math.floor(this.ctx.sampleRate * len); const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(); s.buffer = b; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; const g = this.ctx.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.sfxGain); s.start();
  }
  private startWind() {
    if (!this.ctx) return; const n = this.ctx.sampleRate * 3; const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; this.wind = this.ctx.createGain(); this.wind.gain.value = 0.02; s.connect(f); f.connect(this.wind); this.wind.connect(this.ctx.destination); s.start(); this.apply();
  }
  /** Short sound effects. */
  sfx(kind: 'pickup' | 'fail' | 'win' | 'step' | 'throw' | 'hit' | 'miss' | 'beat' | 'crackle') {
    if (!this.ctx || !this.sfxGain) return; const t = this.ctx.currentTime;
    switch (kind) {
      case 'pickup': this.tone(88, t, 0.25, 'sine', 0.5, this.sfxGain); this.tone(95, t + 0.07, 0.3, 'sine', 0.4, this.sfxGain); break;
      case 'win': [72, 76, 79, 84].forEach((m, i) => this.tone(m, t + i * 0.11, 0.4, 'triangle', 0.5, this.sfxGain!)); break;
      case 'fail': this.tone(48, t, 0.35, 'sawtooth', 0.25, this.sfxGain); this.tone(45, t + 0.15, 0.4, 'sawtooth', 0.25, this.sfxGain); break;
      case 'step': this.noise(0.05, 2400 + Math.random() * 900, 0.11); setTimeout(() => this.noise(0.08, 1100 + Math.random() * 500, 0.1), 38); break; // soft two-part snow crunch
      case 'crackle': this.noise(0.02 + Math.random() * 0.03, 2800 + Math.random() * 2500, 0.05); break; // fireplace pop
      case 'throw': this.noise(0.18, 900, 0.3); break;
      case 'hit': this.tone(96, t, 0.2, 'square', 0.2, this.sfxGain); break;
      case 'miss': this.tone(52, t, 0.15, 'square', 0.15, this.sfxGain); break;
      case 'beat': this.tone(84, t, 0.06, 'sine', 0.3, this.sfxGain); break;
    }
  }
}
