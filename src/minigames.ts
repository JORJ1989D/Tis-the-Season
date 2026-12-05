import * as THREE from 'three';
import type { MinigameId } from './types';
import type { World } from './world';
import type { Player } from './player';
import { mulberry32 } from './rng';
import { glowTexture, starTexture } from './textures';

export interface Ctx { world: World; player: Player; scene: THREE.Scene; camera: THREE.PerspectiveCamera; beatPos: () => number; toast: (s: string) => void; seed: number; level: number; timeScale: number; burst: (p: THREE.Vector3, color: number) => void; sfx: (k: 'pickup' | 'fail' | 'win' | 'hit' | 'miss' | 'beat' | 'throw') => void }
export interface Minigame { id: MinigameId; title: string; blurb: string; rounds: number; round: number; done: boolean; failed: boolean; stars: number; status(): string; hint: string; timeLeft: number; totalTime: number; best?: number; elapsed: number; targetPositions(): THREE.Vector3[]; start(): void; update(dt: number): void; click?(power?: number): void; press?(code: string): void; dispose(): void }

export const MINIGAME_INFO: Record<MinigameId, { title: string; blurb: string }> = {
  'ornament-hunt': { title: 'Ornament Hunt', blurb: 'Find the glowing ornaments hidden around the display before time runs out.' },
  'snowball-targets': { title: 'Snowball Targets', blurb: 'Click to throw snowballs and pop the floating star rings.' },
  'light-sync': { title: 'Light Sync', blurb: 'Press SPACE on the beat to keep the lights in time with the carol.' },
  'gift-delivery': { title: 'Gift Delivery', blurb: 'Grab the gift at the green beacon and drop it at the red doorstep.' },
  'wire-untangle': { title: 'Wire Untangle', blurb: 'Touch the glowing power nodes in order, biggest first, to reconnect the lights.' },
  'sled-run': { title: 'Sled Run', blurb: 'Dash through every glowing gate before the clock runs out.' },
  'cocoa-run': { title: 'Cocoa Run', blurb: 'Collect hot cocoa mugs scattered across the grounds, fast.' },
  'photo-quest': { title: 'Photo Quest', blurb: 'Aim at the marked landmarks and click to photograph them.' }
};

const glowMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const halo = (color: number, size: number, tex: THREE.Texture = glowTexture()) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; };
const shiny = (c: number) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, metalness: 0.65, roughness: 0.2 });
/** A hanging glass ornament with a gold cap and a soft halo. */
function ornament(color: number) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), shiny(color)); g.add(b); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 10), shiny(0xffd36b)); cap.position.y = 0.62; g.add(cap); const loop = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), shiny(0xffd36b)); loop.position.y = 0.82; g.add(loop); g.add(halo(color, 3.2)); return g; }
/** A cocoa mug with steam glow. */
function mug(color: number) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.7, 16), shiny(0xf4efe6)); g.add(body); const cocoa = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16), shiny(color)); cocoa.position.y = 0.33; g.add(cocoa); const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 12), shiny(0xf4efe6)); handle.position.x = 0.48; g.add(handle); g.add(halo(0xffb36b, 3)); return g; }
function pulseRing(color: number, r: number) { const g = new THREE.Group(); const t1 = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 10, 32), glowMat(color)); g.add(t1); const t2 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.08, 8, 28), glowMat(0xffffff)); g.add(t2); g.add(halo(color, r * 3.2)); return g; }
const ROUNDS = 3;

