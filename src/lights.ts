import * as THREE from 'three';
import { glowTexture } from './textures';

export type Pattern = 'steady' | 'twinkle' | 'chase' | 'beat' | 'wave';
interface Group { start: number; count: number; pattern: Pattern; hue: number[]; phase: number }

/** All bulbs of a scene live in one InstancedMesh so thousands of lights stay cheap. */
export class LightField {
  glow: THREE.Points | null = null; glowColors: Float32Array | null = null; positions: THREE.Vector3[] = []; colors: THREE.Color[] = []; groupOf: number[] = []; groups: Group[] = []; mesh!: THREE.InstancedMesh;
  private tmp = new THREE.Object3D(); private c = new THREE.Color();
  constructor(private palette: 'warm' | 'cool' | 'multi', private rand: () => number) {}
  private hues(): number[] {
    if (this.palette === 'warm') return [0.09, 0.11, 0.07, 0.13];
    if (this.palette === 'cool') return [0.55, 0.6, 0.5, 0.65];
    return [0.0, 0.33, 0.6, 0.12, 0.8];
  }
  /** Add a string of bulbs along a polyline. */
  string(points: THREE.Vector3[], spacing: number, pattern: Pattern, sag = 0) {
    const g: Group = { start: this.positions.length, count: 0, pattern, hue: this.hues(), phase: this.rand() * 10 };
    const gi = this.groups.length;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1]; const len = a.distanceTo(b); const n = Math.max(1, Math.floor(len / spacing));
      for (let k = 0; k < n; k++) {
        const t = k / n; const p = a.clone().lerp(b, t); p.y -= sag * Math.sin(Math.PI * t);
        this.positions.push(p); this.groupOf.push(gi); this.colors.push(new THREE.Color().setHSL(g.hue[this.positions.length % g.hue.length], 0.9, 0.55)); g.count++;
      }
    }
    this.groups.push(g);
  }
  /** Spiral string wrapped around a cone (a tree). */
  spiral(x: number, y: number, z: number, r: number, h: number, turns: number, spacing: number, pattern: Pattern) {
    const pts: THREE.Vector3[] = []; const steps = Math.floor((turns * 2 * Math.PI * r * 0.6) / spacing) + 8;
    for (let i = 0; i <= steps; i++) { const t = i / steps; const a = t * turns * Math.PI * 2; const rr = r * (1 - t) * 1.02; pts.push(new THREE.Vector3(x + Math.cos(a) * rr, y + t * h, z + Math.sin(a) * rr)); }
    this.string(pts, spacing * 0.6, pattern);
  }
  build(scene: THREE.Scene, maxBulbs: number, glow = true) {
    if (this.positions.length > maxBulbs) { // quality cap: thin evenly
      const keep = maxBulbs / this.positions.length; const P: THREE.Vector3[] = [], C: THREE.Color[] = [], G: number[] = [];
      this.positions.forEach((p, i) => { if ((i * keep) % 1 < keep) { P.push(p); C.push(this.colors[i]); G.push(this.groupOf[i]); } });
      this.positions = P; this.colors = C; this.groupOf = G;
    }
    const geo = new THREE.SphereGeometry(0.11, 6, 5); const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, this.positions.length)); this.mesh.frustumCulled = false;
    this.positions.forEach((p, i) => { this.tmp.position.copy(p); this.tmp.updateMatrix(); this.mesh.setMatrixAt(i, this.tmp.matrix); this.mesh.setColorAt(i, this.colors[i]); });
    this.mesh.count = this.positions.length; scene.add(this.mesh);
    if (glow && this.positions.length) { // soft halo sprites, one per bulb, colored in sync with the bulbs
      const n = this.positions.length; const pos = new Float32Array(n * 3); this.glowColors = new Float32Array(n * 3);
      this.positions.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.glowColors, 3));
      this.glow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.85, map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, opacity: 0.85 }));
      this.glow.frustumCulled = false; scene.add(this.glow);
    }
  }
  /** beatPos is the music step position; time is seconds. */
  update(time: number, beatPos: number, intensity: number) {
    const n = this.positions.length; if (!n) return;
    for (let i = 0; i < n; i++) {
      const g = this.groups[this.groupOf[i]]; const base = this.colors[i]; let k = 1;
      switch (g.pattern) {
        case 'twinkle': k = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3 + i * 12.9898 + g.phase)); break;
        case 'chase': k = ((i * 0.35 - time * 4 + g.phase) % 3 + 3) % 3 < 1 ? 1 : 0.25; break;
        case 'beat': k = 0.3 + 0.9 * Math.pow(1 - ((beatPos + g.phase) % 1), 2); break;
        case 'wave': k = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(beatPos * 0.8 - i * 0.12)); break;
        default: k = 1;
      }
      this.c.copy(base).multiplyScalar(k * intensity * 1.6); this.mesh.setColorAt(i, this.c);
      if (this.glowColors) { const gk = 0.55; this.glowColors[i * 3] = this.c.r * gk; this.glowColors[i * 3 + 1] = this.c.g * gk; this.glowColors[i * 3 + 2] = this.c.b * gk; }
    }
    if (this.glow) (this.glow.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
