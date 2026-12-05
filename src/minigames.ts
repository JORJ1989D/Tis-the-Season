import * as THREE from 'three';
import type { MinigameId } from './types';
import type { World } from './world';
import type { Player } from './player';
import { mulberry32 } from './rng';
import { glowTexture, starTexture } from './textures';

export interface Ctx { world: World; player: Player; scene: THREE.Scene; camera: THREE.PerspectiveCamera; beatPos: () => number; toast: (s: string) => void; seed: number; level: number; timeScale: number; ab?: { rhythm: number; sight: boolean }; burst: (p: THREE.Vector3, color: number) => void; sfx: (k: 'pickup' | 'fail' | 'win' | 'hit' | 'miss' | 'beat' | 'throw') => void }
export interface Minigame { id: MinigameId; title: string; blurb: string; rounds: number; round: number; done: boolean; failed: boolean; stars: number; status(): string; hint: string; mutator: string; timeLeft: number; totalTime: number; best?: number; elapsed: number; targetPositions(): THREE.Vector3[]; start(): void; update(dt: number): void; click?(power?: number): void; press?(code: string): void; dispose(): void }

export const MINIGAME_INFO: Record<MinigameId, { title: string; blurb: string }> = {
  'ornament-hunt': { title: 'Ornament Hunt', blurb: 'Find the glowing ornaments hidden around the display before time runs out.' },
  'snowball-targets': { title: 'Snowball Targets', blurb: 'Click to throw snowballs and pop the floating star rings.' },
  'light-sync': { title: 'Light Sync', blurb: 'Press SPACE on the beat to keep the lights in time with the carol.' },
  'gift-delivery': { title: 'Gift Delivery', blurb: 'Grab the gift at the green beacon and drop it at the red doorstep.' },
  'wire-untangle': { title: 'Wire Untangle', blurb: 'Touch the glowing power nodes in order, biggest first, to reconnect the lights.' },
  'sled-run': { title: 'Sled Run', blurb: 'Dash through every glowing gate before the clock runs out.' },
  'cocoa-run': { title: 'Cocoa Run', blurb: 'Collect hot cocoa mugs scattered across the grounds, fast.' },
  'photo-quest': { title: 'Photo Quest', blurb: 'Aim at the marked landmarks and click to photograph them.' },
  'light-match': { title: 'Light Match', blurb: 'Watch the pylons flash, then walk into them in the same order.' },
  'light-builder': { title: 'Light Builder', blurb: 'Stand on each glowing pad and act to plant a light tree.' }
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
/** Round modifiers that change how a game plays from round 2 on. */
export const MUTATORS: Record<string, string> = { fog: 'Thick fog', hazards: 'Ice patches cost 4s', drift: 'Targets drift', rush: '20% less time', lowgrav: 'Low gravity' };

abstract class Base implements Minigame {
  rounds = ROUNDS; round = 0; done = false; failed = false; stars = 0; group = new THREE.Group(); t = 0; timeLeft = 0; totalTime = 0; rand: () => number;
  title: string; blurb: string; hint = ''; elapsed = 0; mutator = ''; allowed: string[] = ['fog', 'hazards', 'drift', 'rush', 'lowgrav']; alwaysDrift = false; private fogBase = -1; private hazCool = 0;
  targetPositions(): THREE.Vector3[] { return []; }
  constructor(public id: MinigameId, protected c: Ctx) { this.title = MINIGAME_INFO[id].title; this.blurb = MINIGAME_INFO[id].blurb; this.rand = mulberry32(c.seed + id.length * 31); c.scene.add(this.group); }
  abstract info(): string; status() { return this.info() + (this.mutator ? ` · ⚡ ${MUTATORS[this.mutator]}` : ''); } get drifting() { return this.mutator === 'drift' || this.alwaysDrift; }
  abstract setup(round: number): void; abstract tick(dt: number): void;
  start() { this.setup(0); this.applyMutator(0); }
  protected resetMutator() { const f = this.c.scene.fog as THREE.FogExp2 | null; if (f && this.fogBase >= 0) f.density = this.fogBase; this.fogBase = -1; const p = this.c.player; p.gravity = 14; p.jumpV = p.jumpBase; p.speedScale = 1; }
  protected applyMutator(r: number) {
    this.resetMutator(); this.mutator = ''; if (r === 0 || !this.allowed.length) return; const m = this.allowed[Math.floor(this.rand() * this.allowed.length)]; this.mutator = m; const p = this.c.player;
    if (m === 'fog') { const f = this.c.scene.fog as THREE.FogExp2 | null; if (f) { this.fogBase = f.density; f.density *= 2.6; } }
    else if (m === 'rush') { this.totalTime *= 0.8; this.timeLeft *= 0.8; }
    else if (m === 'lowgrav') { p.gravity = 5; p.jumpV = p.jumpBase * 1.2; }
    else if (m === 'hazards') { for (let i = 0; i < 5 + r; i++) { const pt = this.pickPoint(8); const h = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.12, 24), glowMat(0xff4455)); h.position.set(pt.x, 0.12, pt.z); h.userData.hazard = true; (h.material as THREE.MeshBasicMaterial).transparent = true; (h.material as THREE.MeshBasicMaterial).opacity = 0.55; h.add(halo(0xff4455, 6)); this.group.add(h); } }
    this.c.toast(`⚡ Mutator: ${MUTATORS[m]}`);
  }
  update(dt: number) { if (this.done) return; this.t += dt; this.elapsed += dt; this.timeLeft -= dt; this.hazCool -= dt; const P = this.c.player.pos;
    this.group.children.forEach((m, i) => { if (m.userData.hazard) { m.scale.setScalar(1 + Math.sin(this.t * 4 + i) * 0.08); if (this.hazCool <= 0 && Math.hypot(m.position.x - P.x, m.position.z - P.z) < 2.3 && P.y < 2.6) { this.hazCool = 1.5; this.timeLeft -= 4; this.c.sfx('fail'); this.c.toast('❄ Ice patch! -4s'); } return; } m.rotation.y += dt; m.position.y += Math.sin(this.t * 2 + i) * 0.003; if (this.drifting && m.userData.mover) { m.position.x += Math.cos(this.t * 0.7 + i * 1.9) * dt * 2.6; m.position.z += Math.sin(this.t * 0.7 + i * 1.3) * dt * 2.6; } }); this.tick(dt); if (this.timeLeft <= 0 && !this.done) this.fail(); }
  protected fail() { this.done = true; this.failed = true; this.stars = this.round >= 1 ? 1 : 0; this.c.sfx('fail'); this.c.toast(this.round >= 1 ? 'Time up! Partial credit. Press R to retry.' : 'Time up! Press R to retry.'); }
  protected nextRound() { this.round++; const left = this.timeLeft / this.totalTime; if (this.round >= this.rounds) { this.done = true; this.stars = left > 0.5 ? 3 : left > 0.2 ? 2 : 1; this.c.sfx('win'); this.c.toast(`${this.title} complete! ${'★'.repeat(this.stars)}`); } else { this.c.toast(`Round ${this.round + 1} of ${this.rounds}`); this.clear(); this.setup(this.round); this.applyMutator(this.round); } }
  protected clear() { while (this.group.children.length) this.group.remove(this.group.children[0]); }
  protected timer(sec: number) { this.totalTime = sec * this.c.timeScale; this.timeLeft = this.totalTime; }
  protected pickPoint(minDist = 10) { const pts = this.c.world.points; for (let i = 0; i < 20; i++) { const p = pts[Math.floor(this.rand() * pts.length)].clone(); if (p.distanceTo(this.c.player.pos) > minDist) return p; } return pts[0].clone(); }
  dispose() { this.resetMutator(); this.c.scene.remove(this.group); }
}