abstract class Base implements Minigame {
  rounds = ROUNDS; round = 0; done = false; failed = false; stars = 0; group = new THREE.Group(); t = 0; timeLeft = 0; totalTime = 0; rand: () => number;
  title: string; blurb: string; hint = ''; elapsed = 0;
  targetPositions(): THREE.Vector3[] { return []; }
  constructor(public id: MinigameId, protected c: Ctx) { this.title = MINIGAME_INFO[id].title; this.blurb = MINIGAME_INFO[id].blurb; this.rand = mulberry32(c.seed + id.length * 31); c.scene.add(this.group); }
  abstract status(): string; abstract setup(round: number): void; abstract tick(dt: number): void;
  start() { this.setup(0); }
  update(dt: number) { if (this.done) return; this.t += dt; this.elapsed += dt; this.timeLeft -= dt; this.group.children.forEach((m, i) => { m.rotation.y += dt; m.position.y += Math.sin(this.t * 2 + i) * 0.003; }); this.tick(dt); if (this.timeLeft <= 0 && !this.done) this.fail(); }
  protected fail() { this.done = true; this.failed = true; this.stars = this.round >= 1 ? 1 : 0; this.c.sfx('fail'); this.c.toast(this.round >= 1 ? 'Time up! Partial credit. Press R to retry.' : 'Time up! Press R to retry.'); }
  protected nextRound() { this.round++; const left = this.timeLeft / this.totalTime; if (this.round >= this.rounds) { this.done = true; this.stars = left > 0.5 ? 3 : left > 0.2 ? 2 : 1; this.c.sfx('win'); this.c.toast(`${this.title} complete! ${'★'.repeat(this.stars)}`); } else { this.c.toast(`Round ${this.round + 1} of ${this.rounds}`); this.clear(); this.setup(this.round); } }
  protected clear() { while (this.group.children.length) this.group.remove(this.group.children[0]); }
  protected timer(sec: number) { this.totalTime = sec * this.c.timeScale; this.timeLeft = this.totalTime; }
  protected pickPoint(minDist = 10) { const pts = this.c.world.points; for (let i = 0; i < 20; i++) { const p = pts[Math.floor(this.rand() * pts.length)].clone(); if (p.distanceTo(this.c.player.pos) > minDist) return p; } return pts[0].clone(); }
  dispose() { this.c.scene.remove(this.group); }
}

class Collect extends Base {
  left = 0; targets: THREE.Object3D[] = [];
  constructor(id: MinigameId, c: Ctx, private color: number, private base: number, private radius: number) { super(id, c); }
  hint = 'Walk into the glowing beams. Follow the arrow and the minimap.'; targetPositions() { return this.targets.filter(m => m.visible).map(m => m.position); }
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} left · ${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  setup(r: number) { const n = this.base + r * 2 + Math.floor(this.c.level / 25); this.left = n; this.targets = []; this.timer(40 + n * 9);
    for (let i = 0; i < n; i++) { const p = this.pickPoint(6 + r * 8); p.y = 1.3; const m = this.id === 'cocoa-run' ? mug(this.color) : ornament(this.color); m.position.copy(p); this.group.add(m); this.targets.push(m); const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 40, 6), new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.set(p.x, 20, p.z); this.group.add(beam); m.userData.beam = beam; } }
  tick() { for (const m of this.targets) { if (!m.visible) continue; const d = Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z); if (d < this.radius) { m.visible = false; (m.userData.beam as THREE.Mesh).visible = false; this.c.burst(m.position, this.color); this.left--; this.c.sfx('pickup'); this.c.toast('✓'); } } if (this.left <= 0) this.nextRound(); }
}

