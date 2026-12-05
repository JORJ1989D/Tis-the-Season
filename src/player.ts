import * as THREE from 'three';
import type { Obstacle } from './world';

export class Player {
  pos = new THREE.Vector3(0, 1.7, 0); yaw = 0; pitch = 0; keys = new Set<string>(); locked = false; vy = 0;
  sensitivity = 1; invertY = false; reducedMotion = false; touchMove = { x: 0, y: 0 }; touchActive = false; stepTimer = 0; onStep: () => void = () => {}; sprinting = false; speed = 0; speedScale = 1; gravity = 14; jumpV = 5.5; jumpBase = 5.5; abilitySpeed = 1; frozen = false;
  constructor(private cam: THREE.PerspectiveCamera, private dom: HTMLElement) {
    addEventListener('keydown', e => { this.keys.add(e.code); });
    addEventListener('keyup', e => { this.keys.delete(e.code); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    addEventListener('mousemove', e => { if (!this.locked) return; this.look(e.movementX, e.movementY); });
  }
  look(dx: number, dy: number) { this.yaw -= dx * 0.0022 * this.sensitivity; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - dy * 0.0022 * this.sensitivity * (this.invertY ? -1 : 1))); }
  gamepad() { const gp = (navigator.getGamepads?.() ?? []).find(g => g); if (!gp) return { x: 0, y: 0, lx: 0, ly: 0, jump: false, run: false, a: false }; const dz = (v: number) => Math.abs(v) < 0.15 ? 0 : v; return { x: dz(gp.axes[0] ?? 0), y: dz(gp.axes[1] ?? 0), lx: dz(gp.axes[2] ?? 0), ly: dz(gp.axes[3] ?? 0), jump: !!gp.buttons[0]?.pressed, run: !!gp.buttons[1]?.pressed || !!gp.buttons[10]?.pressed, a: !!gp.buttons[7]?.pressed }; }
  lock() { this.dom.requestPointerLock?.(); }
  dir() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  update(dt: number, obstacles: Obstacle[], size: number, speedMul = 1) {
    if (this.frozen) { this.speed = 0; this.sprinting = false; return; }
    const f = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const s = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const pad = this.gamepad(); if (pad.lx || pad.ly) this.look(pad.lx * 900 * dt, pad.ly * 900 * dt);
    const sp = (this.keys.has('ShiftLeft') || pad.run ? 11 : 6) * speedMul * this.speedScale * this.abilitySpeed; this.sprinting = sp > 7; const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const f2 = f + (-pad.y) + (-this.touchMove.y), s2 = s + pad.x + this.touchMove.x;
    let dx = (fx * f2 + -fz * s2) , dz = (fz * f2 + fx * s2); const l = Math.hypot(dx, dz); if (l > 0) { dx = dx / l * sp * dt; dz = dz / l * sp * dt; }
    const tryMove = (nx: number, nz: number) => { for (const o of obstacles) if (Math.abs(nx - o.x) < o.hw + 0.5 && Math.abs(nz - o.z) < o.hd + 0.5) return false; return Math.abs(nx) < size - 2 && Math.abs(nz) < size - 2; };
    if (tryMove(this.pos.x + dx, this.pos.z)) this.pos.x += dx; if (tryMove(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    if ((this.keys.has('Space') || pad.jump) && this.pos.y <= 1.701) this.vy = this.jumpV; this.vy -= this.gravity * dt; this.pos.y = Math.max(1.7, this.pos.y + this.vy * dt); if (this.pos.y <= 1.7) this.vy = 0;
    this.speed = l > 0 ? sp : 0; const grounded = this.pos.y <= 1.71; if (l > 0 && grounded) { this.stepTimer += dt * sp; if (this.stepTimer > 3.2) { this.stepTimer = 0; this.onStep(); } }
    const bob = this.reducedMotion || !(l > 0 && grounded) ? 0 : Math.sin(performance.now() * 0.012) * 0.04;
    this.cam.position.set(this.pos.x, this.pos.y + bob, this.pos.z); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