class Collect extends Base {
  left = 0; targets: THREE.Object3D[] = []; chain = 0; lastPick = -99; sinceLast = 0;
  constructor(id: MinigameId, c: Ctx, private color: number, private base: number, private radius: number, private hunt = false) { super(id, c); this.alwaysDrift = !hunt; this.hint = hunt ? 'Ornaments are hidden. Use the Hot/Cold meter; a blue arrow appears if you are stuck for 12 seconds.' : 'Mugs wander off! Grab several in a row for chain bonus time.'; }
  targetPositions() { if (this.hunt && this.sinceLast < 12 && !this.c.ab?.sight) return []; return this.targets.filter(m => m.visible).map(m => m.position); }
  private warm() { let d = 1e9; for (const m of this.targets) if (m.visible) d = Math.min(d, Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z)); return d < 12 ? 'Hot 🔥' : d < 30 ? 'Warm' : d < 60 ? 'Cool' : 'Cold ❄'; }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} left · ${this.hunt ? this.warm() + ' · ' : this.chain > 1 ? `chain x${this.chain} · ` : ''}${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  setup(r: number) { const n = this.base + r * 2 + Math.floor(this.c.level / 25); this.left = n; this.targets = []; this.chain = 0; this.sinceLast = 0; this.timer(40 + n * 9);
    for (let i = 0; i < n; i++) { const p = this.pickPoint(6 + r * 8); p.y = 1.3; const m = this.id === 'cocoa-run' ? mug(this.color) : ornament(this.color); m.position.copy(p); m.userData.mover = true; this.group.add(m); this.targets.push(m); const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 40, 6), new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: this.hunt ? 0.12 : 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.set(p.x, 20, p.z); this.group.add(beam); m.userData.beam = beam; } }
  tick(dt: number) { this.sinceLast += dt; for (const m of this.targets) { if (!m.visible) continue; const beam = m.userData.beam as THREE.Mesh; if (this.drifting) { beam.position.x = m.position.x; beam.position.z = m.position.z; } const d = Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z); if (d < this.radius) { m.visible = false; beam.visible = false; this.c.burst(m.position, this.color); this.left--; this.sinceLast = 0; this.c.sfx('pickup'); this.chain = this.t - this.lastPick < 6 ? this.chain + 1 : 1; this.lastPick = this.t; if (this.chain >= 2) { this.timeLeft = Math.min(this.totalTime, this.timeLeft + 2); this.c.toast(`Chain x${this.chain}! +2s`); } else this.c.toast('✓'); } } if (this.left <= 0) this.nextRound(); }
}