class Targets extends Base {
  left = 0; rings: THREE.Object3D[] = []; balls: { m: THREE.Mesh; v: THREE.Vector3 }[] = [];
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} rings · ${Math.max(0, this.timeLeft).toFixed(0)}s (click to throw)`; }
  setup(r: number) { const n = 5 + r * 2 + Math.floor(this.c.level / 30); this.left = n; this.timer(35 + n * 6); this.rings = [];
    for (let i = 0; i < n; i++) { const a = this.rand() * 6.28; const d = 14 + this.rand() * 22 + r * 4; const m = pulseRing(0xffe066, 1.1); m.position.set(this.c.player.pos.x + Math.cos(a) * d, 2.5 + this.rand() * 6, this.c.player.pos.z + Math.sin(a) * d); this.group.add(m); this.rings.push(m); } }
  hint = 'Hold the mouse button to charge, release to throw. Aim a little high for far rings.'; targetPositions() { return this.rings.filter(r => r.visible).map(r => r.position); }
  click(power = 1) { this.c.sfx('throw'); const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff })); m.position.copy(this.c.player.pos); this.c.scene.add(m); this.balls.push({ m, v: this.c.player.dir().multiplyScalar(18 + 14 * Math.min(1.6, Math.max(0.4, power))) }); }
  tick(dt: number) { for (const b of this.balls) { b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); for (const r of this.rings) if (r.visible && r.position.distanceTo(b.m.position) < 1.6) { r.visible = false; this.c.burst(r.position, 0xffe066); this.left--; this.c.sfx('hit'); this.c.toast('★'); } }
    this.balls = this.balls.filter(b => { const keep = b.m.position.y > 0 && this.t >= 0; if (!keep || b.m.position.length() > 400) { this.c.scene.remove(b.m); return false; } return true; }); if (this.left <= 0) this.nextRound(); }
  dispose() { this.balls.forEach(b => this.c.scene.remove(b.m)); super.dispose(); }
}

class Rhythm extends Base {
  hits = 0; need = 0; tried = 0; last = -1; combo = 0; hint = 'Press SPACE when the ring on screen lines up with the lights pulsing. Combos of 5 score double.';
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.hits}/${this.need} in time · press SPACE on the beat`; }
  setup(r: number) { this.need = 10 + r * 4; this.hits = 0; this.tried = 0; this.timer(30 + this.need * 2.2); }
  press(code: string) { if (code !== 'Space' || this.done) return; const p = (this.c.beatPos() / 2) % 1; const off = Math.min(p, 1 - p); if (off < 0.16) { this.combo++; this.hits += this.combo >= 5 ? 2 : 1; this.c.sfx('hit'); this.c.toast(this.combo >= 5 ? `Perfect! x${this.combo} combo` : 'Perfect!'); } else { this.combo = 0; this.hits = Math.max(0, this.hits - 1); this.c.sfx('miss'); this.c.toast('Off beat'); } if (this.hits >= this.need) this.nextRound(); }
  tick() { /* beat-driven */ }
}

class Delivery extends Base {
  carrying = false; goal = 0; left = 0; pick!: THREE.Mesh; drop!: THREE.Mesh; hint = 'Green beacon: pick up. Red beacon: deliver. Sprint with Shift.'; targetPositions() { return [this.carrying ? this.drop.position : this.pick.position]; }
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} gifts left · ${this.carrying ? 'deliver to the RED beacon' : 'grab at the GREEN beacon'} · ${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  setup(r: number) { this.left = 3 + r; this.timer(60 + this.left * 20); this.spawn(); }
  private spawn() { this.group.clear(); const mk = (c: number, p: THREE.Vector3) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(p.x, 15, p.z); const h = halo(c, 7); h.position.y = -14; m.add(h); const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), shiny(c)); box.position.y = -14; m.add(box); this.group.add(m); return m; };
    const hs = this.c.world.houses.length ? this.c.world.houses : this.c.world.points; this.pick = mk(0x44ff66, this.pickPoint(8)); this.drop = mk(0xff4455, hs[Math.floor(this.rand() * hs.length)]); this.carrying = false; this.pick.visible = true; this.drop.visible = false; }
  tick() { const d = (m: THREE.Mesh) => Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z);
    if (!this.carrying && d(this.pick) < 2.4) { this.c.burst(this.pick.position.clone().setY(1), 0x44ff66); this.carrying = true; this.pick.visible = false; this.drop.visible = true; this.c.sfx('pickup'); this.c.toast('Got the gift!'); }
    else if (this.carrying && d(this.drop) < 2.6) { this.c.burst(this.drop.position.clone().setY(1), 0xff4455); this.left--; this.c.sfx('pickup'); this.c.toast('Delivered! 🎁'); if (this.left <= 0) this.nextRound(); else this.spawn(); } }
}

