import * as THREE from 'three';
import { glowTexture } from './textures';
import { bulbStride } from './device';
import { BULB_TYPES, SHAPES, SIZE_MUL, decode, shapeGeometry } from './bulbs';

export type Pattern = 'steady' | 'twinkle' | 'chase' | 'beat' | 'wave' | 'sparkle' | 'pulse' | 'rainbow' | 'strobe' | 'wipe' | 'fire' | 'heartbeat' | 'scanner' | 'random' | 'gradient';
export const PATTERNS: Pattern[] = ['steady', 'twinkle', 'chase', 'beat', 'wave', 'sparkle', 'pulse', 'rainbow', 'strobe', 'wipe', 'fire', 'heartbeat', 'scanner', 'random', 'gradient'];
interface Group { start: number; count: number; patterns: Pattern[]; hue: number[]; phase: number; speed: number }
interface Bulb { p: THREE.Vector3; color: THREE.Color; g: number; type: number; shape: number; finish: number; size: number; rot: number; slot: number; j: number }
const SECTION_STEPS = 32; // the light show changes section every 32 music steps

/** All bulbs live in one InstancedMesh per shape (25 draw calls max), so thousands of lights stay cheap. */
export class LightField {
  /** Bulbs refreshed per frame (lowered on phones). */
  static perFrame = 30000;
  bulbs: Bulb[] = []; groups: Group[] = []; meshes: (THREE.InstancedMesh | null)[] = []; glow: THREE.Points | null = null; glowColors: Float32Array | null = null; used = new Set<number>(); private perShape: number[] = [];
  private tmp = new THREE.Object3D(); private c = new THREE.Color(); private hsl = { h: 0, s: 0, l: 0 };
  constructor(private palette: 'warm' | 'cool' | 'multi', private rand: () => number, private density = 1) {}
  get count() { return this.bulbs.length; }
  /** Compatibility for tests and tools. */
  get positions() { return this.bulbs.map(b => b.p); }
  get distinctTypes() { return this.used.size; }
  private hues(): number[] { return this.palette === 'warm' ? [0.09, 0.11, 0.07, 0.13] : this.palette === 'cool' ? [0.55, 0.6, 0.5, 0.65] : [0.0, 0.33, 0.6, 0.12, 0.8]; }
  private pickPattern(first: Pattern) { const ps: Pattern[] = [first]; while (ps.length < 3) { const q = PATTERNS[Math.floor(this.rand() * PATTERNS.length)]; if (!ps.includes(q)) ps.push(q); } return ps; }
  /** Add a string of bulbs along a polyline. Each string mixes 1-3 of the 1000 bulb types. */
  string(points: THREE.Vector3[], spacing: number, pattern: Pattern, sag = 0) {
    const g: Group = { start: this.bulbs.length, count: 0, patterns: this.pickPattern(pattern), hue: this.hues(), phase: this.rand() * 10, speed: 0.6 + this.rand() * 1.2 };
    const gi = this.groups.length; const nTypes = 1 + Math.floor(this.rand() * 3); const types = Array.from({ length: nTypes }, () => Math.floor(this.rand() * BULB_TYPES));
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1]; const len = a.distanceTo(b); const n = Math.max(1, Math.floor(len / (spacing / this.density)));
      for (let k = 0; k < n; k++) {
        const t = k / n; const p = a.clone().lerp(b, t); p.y -= sag * Math.sin(Math.PI * t); const type = types[g.count % nTypes]; const d = decode(type);
        const size = spacing < 0.5 ? Math.min(d.size, 1) : d.size; // dense strings use smaller bulbs so they do not overlap
        this.bulbs.push({ p, color: new THREE.Color().setHSL(g.hue[g.count % g.hue.length], 0.9, 0.55), g: gi, type, shape: d.shape, finish: d.finish, size, rot: this.rand() * 6.28, slot: 0, j: g.count }); g.count++;
      }
    }
    this.groups.push(g);
  }
  /** A cluster of separate bulbs (ornaments, path stakes) sharing one pattern group. */
  scatter(points: THREE.Vector3[], pattern: Pattern) {
    const g: Group = { start: this.bulbs.length, count: 0, patterns: this.pickPattern(pattern), hue: this.hues(), phase: this.rand() * 10, speed: 0.6 + this.rand() * 1.2 }; const gi = this.groups.length;
    for (const p of points) { const type = Math.floor(this.rand() * BULB_TYPES); const d = decode(type); this.bulbs.push({ p: p.clone(), color: new THREE.Color().setHSL(g.hue[g.count % g.hue.length], 0.9, 0.55), g: gi, type, shape: d.shape, finish: d.finish, size: d.size, rot: this.rand() * 6.28, slot: 0, j: g.count }); g.count++; }
    this.groups.push(g);
  }
  /** Spiral string wrapped around a cone (a tree). */
  spiral(x: number, y: number, z: number, r: number, h: number, turns: number, spacing: number, pattern: Pattern) {
    const pts: THREE.Vector3[] = []; const steps = Math.floor((turns * 2 * Math.PI * r * 0.6) / spacing) + 8;
    for (let i = 0; i <= steps; i++) { const t = i / steps; const a = t * turns * Math.PI * 2; const rr = r * (1 - t) * 1.02; pts.push(new THREE.Vector3(x + Math.cos(a) * rr, y + t * h, z + Math.sin(a) * rr)); }
    this.string(pts, spacing * 0.6, pattern);
  }
  rawCount = 0; private frameNo = 0;
  build(scene: THREE.Scene, maxBulbs: number, glow = true) {
    this.rawCount = this.bulbs.length;
    if (this.bulbs.length > maxBulbs) { const keep = maxBulbs / this.bulbs.length; this.bulbs = this.bulbs.filter((_, i) => (i * keep) % 1 < keep); }
    this.perShape = new Array(SHAPES.length).fill(0); this.bulbs.forEach(b => { b.slot = this.perShape[b.shape]++; this.used.add(b.type); });
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false }); this.meshes = SHAPES.map((_, si) => { if (!this.perShape[si]) return null; const m = new THREE.InstancedMesh(shapeGeometry(si), mat, this.perShape[si]); m.frustumCulled = false; scene.add(m); return m; });
    for (const b of this.bulbs) { const m = this.meshes[b.shape]!; const s = SIZE_MUL[b.size]; this.tmp.position.copy(b.p); this.tmp.rotation.set((b.rot * 0.3) % 0.5, b.rot, 0); this.tmp.scale.setScalar(s); this.tmp.updateMatrix(); m.setMatrixAt(b.slot, this.tmp.matrix); m.setColorAt(b.slot, b.color); }
    if (glow && this.bulbs.length) { // soft halo sprites, one per bulb, colored in sync with the bulbs
      const n = this.bulbs.length; const pos = new Float32Array(n * 3); this.glowColors = new Float32Array(n * 3);
      this.bulbs.forEach((b, i) => { pos[i * 3] = b.p.x; pos[i * 3 + 1] = b.p.y; pos[i * 3 + 2] = b.p.z; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.glowColors, 3));
      this.glow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.85, map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, opacity: 0.85 })); this.glow.frustumCulled = false; scene.add(this.glow);
    }
  }
  dispose() { this.meshes.forEach(m => m?.dispose()); }
  private level(p: Pattern, g: Group, b: Bulb, i: number, time: number, beat: number): number {
    const j = b.j, sp = g.speed;
    switch (p) {
      case 'twinkle': return 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3 * sp + i * 12.9898 + g.phase));
      case 'chase': return ((j * 0.35 - time * 4 * sp + g.phase) % 3 + 3) % 3 < 1 ? 1 : 0.25;
      case 'beat': return 0.3 + 0.9 * Math.pow(1 - ((beat + g.phase) % 1), 2);
      case 'wave': return 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(beat * 0.8 - j * 0.12));
      case 'sparkle': return Math.sin(time * sp * 2 + i * 37.7) > 0.82 ? 1.2 : 0.2;
      case 'pulse': return 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 2 * sp + g.phase));
      case 'strobe': return Math.floor(beat * 2) % 2 ? 1 : 0.12;
      case 'wipe': return j / Math.max(1, g.count) < (beat * 0.25) % 1 ? 1 : 0.15;
      case 'fire': return 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * 13 + j) * Math.sin(time * 5.1 + j * 0.7));
      case 'heartbeat': { const q = beat % 2; return 0.3 + (q < 0.2 ? 0.7 * (1 - q / 0.2) : q > 0.5 && q < 0.7 ? 0.5 * (1 - (q - 0.5) / 0.2) : 0); }
      case 'scanner': return Math.exp(-Math.abs(j / Math.max(1, g.count) - (0.5 + 0.5 * Math.sin(time * 1.5 * sp))) * 12) + 0.15;
      case 'random': return Math.sin(Math.floor(time * 2 * sp) * 91.7 + i * 12.3) > 0 ? 1 : 0.2;
      case 'gradient': return 0.3 + 0.7 * (j / Math.max(1, g.count)) * (0.6 + 0.4 * Math.sin(beat * 0.3));
      default: return 1; // steady, rainbow
    }
  }
  /** beatPos is the music step position; time is seconds. */
  update(time: number, beatPos: number, intensity: number) {
    const n = this.bulbs.length; if (!n) return; this.frameNo++; const stride = bulbStride(n, LightField.perFrame); const section = Math.floor(beatPos / SECTION_STEPS); const c = this.c; const hsl = this.hsl;
    for (let i = this.frameNo % stride; i < n; i += stride) {
      const b = this.bulbs[i]; const g = this.groups[b.g]; const pat = g.patterns[((section % 3) + 3) % 3]; let k = this.level(pat, g, b, i, time, beatPos);
      c.copy(b.color);
      switch (b.finish) {
        case 1: c.lerp(WHITE, 0.35); k *= 1.1; break; // frosted
        case 2: c.multiplyScalar(0.85); k = 0.6 + 0.4 * k; break; // ceramic: deep color, gentle dimming
        case 3: k *= Math.sin(time * 17 + i * 91.7) > 0.93 ? 2.2 : 0.8; break; // glitter
        case 4: k *= 0.6 + 0.4 * Math.sin(time * 11 + i) * Math.sin(time * 7.3 + i * 1.7); c.lerp(AMBER, 0.4); break; // flame flicker
        case 5: c.setHSL((b.color.getHSL(hsl).h + time * 0.15 + i * 0.01) % 1, 0.9, 0.55); break; // color cycle
        case 6: c.multiplyScalar(1.5); k *= 1.15; break; // neon
        case 7: c.lerp(WHITE, 0.55); break; // pastel
        case 8: c.copy(AMBER); break; // vintage amber
        case 9: c.setHSL((time * 0.08 + b.p.x * 0.02 + b.p.z * 0.02) % 1, 0.85, 0.6); break; // iridescent
      }
      if (pat === 'rainbow') c.setHSL((b.j * 0.02 + time * 0.2) % 1, 0.9, 0.55);
      c.multiplyScalar(k * intensity * 1.6); this.meshes[b.shape]!.setColorAt(b.slot, c);
      if (this.glowColors) { const gk = 0.55 * Math.sqrt(SIZE_MUL[b.size]); this.glowColors[i * 3] = c.r * gk; this.glowColors[i * 3 + 1] = c.g * gk; this.glowColors[i * 3 + 2] = c.b * gk; }
    }
    for (const m of this.meshes) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    if (this.glow) (this.glow.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}
const WHITE = new THREE.Color(1, 1, 1), AMBER = new THREE.Color(1, 0.62, 0.18);