class Targets extends Base {
  left = 0; rings: THREE.Object3D[] = []; decoys: THREE.Object3D[] = []; balls: { m: THREE.Mesh; v: THREE.Vector3 }[] = [];
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} rings · ${Math.max(0, this.timeLeft).toFixed(0)}s (click to throw)`; }
  setup(r: number) { const n = 5 + r * 2 + Math.floor(this.c.level / 30); this.left = n; this.timer(35 + n * 6); this.rings = []; this.decoys = [];
    for (let i = 0; i < n; i++) { const a = this.rand() * 6.28; const d = 14 + this.rand() * 22 + r * 4; const m = pulseRing(0xffe066, 1.1); m.position.set(this.c.player.pos.x + Math.cos(a) * d, 2.5 + this.rand() * 6, this.c.player.pos.z + Math.sin(a) * d); m.userData.mover = true; this.group.add(m); this.rings.push(m); }
    for (let i = 0; i < 2 + r; i++) { const a = this.rand() * 6.28, d = 14 + this.rand() * 20; const m = pulseRing(0xff3b4a, 1.1); m.position.set(this.c.player.pos.x + Math.cos(a) * d, 2.5 + this.rand() * 6, this.c.player.pos.z + Math.sin(a) * d); m.userData.mover = true; this.group.add(m); this.decoys.push(m); } }
  hint = 'Gold rings score; RED decoy rings cost 5 seconds. Hold to charge, release to throw, aim a little high.'; targetPositions() { return this.rings.filter(r => r.visible).map(r => r.position); }
  click(power = 1) { this.c.sfx('throw'); const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff })); m.position.copy(this.c.player.pos); this.c.scene.add(m); this.balls.push({ m, v: this.c.player.dir().multiplyScalar(18 + 14 * Math.min(1.6, Math.max(0.4, power))) }); }
  tick(dt: number) { for (const b of this.balls) { b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); for (const r of this.rings) if (r.visible && r.position.distanceTo(b.m.position) < 1.6) { r.visible = false; this.c.burst(r.position, 0xffe066); this.left--; this.c.sfx('hit'); this.c.toast('★'); }
      for (const r of this.decoys) if (r.visible && r.position.distanceTo(b.m.position) < 1.6) { r.visible = false; this.c.burst(r.position, 0xff3b4a); this.timeLeft -= 5; this.c.sfx('fail'); this.c.toast('✖ Decoy ring! -5s'); } }
    this.balls = this.balls.filter(b => { const keep = b.m.position.y > 0 && this.t >= 0; if (!keep || b.m.position.length() > 400) { this.c.scene.remove(b.m); return false; } return true; }); if (this.left <= 0) this.nextRound(); }
  dispose() { this.balls.forEach(b => this.c.scene.remove(b.m)); super.dispose(); }
}

class Rhythm extends Base {
  allowed = ['rush']; hits = 0; need = 0; tried = 0; last = -1; combo = 0; hint = 'Press SPACE when the ring on screen lines up with the lights pulsing. Combos of 5 score double.';
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.hits}/${this.need} in time · press SPACE on the beat`; }
  setup(r: number) { this.need = 10 + r * 4; this.hits = 0; this.tried = 0; this.timer(30 + this.need * 2.2); }
  press(code: string) { if (code !== 'Space' || this.done) return; const p = (this.c.beatPos() / 2) % 1; const off = Math.min(p, 1 - p); if (off < 0.16 * (this.c.ab?.rhythm ?? 1)) { this.combo++; this.hits += this.combo >= 5 ? 2 : 1; this.c.sfx('hit'); this.c.toast(this.combo >= 5 ? `Perfect! x${this.combo} combo` : 'Perfect!'); } else { this.combo = 0; this.hits = Math.max(0, this.hits - 1); this.c.sfx('miss'); this.c.toast('Off beat'); } if (this.hits >= this.need) this.nextRound(); }
  tick() { /* beat-driven */ }
}