class Sequence extends Base {
  nodes: THREE.Object3D[] = []; next = 0; n = 0; hint = 'Touch the big glowing node, then the next one, in order.'; targetPositions() { return this.nodes[this.next] ? [this.nodes[this.next].position] : []; }
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · next node ${this.next + 1}/${this.n} · ${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  setup(r: number) { this.n = 4 + r * 2; this.next = 0; this.timer(30 + this.n * 8); this.nodes = []; const c = this.pickPoint(10);
    for (let i = 0; i < this.n; i++) { const a = this.rand() * 6.28, d = 6 + this.rand() * 16; const col = new THREE.Color().setHSL(i / this.n, 0.9, 0.55).getHex(); const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.7), shiny(col))); m.add(halo(col, 3.4)); m.position.set(c.x + Math.cos(a) * d, 1.3, c.z + Math.sin(a) * d); this.group.add(m); this.nodes.push(m); } this.highlight(); }
  private highlight() { this.nodes.forEach((m, i) => m.scale.setScalar(i === this.next ? 1.8 : i < this.next ? 0.01 : 0.9)); }
  tick() { const m = this.nodes[this.next]; if (!m) return; if (Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z) < 1.9) { this.c.burst(m.position, 0x66ffcc); this.next++; this.c.sfx('pickup'); this.c.toast('Connected'); if (this.next >= this.n) this.nextRound(); else this.highlight(); } }
}

class Gates extends Base {
  gates: THREE.Object3D[] = []; next = 0; hint = 'Run through the white gate; a new one lights up each time. Hold Shift.'; targetPositions() { return this.gates[this.next] ? [this.gates[this.next].position] : []; }
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · gate ${this.next + 1}/${this.gates.length} · ${Math.max(0, this.timeLeft).toFixed(0)}s (hold SHIFT to sprint)`; }
  setup(r: number) { const n = 8 + r * 3; this.next = 0; this.gates = []; this.timer(24 + n * 4.5); let p = this.c.player.pos.clone(); let a = this.rand() * 6.28;
    for (let i = 0; i < n; i++) { a += (this.rand() - 0.5) * 1.2; p = new THREE.Vector3(Math.max(-this.c.world.size + 10, Math.min(this.c.world.size - 10, p.x + Math.cos(a) * 16)), 1.6, Math.max(-this.c.world.size + 10, Math.min(this.c.world.size - 10, p.z + Math.sin(a) * 16)));
      const m = pulseRing(i === 0 ? 0xffffff : 0x66ccff, 1.8); m.position.copy(p); this.group.add(m); this.gates.push(m); } }
  tick() { const m = this.gates[this.next]; if (!m) return; m.scale.setScalar(1 + Math.sin(this.t * 6) * 0.06); if (Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z) < 2.6) { m.visible = false; this.c.burst(m.position, 0x66ccff); this.next++; this.c.sfx('beat'); if (this.next >= this.gates.length) this.nextRound(); } }
}

class Photo extends Base {
  marks: THREE.Object3D[] = []; left = 0; hint = 'Line the center dot up with a pink diamond within ~55m and click.'; targetPositions() { return this.marks.filter(m => m.visible).map(m => m.position); }
  status() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} to photograph · ${Math.max(0, this.timeLeft).toFixed(0)}s (aim + click)`; }
  setup(r: number) { const n = 3 + r; this.left = n; this.timer(40 + n * 14); this.marks = []; for (let i = 0; i < n; i++) { const p = this.pickPoint(14); p.y = 3 + this.rand() * 4; const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.9), shiny(0xff66cc))); m.add(halo(0xff66cc, 5, starTexture())); m.position.copy(p); this.group.add(m); this.marks.push(m); } }
  click() { const d = this.c.player.dir(); for (const m of this.marks) { if (!m.visible) continue; const to = m.position.clone().sub(this.c.player.pos); const dist = to.length(); if (dist < 55 && to.normalize().dot(d) > 0.985) { m.visible = false; this.c.burst(m.position, 0xff66cc); this.left--; this.c.sfx('pickup'); this.c.toast('📸 Nice shot!'); if (this.left <= 0) this.nextRound(); return; } } this.c.sfx('miss'); this.c.toast('Missed — line up the crosshair'); }
  tick() { /* click-driven */ }
}

export function createMinigame(id: MinigameId, c: Ctx): Minigame {
  switch (id) {
    case 'ornament-hunt': return new Collect(id, c, 0xff3355, 5, 1.9);
    case 'cocoa-run': return new Collect(id, c, 0xc8803a, 7, 1.9);
    case 'snowball-targets': return new Targets(id, c);
    case 'light-sync': return new Rhythm(id, c);
    case 'gift-delivery': return new Delivery(id, c);
    case 'wire-untangle': return new Sequence(id, c);
    case 'sled-run': return new Gates(id, c);
    case 'photo-quest': return new Photo(id, c);
  }
}
