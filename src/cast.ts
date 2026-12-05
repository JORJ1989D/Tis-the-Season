import * as THREE from 'three';
import { buildCharacter, animateRig, CHARACTERS, DEFAULT_AVATAR, type Rig } from './characters';
import type { Obstacle } from './world';
import type { Player } from './player';

export type View = 'first' | 'third' | 'drone';
export const VIEW_LABEL: Record<View, string> = { first: 'First person', third: 'Third person', drone: 'Drone view' };
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
interface Npc { rig: Rig; id: string; x: number; z: number; tx: number; tz: number; wait: number; speed: number; face: number; phase: { p: number }; moving: number }

/** The player's chosen character, the wandering crowd of other characters, and the first / third person / drone camera. */
export class Cast {
  avatar: Rig | null = null; avatarId = DEFAULT_AVATAR; view: View = 'first'; private phase = { p: 0 }; private last = new THREE.Vector3(); face = 0; private vel = 0; npcs: Npc[] = []; private scene: THREE.Scene | null = null; suppress = false;
  attach(scene: THREE.Scene, id: string) { this.scene = scene; this.setAvatar(id); }
  detail = 1; avatarDetail = 1;
  setAvatar(id: string) { this.avatarId = id; if (!this.scene) return; if (this.avatar) this.scene.remove(this.avatar.group); this.avatar = buildCharacter(id, this.avatarDetail); this.avatar.group.visible = this.view !== 'first'; this.scene.add(this.avatar.group); }
  cycle(): View { this.view = this.view === 'first' ? 'third' : this.view === 'third' ? 'drone' : 'first'; if (this.avatar) this.avatar.group.visible = this.view !== 'first'; return this.view; }
  populate(scene: THREE.Scene, obstacles: Obstacle[], size: number, count: number, rand: () => number) {
    const pool = CHARACTERS.filter(c => c.id !== this.avatarId); const free = (x: number, z: number) => obstacles.every(o => Math.abs(x - o.x) > o.hw + 1.2 || Math.abs(z - o.z) > o.hd + 1.2);
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0, ok = false; for (let t = 0; t < 40 && !ok; t++) { x = (rand() * 2 - 1) * (size - 25); z = (rand() * 2 - 1) * (size - 25); ok = free(x, z) && Math.abs(x) > 5; } if (!ok) continue;
      const c = pool[Math.floor(rand() * pool.length)]; const rig = buildCharacter(c.id, this.detail); rig.group.position.set(x, 0, z); scene.add(rig.group);
      this.npcs.push({ rig, id: c.id, x, z, tx: x, tz: z, wait: rand() * 3, speed: 0.9 + rand() * 0.9, face: rand() * 6.28, phase: { p: rand() * 6 }, moving: 0 });
    }
  }
  update(dt: number, t: number, player: Player, camera: THREE.PerspectiveCamera, obstacles: Obstacle[], size: number, rand: () => number) {
    const free = (x: number, z: number) => Math.abs(x) < size - 12 && Math.abs(z) < size - 12 && obstacles.every(o => Math.abs(x - o.x) > o.hw + 0.8 || Math.abs(z - o.z) > o.hd + 0.8);
    for (const n of this.npcs) {
      if (n.wait > 0) { n.wait -= dt; n.moving = Math.max(0, n.moving - dt * 4); if (n.wait <= 0) { for (let k = 0; k < 12; k++) { const a = rand() * 6.28, d = 6 + rand() * 24; const nx = n.x + Math.cos(a) * d, nz = n.z + Math.sin(a) * d; if (free(nx, nz)) { n.tx = nx; n.tz = nz; break; } } } }
      else { const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz); if (d < 0.4) { n.wait = 1.5 + rand() * 4; } else { const st = Math.min(d, n.speed * dt * 1.6); const nx = n.x + dx / d * st, nz = n.z + dz / d * st; if (free(nx, nz)) { n.x = nx; n.z = nz; n.moving = Math.min(1, n.moving + dt * 4); n.face += angDiff(n.face, Math.atan2(dx, dz)) * Math.min(1, dt * 6); } else n.wait = 0.3; } }
      n.rig.group.position.set(n.x, 0, n.z); n.rig.group.rotation.y = n.face; animateRig(n.rig, t, n.moving * n.speed * 0.7, false, n.phase, dt);
    }
    const a = this.avatar; if (!a) return;
    const moved = Math.hypot(player.pos.x - this.last.x, player.pos.z - this.last.z); if (dt > 0 && moved > 0.0005) this.face += angDiff(this.face, Math.atan2(player.pos.x - this.last.x, player.pos.z - this.last.z)) * Math.min(1, dt * 10); else if (this.view === 'first') this.face = player.yaw + Math.PI;
    this.vel += ((dt > 0 ? moved / dt / 6 : 0) - this.vel) * Math.min(1, dt * 10); this.last.copy(player.pos);
    const air = player.pos.y > 1.75; a.group.position.set(player.pos.x, Math.max(0, player.pos.y - 1.7), player.pos.z); a.group.rotation.y = this.face; animateRig(a, t, Math.min(1.3, this.vel), air, this.phase, dt);
    a.group.visible = this.view !== 'first' && !this.suppress; if (this.view === 'first' || this.suppress) return;
    const dir = player.dir(); const focus = new THREE.Vector3(player.pos.x, Math.max(0, player.pos.y - 1.7) + a.height * 0.7, player.pos.z);
    if (this.view === 'third') { const dist = 1.6 + a.height * 1.25; const p = focus.clone().addScaledVector(dir, -dist); p.y = Math.max(0.5, p.y + 0.4); camera.position.copy(p); camera.lookAt(focus); }
    else { const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); const p = focus.clone().addScaledVector(fwd, -9 - (player.pitch + 1.4) * 4); p.y = 15 + (player.pitch + 1.4) * 6; camera.position.copy(p); camera.lookAt(focus.x, focus.y * 0.5, focus.z); }
  }
}