class Delivery extends Base {
  carrying = false; goal = 0; left = 0; pick!: THREE.Mesh; drop!: THREE.Mesh; allowed = ['fog', 'lowgrav', 'rush']; hint = 'Green beacon: pick up. Red beacon: deliver. Carrying slows you down, so plan your route.'; targetPositions() { return [this.carrying ? this.drop.position : this.pick.position]; }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} gifts left · ${this.carrying ? 'deliver to the RED beacon' : 'grab at the GREEN beacon'} · ${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  setup(r: number) { this.left = 3 + r; this.timer(60 + this.left * 20); this.spawn(); }
  private spawn() { this.group.clear(); const mk = (c: number, p: THREE.Vector3) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(p.x, 15, p.z); const h = halo(c, 7); h.position.y = -14; m.add(h); const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), shiny(c)); box.position.y = -14; m.add(box); this.group.add(m); return m; };
    const hs = this.c.world.houses.length ? this.c.world.houses : this.c.world.points; this.pick = mk(0x44ff66, this.pickPoint(8)); this.drop = mk(0xff4455, hs[Math.floor(this.rand() * hs.length)]); this.carrying = false; this.pick.visible = true; this.drop.visible = false; }
  tick() { const d = (m: THREE.Mesh) => Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z);
    if (!this.carrying && d(this.pick) < 2.4) { this.c.burst(this.pick.position.clone().setY(1), 0x44ff66); this.carrying = true; this.pick.visible = false; this.drop.visible = true; this.c.player.speedScale = 0.72; this.c.sfx('pickup'); this.c.toast('Got the gift! It is heavy: you move slower.'); }
    else if (this.carrying && d(this.drop) < 2.6) { this.c.burst(this.drop.position.clone().setY(1), 0xff4455); this.left--; this.c.player.speedScale = 1; this.c.sfx('pickup'); this.c.toast('Delivered! 🎁'); if (this.left <= 0) this.nextRound(); else this.spawn(); } }
}

