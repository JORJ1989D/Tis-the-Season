import * as THREE from 'three';
import { starTexture } from './textures';

/** Small particle bursts for pickups and hits. */
export class Bursts {
  private live: { pts: THREE.Points; vel: Float32Array; life: number }[] = [];
  constructor(private scene: THREE.Scene) {}
  burst(pos: THREE.Vector3, color: number, count = 28) {
    const p = new Float32Array(count * 3), v = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z; const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 2.2, s = 2 + Math.random() * 5; v[i * 3] = Math.cos(a) * s; v[i * 3 + 1] = e * s + 2; v[i * 3 + 2] = Math.sin(a) * s; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.7, map: starTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 1 }));
    pts.frustumCulled = false; this.scene.add(pts); this.live.push({ pts, vel: v, life: 0.9 });
  }
  update(dt: number) {
    this.live = this.live.filter(b => {
      b.life -= dt; const a = b.pts.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) { b.vel[i * 3 + 1] -= 9 * dt; a.setXYZ(i, a.getX(i) + b.vel[i * 3] * dt, Math.max(0.05, a.getY(i) + b.vel[i * 3 + 1] * dt), a.getZ(i) + b.vel[i * 3 + 2] * dt); }
      a.needsUpdate = true; (b.pts.material as THREE.PointsMaterial).opacity = Math.max(0, b.life / 0.9);
      if (b.life <= 0) { this.scene.remove(b.pts); b.pts.geometry.dispose(); (b.pts.material as THREE.Material).dispose(); return false; } return true;
    });
  }
}
