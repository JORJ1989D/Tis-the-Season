import * as THREE from 'three';
import type { Obstacle } from './world';

export class Player {
  pos = new THREE.Vector3(0, 1.7, 0); yaw = 0; pitch = 0; keys = new Set<string>(); locked = false; vy = 0;
  constructor(private cam: THREE.PerspectiveCamera, private dom: HTMLElement) {
    addEventListener('keydown', e => { this.keys.add(e.code); });
    addEventListener('keyup', e => { this.keys.delete(e.code); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    addEventListener('mousemove', e => { if (!this.locked) return; this.yaw -= e.movementX * 0.0022; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - e.movementY * 0.0022)); });
  }
  lock() { this.dom.requestPointerLock?.(); }
  dir() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  update(dt: number, obstacles: Obstacle[], size: number, speedMul = 1) {
    const f = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const s = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sp = (this.keys.has('ShiftLeft') ? 11 : 6) * speedMul; const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let dx = (fx * f + -fz * s) , dz = (fz * f + fx * s); const l = Math.hypot(dx, dz); if (l > 0) { dx = dx / l * sp * dt; dz = dz / l * sp * dt; }
    const tryMove = (nx: number, nz: number) => { for (const o of obstacles) if (Math.abs(nx - o.x) < o.hw + 0.5 && Math.abs(nz - o.z) < o.hd + 0.5) return false; return Math.abs(nx) < size - 2 && Math.abs(nz) < size - 2; };
    if (tryMove(this.pos.x + dx, this.pos.z)) this.pos.x += dx; if (tryMove(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    if (this.keys.has('Space') && this.pos.y <= 1.701) this.vy = 5.5; this.vy -= 14 * dt; this.pos.y = Math.max(1.7, this.pos.y + this.vy * dt); if (this.pos.y <= 1.7) this.vy = 0;
    const bob = l > 0 && this.pos.y <= 1.71 ? Math.sin(performance.now() * 0.012) * 0.04 : 0;
    this.cam.position.set(this.pos.x, this.pos.y + bob, this.pos.z); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