class Sequence extends Base {
  allowed = ['fog', 'hazards', 'rush', 'lowgrav'];
  nodes: THREE.Object3D[] = []; next = 0; n = 0; hint = 'Touch the big glowing node, then the next one, in order.'; targetPositions() { return this.nodes[this.next] ? [this.nodes[this.next].position] : []; }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · next node ${this.next + 1}/${this.n} · ${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  setup(r: number) { this.n = 4 + r * 2; this.next = 0; this.timer(30 + this.n * 8); this.nodes = []; const c = this.pickPoint(10);
    for (let i = 0; i < this.n; i++) { const a = this.rand() * 6.28, d = 6 + this.rand() * 16; const col = new THREE.Color().setHSL(i / this.n, 0.9, 0.55).getHex(); const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.7), shiny(col))); m.add(halo(col, 3.4)); m.position.set(c.x + Math.cos(a) * d, 1.3, c.z + Math.sin(a) * d); this.group.add(m); this.nodes.push(m); } this.highlight(); }
  private highlight() { this.nodes.forEach((m, i) => m.scale.setScalar(i === this.next ? 1.8 : i < this.next ? 0.01 : 0.9)); }
  tick() { const m = this.nodes[this.next]; if (!m) return; if (Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z) < 1.9) { this.c.burst(m.position, 0x66ffcc); this.next++; this.c.sfx('pickup'); this.c.toast('Connected'); if (this.next >= this.n) this.nextRound(); else this.highlight(); } }
}

class Gates extends Base {
  allowed = ['fog', 'hazards', 'rush', 'lowgrav'];
  gates: THREE.Object3D[] = []; next = 0; hint = 'Run through the white gate; a new one lights up each time. Hold Shift.'; targetPositions() { return this.gates[this.next] ? [this.gates[this.next].position] : []; }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · gate ${this.next + 1}/${this.gates.length} · ${Math.max(0, this.timeLeft).toFixed(0)}s (hold SHIFT to sprint)`; }
  setup(r: number) { const n = 8 + r * 3; this.next = 0; this.gates = []; this.timer(24 + n * 4.5); let p = this.c.player.pos.clone(); let a = this.rand() * 6.28;
    for (let i = 0; i < n; i++) { a += (this.rand() - 0.5) * 1.2; p = new THREE.Vector3(Math.max(-this.c.world.size + 10, Math.min(this.c.world.size - 10, p.x + Math.cos(a) * 16)), 1.6, Math.max(-this.c.world.size + 10, Math.min(this.c.world.size - 10, p.z + Math.sin(a) * 16)));
      const m = pulseRing(i === 0 ? 0xffffff : 0x66ccff, 1.8); m.position.copy(p); this.group.add(m); this.gates.push(m); } }
  tick() { const m = this.gates[this.next]; if (!m) return; m.scale.setScalar(1 + Math.sin(this.t * 6) * 0.06); if (Math.hypot(m.position.x - this.c.player.pos.x, m.position.z - this.c.player.pos.z) < 2.6) { m.visible = false; this.c.burst(m.position, 0x66ccff); this.next++; this.c.sfx('beat'); if (this.next >= this.gates.length) this.nextRound(); } }
}

class Photo extends Base {
  marks: THREE.Object3D[] = []; left = 0; hint = 'Line the center dot up with a pink diamond within ~55m and click.'; targetPositions() { return this.marks.filter(m => m.visible).map(m => m.position); }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} to photograph · ${Math.max(0, this.timeLeft).toFixed(0)}s (aim + click)`; }
  setup(r: number) { const n = 3 + r; this.left = n; this.timer(40 + n * 14); this.marks = []; for (let i = 0; i < n; i++) { const p = this.pickPoint(14); p.y = 3 + this.rand() * 4; const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.9), shiny(0xff66cc))); m.add(halo(0xff66cc, 5, starTexture())); m.position.copy(p); m.userData.mover = true; this.group.add(m); this.marks.push(m); } }
  click() { const d = this.c.player.dir(); for (const m of this.marks) { if (!m.visible) continue; const to = m.position.clone().sub(this.c.player.pos); const dist = to.length(); if (dist < 55 && to.normalize().dot(d) > 0.985) { m.visible = false; this.c.burst(m.position, 0xff66cc); this.left--; this.c.sfx('pickup'); this.c.toast('📸 Nice shot!'); if (this.left <= 0) this.nextRound(); return; } } this.c.sfx('miss'); this.c.toast('Missed — line up the crosshair'); }
  tick() { /* click-driven */ }
}

