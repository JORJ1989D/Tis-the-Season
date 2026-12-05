// Procedural public-domain carol (Jingle Bells, 1857) played with WebAudio; the beat clock drives light sync.
const MELODY = [64,64,64,0,64,64,64,0,64,67,60,62,64,0,0,0,65,65,65,65,65,64,64,64,64,62,62,64,62,0,67,0];
export class Music {
  ctx: AudioContext | null = null; gain: GainNode | null = null; volume = 0.5; bpm = 132; start = 0; last = -1;
  beatListeners: Array<(step: number) => void> = [];
  init() {
    if (this.ctx) return; this.ctx = new AudioContext(); this.gain = this.ctx.createGain(); this.gain.gain.value = this.volume * 0.25; this.gain.connect(this.ctx.destination); this.start = this.ctx.currentTime;
  }
  setVolume(v: number) { this.volume = v; if (this.gain) this.gain.gain.value = v * 0.25; }
  get stepLen() { return 60 / this.bpm / 2; }
  /** Fractional step position in the loop (used for beat-synced lights). */
  position(now: number) { return this.ctx ? (this.ctx.currentTime - this.start) / this.stepLen : now / this.stepLen; }
  tick() {
    if (!this.ctx || !this.gain) return;
    const pos = Math.floor(this.position(0));
    for (let s = Math.max(this.last + 1, pos); s <= pos + 2; s++) this.schedule(s);
    this.last = pos + 2;
  }
  private schedule(step: number) {
    if (!this.ctx || !this.gain) return;
    const note = MELODY[step % MELODY.length]; const t = this.start + step * this.stepLen;
    if (t < this.ctx.currentTime - 0.05) return;
    this.beatListeners.forEach(f => f(step));
    if (note) { const o = this.ctx.createOscillator(); const g = this.ctx.createGain(); o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (note - 69) / 12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + this.stepLen * 1.6);
      o.connect(g); g.connect(this.gain); o.start(t); o.stop(t + this.stepLen * 1.7); }
    if (step % 4 === 0) { const b = this.ctx.createOscillator(); const g = this.ctx.createGain(); b.type = 'sine'; b.frequency.value = 98;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + this.stepLen * 2); b.connect(g); g.connect(this.gain); b.start(t); b.stop(t + this.stepLen * 2.1); }
  }
}
