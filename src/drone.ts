import * as THREE from 'three';
import type { Landmark } from './world';
import type { Player } from './player';

const ss = (t: number) => t * t * (3 - 2 * t);

/** Automatic cinematic flyover: orbit each landmark for a few seconds, then glide to the next, and loop. */
export class DroneAuto {
  private stops: Landmark[]; private idx = 0; private t = 0; private phase: 'transit' | 'hold' = 'transit'; private from = new THREE.Vector3(); private fromLook = new THREE.Vector3(); private pos = new THREE.Vector3(); private look = new THREE.Vector3();
  onStop: (lm: Landmark, i: number, n: number) => void = () => {};
  constructor(landmarks: Landmark[]) { this.stops = landmarks; }
  /** Start from where the camera is now so the switch into drone view is a smooth lift-off. */
  reset(cam: THREE.PerspectiveCamera) { this.idx = 0; this.t = 0; this.phase = 'transit'; this.from.copy(cam.position); const d = new THREE.Vector3(); cam.getWorldDirection(d); this.fromLook.copy(cam.position).addScaledVector(d, 30); }
  private orbit(i: number, tau: number, out: THREE.Vector3) { const lm = this.stops[i]; const r = Math.min(70, Math.max(26, lm.dist * 0.8)); const h = Math.min(55, Math.max(22, lm.height * 0.9 + 14)); const a = i * 1.9 + tau * 0.28; out.set(lm.pos.x + Math.cos(a) * r, h + Math.sin(tau * 0.5) * 2, lm.pos.z + Math.sin(a) * r); }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    if (!this.stops.length) return; this.t += dt; const lm = this.stops[this.idx]; const target = new THREE.Vector3(lm.pos.x, lm.focusY * 0.6 + 2, lm.pos.z);
    if (this.phase === 'transit') { const T = 5.5; const s = ss(Math.min(1, this.t / T)); const end = new THREE.Vector3(); this.orbit(this.idx, 0, end); this.pos.lerpVectors(this.from, end, s); this.pos.y += Math.sin(s * Math.PI) * 8; this.look.lerpVectors(this.fromLook, target, s); if (this.t >= T) { this.phase = 'hold'; this.t = 0; this.onStop(lm, this.idx, this.stops.length); } }
    else { const H = 8; this.orbit(this.idx, this.t, this.pos); this.look.copy(target); if (this.t >= H) { this.from.copy(this.pos); this.fromLook.copy(this.look); this.idx = (this.idx + 1) % this.stops.length; this.phase = 'transit'; this.t = 0; } }
    this.pos.y = Math.max(6, this.pos.y); cam.position.copy(this.pos); cam.lookAt(this.look);
  }
}

/** Manual drone flight once the player takes over: look with the mouse or right-hand drag, move along the view direction. */
export class DroneFly {
  pos = new THREE.Vector3();
  begin(cam: THREE.PerspectiveCamera, player: Player) { this.pos.copy(cam.position); const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); player.yaw = e.y; player.pitch = e.x; }
  update(dt: number, player: Player, cam: THREE.PerspectiveCamera, size: number) {
    const k = player.keys, pad = player.gamepad(); if (pad.lx || pad.ly) player.look(pad.lx * 900 * dt, pad.ly * 900 * dt); const fw = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - player.touchMove.y - pad.y; const st = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + player.touchMove.x + pad.x;
    const up = (k.has('Space') || k.has('KeyE') || pad.jump ? 1 : 0) - (k.has('KeyC') || k.has('KeyQ') ? 1 : 0); const speed = 16 * (k.has('ShiftLeft') || pad.run ? 2.4 : 1);
    const f = new THREE.Vector3(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch)); const r = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    this.pos.addScaledVector(f, fw * speed * dt).addScaledVector(r, st * speed * dt); this.pos.y += up * speed * 0.7 * dt;
    const lim = size + 70; this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x)); this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z)); this.pos.y = Math.max(2.5, Math.min(140, this.pos.y));
    cam.position.copy(this.pos); cam.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
}