/** Simon-style memory game: pylons flash in a sequence and you walk into them in the same order. */
class Match extends Base {
  allowed = ['rush', 'lowgrav', 'fog']; pads: THREE.Mesh[] = []; seq: number[] = []; phase: 'show' | 'input' = 'show'; showT = 0; input = 0; cool = 0; len = 0; lit = -1;
  hint = 'Watch the pylons flash, then walk into them in the same order. A wrong pylon replays the sequence (-5s).';
  targetPositions() { return this.phase === 'input' ? this.pads.map(p => p.position) : []; }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.phase === 'show' ? 'WATCH the pattern' : `repeat it: ${this.input}/${this.len}`} · ${Math.max(0, this.timeLeft).toFixed(0)}s`; }
  private cols = [0xff4455, 0x44ff88, 0x4aa8ff, 0xffd34a];
  setup(r: number) { this.len = 3 + r; this.timer(55 + this.len * 14); this.pads = []; const c = this.pickPoint(14);
    this.cols.forEach((col, i) => { const a = i * 1.5708 + 0.4; const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.2, 20), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, metalness: 0.4, roughness: 0.3 })); m.position.set(c.x + Math.cos(a) * 7, 1.6, c.z + Math.sin(a) * 7); m.add(halo(col, 6)); (m.children[0] as THREE.Sprite).visible = false; m.userData.col = col; this.group.add(m); this.pads.push(m); });
    this.seq = Array.from({ length: this.len }, () => Math.floor(this.rand() * 4)); this.replay(); }
  private replay() { this.phase = 'show'; this.showT = -1; this.input = 0; this.lit = -1; }
  private light(i: number, on: boolean) { const p = this.pads[i]; if (!p) return; (p.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 2.6 : 0.25; (p.children[0] as THREE.Sprite).visible = on; p.scale.y = on ? 1.35 : 1; }
  tick(dt: number) { this.cool -= dt;
    if (this.phase === 'show') { this.showT += dt; const step = Math.floor(this.showT / 0.85); const on = this.showT >= 0 && this.showT % 0.85 < 0.6 && step < this.len ? this.seq[step] : -1; if (on !== this.lit) { if (this.lit >= 0) this.light(this.lit, false); this.lit = on; if (on >= 0) { this.light(on, true); this.c.sfx('beat'); } } if (step >= this.len) { this.light(this.lit, false); this.lit = -1; this.phase = 'input'; this.input = 0; this.cool = 0.8; this.c.toast('Your turn!'); } return; }
    if (this.cool > 0) return; const P = this.c.player.pos;
    for (let i = 0; i < 4; i++) { const m = this.pads[i]; if (Math.hypot(m.position.x - P.x, m.position.z - P.z) > 2.2) continue; this.cool = 0.7;
      if (i === this.seq[this.input]) { this.light(i, true); setTimeout(() => this.light(i, false), 350); this.c.burst(m.position, m.userData.col); this.c.sfx('pickup'); this.input++; if (this.input >= this.len) this.nextRound(); }
      else { this.timeLeft -= 5; this.c.sfx('fail'); this.c.toast('Wrong pylon! Watch again. -5s'); this.replay(); } return; } }
  dispose() { super.dispose(); }
}

/** Plant light trees on glowing pads; the finished trees stay lit until the round ends. */
class Builder extends Base {
  allowed = ['rush', 'lowgrav', 'hazards']; pads: THREE.Group[] = []; left = 0; hint = 'Stand on a glowing pad (within a few steps) and Act (click or tap) to plant a light tree.';
  targetPositions() { return this.pads.filter(p => p.userData.open).map(p => p.position); }
  info() { return `${this.title} — round ${this.round + 1}/${this.rounds} · ${this.left} trees left to plant · ${Math.max(0, this.timeLeft).toFixed(0)}s (Act on a pad)`; }
  private tree(lit: boolean) { const g = new THREE.Group(); const col = lit ? 0x2fbf5a : 0x6e7f8a; for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.5 - i * 0.4, 1.7, 12), lit ? shiny(col) : new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 })); c.position.y = 1 + i * 1.1; g.add(c); } if (lit) { const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), shiny(0xffe066)); star.position.y = 4.5; g.add(star); g.add(halo(0xffe066, 5)); const bulbs = [0xff4455, 0x4aa8ff, 0xffd34a, 0xff8cff]; for (let k = 0; k < 14; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), glowMat(bulbs[k % 4])); const a = k * 2.4, y = 0.8 + (k / 14) * 3; const r = 1.4 * (1 - (y - 0.6) / 4.2); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); g.add(b); } } return g; }
  setup(r: number) { const n = 4 + r; this.left = n; this.timer(50 + n * 12); this.pads = []; const c = this.pickPoint(10);
    for (let i = 0; i < n; i++) { const a = this.rand() * 6.28, d = 6 + this.rand() * 22; const g = new THREE.Group(); g.position.set(c.x + Math.cos(a) * d, 0.15, c.z + Math.sin(a) * d); const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.14, 8, 32), glowMat(0x66ffcc)); ring.rotation.x = Math.PI / 2; g.add(ring); const ghost = this.tree(false); ghost.name = 'ghost'; g.add(ghost); g.userData.open = true; this.group.add(g); this.pads.push(g); } }
  click() { const P = this.c.player.pos; let best: THREE.Group | null = null, bd = 4.2; for (const p of this.pads) { if (!p.userData.open) continue; const d = Math.hypot(p.position.x - P.x, p.position.z - P.z); if (d < bd) { bd = d; best = p; } }
    if (!best) { this.c.sfx('miss'); this.c.toast('Stand closer to a glowing pad'); return; } best.userData.open = false; best.remove(best.getObjectByName('ghost')!); best.add(this.tree(true)); this.c.burst(best.position.clone().setY(2), 0x66ffcc); this.c.sfx('pickup'); this.left--; this.c.toast('🎄 Planted!'); if (this.left <= 0) this.nextRound(); }
  tick() { /* action-driven */ }
}

export function createMinigame(id: MinigameId, c: Ctx): Minigame {
  switch (id) {
    case 'ornament-hunt': return new Collect(id, c, 0xff3355, 5, 1.9, true);
    case 'cocoa-run': return new Collect(id, c, 0xc8803a, 7, 1.9);
    case 'light-match': return new Match(id, c);
    case 'light-builder': return new Builder(id, c);
    case 'snowball-targets': return new Targets(id, c);
    case 'light-sync': return new Rhythm(id, c);
    case 'gift-delivery': return new Delivery(id, c);
    case 'wire-untangle': return new Sequence(id, c);
    case 'sled-run': return new Gates(id, c);
    case 'photo-quest': return new Photo(id, c);
  }
}
