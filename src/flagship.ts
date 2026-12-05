import * as THREE from 'three';
import type { LightField } from './lights';
import type { Obstacle, LandmarkKind } from './world';
import { glowTexture } from './textures';

/** A scripted moment: walk into the ring and the display performs. */
export interface Moment { x: number; z: number; r: number; title: string; text: string; seconds: number; ring: THREE.Mesh }
export interface Secret { pos: THREE.Vector3; mesh: THREE.Group }

export interface FlagCtx {
  scene: THREE.Scene; lights: LightField; obstacles: Obstacle[]; points: THREE.Vector3[]; rand: () => number; size: number;
  mark: (kind: LandmarkKind, label: string, x: number, z: number, dist: number, height: number, focusY?: number, every?: number) => void;
  free: (x: number, z: number, gap: number) => boolean; moments: Moment[]; animate: ((t: number) => void)[];
  arch: (x: number, z: number, rot: number, w: number, h: number) => void; spawnZ: number;
}

/** Displays with hand-built set pieces and a scripted moment. Every other display is a quick visit. */
export const FLAGSHIPS: Record<string, string> = {
  'kermit-tyree-farm': 'The hillside farm with Santa and dozens of inflatables',
  'rockefeller-center-christmas-tree': 'Skating rink, angels and the tree lighting ceremony',
  'dyker-heights-christmas-lights': 'A parade of giant nutcrackers',
  'longwood-gardens-christmas': 'The Fountain of Light',
  'lincoln-park-zoolights': 'Glowing animals that come alive',
  'christkindlmarket-chicago': 'The spinning Christmas pyramid',
  'denver-city-and-county-building-lights': 'A sweeping beacon tower',
  'blenheim-palace-illuminated': 'An ice castle with opening gates',
  'hong-kong-harbour-christmas': 'Drifting lantern boats on the harbour',
  'busch-gardens-christmas-town': 'A giant gingerbread house',
  'callaway-gardens-fantasy-in-lights': 'A tunnel of racing light'
};
export const isFlagship = (id: string) => id in FLAGSHIPS;

const lit = (c: number, e = 0.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.5 });
const glow = (c: number) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const halo = (c: number, s: number, y = 0) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(s); sp.position.y = y; return sp; };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const put = <T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); parent.add(o); return o; };
const box = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt: number, rb: number, h: number, m: THREE.Material, seg = 14) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const cone = (r: number, h: number, m: THREE.Material, seg = 14) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
const sph = (r: number, m: THREE.Material, w = 16, h = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), m);

export function buildFlagship(id: string, c: FlagCtx): boolean {
  const B = BUILDERS[id]; if (!B) return false;
  // find a free, open spot away from the spawn point
  let cx = 0, cz = 0, ok = false; const rr = c.rand;
  for (let t = 0; t < 80 && !ok; t++) { const a = rr() * 6.283, d = 45 + rr() * (c.size - 70); cx = Math.cos(a) * d; cz = Math.sin(a) * d; ok = c.free(cx, cz, 14) && Math.hypot(cx, cz - c.spawnZ) > 40 && Math.abs(cx) < c.size - 26 && Math.abs(cz) < c.size - 26; }
  if (!ok) { cx = c.size * 0.55; cz = -c.size * 0.45; }
  const g = new THREE.Group(); g.position.set(cx, 0, cz); c.scene.add(g); B(g, c, cx, cz); return true;
}

function moment(c: FlagCtx, x: number, z: number, r: number, title: string, text: string, seconds = 22) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.7, r, 40), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.12, z); ring.add(halo(0xffe066, r * 2.4)); c.scene.add(ring); c.moments.push({ x, z, r: r + 0.5, title, text, seconds, ring });
  c.animate.push(t => { const m = ring.material as THREE.MeshBasicMaterial; if (ring.visible) m.opacity = 0.45 + Math.sin(t * 3) * 0.25; });
  c.points.push(V(x, 1, z));
}
const wall = (c: FlagCtx, x: number, z: number, hw: number, hd: number) => c.obstacles.push({ x, z, hw, hd });

const BUILDERS: Record<string, (g: THREE.Group, c: FlagCtx, x: number, z: number) => void> = {
  'rockefeller-center-christmas-tree': (g, c, x, z) => {
    const rink = put(g, cyl(17, 17, 0.12, new THREE.MeshStandardMaterial({ color: 0xdff2ff, emissive: 0x3d6a9a, emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.2 }), 48), 0, 0.08, 0);
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, px = Math.cos(a) * 19, pz = Math.sin(a) * 19; const col = [0xff3355, 0xffffff, 0x4aa8ff][i % 3]; put(g, cyl(0.1, 0.12, 8, lit(0xcfd6e6, 0.2), 6), px, 4, pz); put(g, box(2.4, 1.3, 0.05, lit(col, 0.9)), px + 1.2 * Math.cos(a + 1.57), 7.4, pz + 1.2 * Math.sin(a + 1.57)).rotation.y = -a + 1.57; c.lights.string([V(x + px, 8, z + pz), V(x + px * 0.5, 4, z + pz * 0.5), V(x, 2.5, z)], 0.5, 'chase', 1); }
    for (const s of [-1, 1]) { const an = new THREE.Group(); put(an, cone(1, 5, lit(0xffd36b, 0.8)), 0, 2.5, 0); put(an, sph(0.7, lit(0xffe9b0, 0.8)), 0, 5.4, 0); put(an, box(4.5, 0.15, 1.6, lit(0xffd36b, 0.9)), 0, 4, -0.8).rotation.x = 0.5; put(an, cone(0.25, 2.2, lit(0xffd36b, 1)), 0.6 * s, 5.3, 1.2).rotation.x = 1.3; an.add(halo(0xffd36b, 9, 4)); put(g, an, s * 26, 0, 0); wall(c, x + s * 26, z, 1.5, 1.5); }
    wall(c, x, z, 17, 17); c.mark('flagship', 'The skating rink and angels', x, z, 52, 14, 3); void rink;
    moment(c, x, z + 24, 5, 'The Tree Lighting', 'Three, two, one… every light on the grounds blazes at once. Stand and enjoy the show!', 26);
  },
  'dyker-heights-christmas-lights': (g, c, x, z) => {
    for (let i = 0; i < 7; i++) { const n = new THREE.Group(); const px = (i - 3) * 9; const red = lit(0xc8102e, 0.5);
      put(n, box(3, 5, 2, red), 0, 3.6, 0); put(n, box(3.2, 0.6, 2.2, lit(0xffd36b, 0.9)), 0, 3.2, 0); put(n, box(0.9, 4, 0.9, lit(0xf3f3f3, 0.3)), -0.7, 0.9, 0); put(n, box(0.9, 4, 0.9, lit(0xf3f3f3, 0.3)), 0.7, 0.9, 0);
      put(n, sph(1.2, lit(0xf1c9a5, 0.35)), 0, 7.1, 0); put(n, cyl(1.1, 1.1, 1.9, lit(0x20232e, 0.2), 12), 0, 8.9, 0); put(n, sph(0.14, glow(0xffe066)), 0, 10, 0); put(n, box(0.3, 2.6, 0.3, lit(0xd0a14a, 0.6)), 2, 3.8, 0.3);
      put(n, sph(0.12, glow(0x111111)), -0.4, 7.3, 1.1); put(n, sph(0.12, glow(0x111111)), 0.4, 7.3, 1.1); put(n, box(0.9, 0.12, 0.1, lit(0xffffff, 0.3)), 0, 6.6, 1.15); n.add(halo(0xff8844, 12, 5)); put(g, n, px, 0, 0); wall(c, x + px, z, 1.7, 1.2);
      c.lights.scatter([V(x + px - 1.7, 1, z + 1.1), V(x + px + 1.7, 1, z + 1.1), V(x + px - 1.7, 6, z + 1.1), V(x + px + 1.7, 6, z + 1.1)], 'twinkle'); }
    c.lights.string(Array.from({ length: 8 }, (_, i) => V(x - 31.5 + i * 9, 11 - (i % 2) * 1.2, z + 1.5)), 0.5, 'wave', 2); c.mark('flagship', 'The nutcracker parade', x, z, 40, 6, 5);
    moment(c, x, z + 8, 4.5, 'Nutcracker Parade', 'The nutcrackers snap to attention as the whole street lights up in time!', 22);
  },
  'longwood-gardens-christmas': (g, c, x, z) => {
    const basin = new THREE.Mesh(new THREE.TorusGeometry(9, 0.6, 10, 48), lit(0x6fb0ff, 0.9)); basin.rotation.x = Math.PI / 2; put(g, basin, 0, 0.6, 0);
    const water = put(g, cyl(8.6, 8.6, 0.2, new THREE.MeshStandardMaterial({ color: 0x1f4a7a, emissive: 0x0d2a4a, emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.5 }), 40), 0, 0.5, 0);
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, d = k ? 5 : 0, h = k ? 7 : 14; c.lights.spiral(x + Math.cos(a) * d, 0.8, z + Math.sin(a) * d, 1.6, h, 5, 0.35, k % 2 ? 'wave' : 'rainbow'); const jet = cyl(0.05, 0.4, h, glow(0x9fd0ff), 8); jet.material = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }); put(g, jet, Math.cos(a) * d, h / 2, Math.sin(a) * d); c.animate.push(t => { jet.scale.y = 0.85 + Math.sin(t * 2 + k) * 0.15; }); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; c.arch(x + Math.cos(a) * 16, z + Math.sin(a) * 16, -a, 4.5, 4); }
    wall(c, x, z, 9, 9); c.mark('flagship', 'The Fountain of Light', x, z, 36, 10, 5); void water;
    moment(c, x, z + 13, 4.5, 'The Fountain Show', 'The jets leap and dance to the carol while the lights ripple outward.', 24);
  },
  'lincoln-park-zoolights': (g, c, x, z) => {
    const gl = (col: number) => lit(col, 0.8); const pts: THREE.Vector3[] = []; const bob: THREE.Object3D[] = [];
    const ele = new THREE.Group(); put(ele, sph(3, gl(0x7aa0ff), 20, 14), 0, 4.2, 0).scale.set(1.4, 1, 1); put(ele, sph(1.6, gl(0x7aa0ff)), 4, 5, 0); put(ele, cyl(0.45, 0.3, 4, gl(0x7aa0ff), 8), 5.5, 3.2, 0).rotation.z = 0.5; for (const [lx, lz] of [[-2.3, -1.2], [-2.3, 1.2], [2, -1.2], [2, 1.2]]) put(ele, cyl(0.6, 0.6, 3, gl(0x6a90ee), 8), lx, 1.5, lz); put(ele, sph(1.2, gl(0x8fb2ff)), 3.4, 5.6, 1.5).scale.set(0.2, 1, 1); put(ele, sph(1.2, gl(0x8fb2ff)), 3.4, 5.6, -1.5).scale.set(0.2, 1, 1); put(g, ele, -14, 0, 0); bob.push(ele);
    const gir = new THREE.Group(); put(gir, box(5, 2.2, 2, gl(0xffc94a)), 0, 5, 0); put(gir, cyl(0.45, 0.6, 6, gl(0xffc94a), 8), 2.2, 8.4, 0).rotation.z = -0.25; put(gir, sph(0.9, gl(0xffd96a)), 3, 11.6, 0); for (const [lx, lz] of [[-2, -0.7], [-2, 0.7], [2, -0.7], [2, 0.7]]) put(gir, cyl(0.25, 0.25, 4.2, gl(0xffb830), 6), lx, 2.1, lz); for (let k = 0; k < 6; k++) put(gir, sph(0.35, glow(0x8a4b00), 6, 5), -1.8 + k * 0.7, 5.4, 1.05); put(g, gir, 0, 0, 0); bob.push(gir);
    const pen = new THREE.Group(); put(pen, sph(1.6, gl(0xdfe9ff)), 0, 2.4, 0).scale.set(0.9, 1.5, 0.7); put(pen, sph(1.1, gl(0xfefefe)), 0, 3.4, 0.5).scale.set(0.9, 1.4, 0.4); put(pen, sph(0.7, gl(0x2a3350)), 0, 5.2, 0); put(pen, cone(0.25, 0.7, gl(0xff9a2a), 6), 0, 5.1, 0.7).rotation.x = Math.PI / 2; put(g, pen, 14, 0, 0); bob.push(pen);
    for (const o of bob) { const w = new THREE.Vector3(); o.getWorldPosition(w); void w; } for (const px of [-14, 0, 14]) { wall(c, x + px, z, 3.5, 2.5); for (let k = 0; k < 14; k++) pts.push(V(x + px + (Math.random() - 0.5) * 9, 0.6 + Math.random() * 9, z + (Math.random() - 0.5) * 4)); }
    c.lights.scatter(pts, 'twinkle'); c.animate.push(t => bob.forEach((o, i) => { o.position.y = Math.max(0, Math.sin(t * 2 + i * 2) * (animalPartyUntil > t ? 1.2 : 0.12)); o.rotation.y = Math.sin(t + i) * (animalPartyUntil > t ? 0.5 : 0.05); }));
    c.mark('flagship', 'The glowing animal herd', x, z, 44, 7, 5); animalPartyUntil = 0;
    moment(c, x, z + 11, 4.5, 'Animal Parade', 'The elephant, giraffe and penguin bounce along to the music!', 20); partyMoments.add(c.moments[c.moments.length - 1]);
  },
  'christkindlmarket-chicago': (g, c, x, z) => {
    const spin = new THREE.Group(); put(g, spin, 0, 0, 0); put(g, cyl(7.5, 8, 0.8, lit(0x6b3a1e, 0.2), 24), 0, 0.4, 0);
    for (let tier = 0; tier < 3; tier++) { const y = 1 + tier * 3.2, r = 7 - tier * 1.8; put(spin, cyl(r, r, 0.3, lit(0xc8102e, 0.5), 24), 0, y + 2.8, 0); put(spin, cone(r + 0.4, 1.8, lit(tier % 2 ? 0x2fbf5a : 0xc8102e, 0.5), 24), 0, y + 3.9, 0); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; put(spin, cyl(0.15, 0.15, 2.8, lit(0xffd36b, 0.8), 6), Math.cos(a) * (r - 0.4), y + 1.4, Math.sin(a) * (r - 0.4)); if (tier === 0) { const f = new THREE.Group(); put(f, sph(0.45, lit([0xffffff, 0xffd36b, 0xff6688][k % 3], 0.8)), 0, 1.6, 0); put(f, cone(0.5, 1.2, lit(0xc8102e, 0.5), 8), 0, 0.7, 0); put(spin, f, Math.cos(a + 0.2) * (r - 1.6), y + 0.4, Math.sin(a + 0.2) * (r - 1.6)); } } c.lights.spiral(x, y + 2.8, z, r, 1.2, 5, 0.3, 'chase'); }
    put(spin, sph(0.6, glow(0xffe066)), 0, 11.8, 0); spin.add(halo(0xffd36b, 10, 11.8)); wall(c, x, z, 8, 8);
    c.animate.push(t => { spin.rotation.y = t * (pyramidUntil > t ? 1.6 : 0.25); }); pyramidUntil = 0; c.mark('flagship', 'The Christmas pyramid', x, z, 36, 8, 6);
    moment(c, x, z + 12, 4.5, 'The Pyramid Spins', 'The Christmas pyramid whirls into motion as the carol swells!', 20); pyramidMoments.add(c.moments[c.moments.length - 1]);
  },
  'denver-city-and-county-building-lights': (g, c, x, z) => {
    const tower = cyl(3.2, 5.5, 62, new THREE.MeshStandardMaterial({ color: 0x8c93aa, roughness: 0.6 }), 12); put(g, tower, 0, 31, 0); put(g, cone(4, 9, lit(0xffd36b, 0.6), 12), 0, 66.5, 0); wall(c, x, z, 5.5, 5.5);
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; c.lights.string([V(x + Math.cos(a) * 5.6, 0.5, z + Math.sin(a) * 5.6), V(x + Math.cos(a) * 3.3, 60, z + Math.sin(a) * 3.3)], 0.6, 'wave'); }
    for (let k = 0; k < 6; k++) c.lights.spiral(x, 4 + k * 9, z, 5.6 - k * 0.45, 8, 2, 0.5, 'rainbow');
    const beam = new THREE.Mesh(new THREE.ConeGeometry(14, 90, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.geometry.translate(0, -45, 0); beam.rotation.z = Math.PI / 2 - 0.25; const bm = new THREE.Group(); bm.position.y = 62; bm.add(beam); g.add(bm); bm.add(halo(0xfff1b0, 16));
    c.animate.push(t => { bm.rotation.y = t * (beaconUntil > t ? 2.4 : 0.5); }); beaconUntil = 0; c.mark('flagship', 'The beacon tower', x, z, 70, 36, 30);
    moment(c, x, z + 12, 5, 'Beacon Sweep', 'The great beacon races around the sky and the whole square answers with light!', 22); beaconMoments.add(c.moments[c.moments.length - 1]);
  },
  'blenheim-palace-illuminated': (g, c, x, z) => {
    const stone = new THREE.MeshStandardMaterial({ color: 0xb9b3a4, roughness: 0.8, emissive: 0x2a2a30, emissiveIntensity: 0.4 }); const win: THREE.Vector3[] = [];
    put(g, box(30, 14, 8, stone), 0, 7, -6); for (const s of [-1, 1]) { put(g, cyl(3.4, 3.8, 22, stone, 12), s * 17, 11, -6); put(g, cone(4.4, 8, lit(0x3a63b8, 0.5), 12), s * 17, 26, -6); put(g, sph(0.4, glow(0xffe066)), s * 17, 30.6, -6); wall(c, x + s * 17, z - 6, 3.8, 3.8); }
    put(g, box(7, 9, 1, new THREE.MeshStandardMaterial({ color: 0x1a1d2a, emissive: 0xffc14a, emissiveIntensity: 0.9 })), 0, 4.5, -1.6); put(g, cone(5, 5, lit(0x3a63b8, 0.5), 4), 0, 16.5, -6).rotation.y = Math.PI / 4;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) win.push(V(x - 12 + k * 3.4, 3 + r * 4, z - 1.8)); c.lights.scatter(win, 'steady');
    c.lights.string([V(x - 15, 14, z - 1.8), V(x + 15, 14, z - 1.8)], 0.4, 'chase'); c.lights.string([V(x - 20, 0.5, z + 1), V(x - 20, 26, z - 6)], 0.5, 'wave'); c.lights.string([V(x + 20, 0.5, z + 1), V(x + 20, 26, z - 6)], 0.5, 'wave');
    for (let k = 0; k < 6; k++) { const a = Math.PI * k / 5; c.lights.string([V(x - 8, 0.5, z + 8 + k), V(x, 9 + Math.sin(a) * 2, z + 6 + k), V(x + 8, 0.5, z + 8 + k)], 0.5, 'rainbow', 1); }
    wall(c, x, z - 6, 15, 4.5); c.mark('flagship', 'The ice castle', x, z - 4, 60, 18, 12);
    moment(c, x, z + 10, 5, 'The Gates Open', 'The great doors glow open and a river of light pours down the lawn!', 24);
  },
  'hong-kong-harbour-christmas': (g, c, x, z) => {
    put(g, box(5, 0.4, 36, lit(0x6b4a2a, 0.15)), 0, 1.2, 0); for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { put(g, cyl(0.15, 0.15, 3, lit(0x4a3418, 0.1), 6), s * 2.4, 1.5, -16 + k * 4); } c.lights.string(Array.from({ length: 9 }, (_, k) => V(x - 2.4, 3.2 - (k % 2) * 0.4, z - 16 + k * 4)), 0.4, 'twinkle', 0.3); c.lights.string(Array.from({ length: 9 }, (_, k) => V(x + 2.4, 3.2 - (k % 2) * 0.4, z - 16 + k * 4)), 0.4, 'twinkle', 0.3);
    const boats: THREE.Group[] = []; for (let k = 0; k < 14; k++) { const b = new THREE.Group(); put(b, box(2.4, 0.5, 1.2, lit(0x8a2a2a, 0.3)), 0, 0.3, 0); const col = [0xff5577, 0xffd36b, 0x66ccff, 0xff9a4a][k % 4]; put(b, sph(0.55, glow(col)), 0, 1.1, 0); b.add(halo(col, 4, 1.1)); const a = k / 14 * 6.283; put(g, b, Math.cos(a) * (9 + (k % 3) * 3.5) + 14, 0.3, Math.sin(a) * (9 + (k % 3) * 3.5)); boats.push(b); }
    c.animate.push(t => boats.forEach((b, i) => { b.position.y = 0.3 + Math.sin(t * 1.3 + i) * 0.15; b.rotation.z = Math.sin(t + i) * 0.06; b.position.x += Math.cos(t * 0.3 + i) * 0.004; }));
    wall(c, x, z, 2.8, 18); c.mark('flagship', 'The lantern pier', x, z, 40, 6, 3);
    moment(c, x, z + 20, 4.5, 'Lanterns Rise', 'A swarm of lanterns lifts off the harbour into the night sky.', 22);
  },
  'busch-gardens-christmas-town': (g, c, x, z) => {
    const brown = lit(0x8a4f26, 0.35), icing = lit(0xffffff, 0.55); put(g, box(16, 8, 12, brown), 0, 4, 0); const roof = cone(12, 7, brown, 4); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.78); put(g, roof, 0, 11.5, 0);
    for (let k = 0; k < 9; k++) put(g, sph(0.7, lit([0xff3355, 0x2fbf5a, 0xffd36b][k % 3], 0.9)), -6.4 + k * 1.6, 8.3, 6.2); put(g, box(3.2, 5, 0.4, lit(0xc8102e, 0.6)), 0, 2.5, 6.2); for (const s of [-1, 1]) { put(g, box(2.2, 2.2, 0.3, lit(0xffd36b, 0.9)), s * 5, 4.5, 6.2); put(g, cyl(0.35, 0.35, 5, lit(0xff2a3c, 0.8), 8), s * 8.8, 2.5, 6.8); }
    for (let k = 0; k < 6; k++) { const gd = sph(0.6, lit([0xff3355, 0x66ccff, 0xffd36b][k % 3], 0.9)); put(g, gd, -5 + (k % 2) * 10, 0.6, 9 + Math.floor(k / 2) * 3); }
    c.lights.string([V(x - 8.5, 8.2, z + 6.5), V(x + 8.5, 8.2, z + 6.5)], 0.4, 'chase', 0.8); c.lights.string([V(x - 8.5, 12, z + 5), V(x, 18, z), V(x + 8.5, 12, z + 5)], 0.4, 'rainbow'); void icing; wall(c, x, z, 9, 7); c.mark('flagship', 'The gingerbread house', x, z + 5, 40, 9, 5);
    moment(c, x, z + 12, 4.5, 'The Gingerbread Door', 'The candy door swings open, filling the yard with sweet light.', 22);
  },
  'callaway-gardens-fantasy-in-lights': (g, c, x, z) => {
    for (let k = 0; k < 14; k++) { c.arch(x, z - 24 + k * 3.8, 0, 8 + (k % 2) * 1.2, 6.5); }
    for (let k = 0; k < 4; k++) { const a = k * 1.571, px = Math.cos(a) * 5, pz = Math.sin(a) * 5; void px; void pz; }
    put(g, cyl(1, 1, 12, lit(0xffd36b, 0.7), 8), 0, 6, 28); put(g, sph(1.4, glow(0xffe066)), 0, 12.8, 28); g.add(halo(0xffe066, 14)); g.children[g.children.length - 1].position.set(0, 12.8, 28);
    c.lights.spiral(x, 0.5, z + 28, 1.4, 12, 6, 0.3, 'rainbow'); wall(c, x, z + 28, 1.4, 1.4); c.mark('flagship', 'The tunnel of light', x, z, 50, 6, 4);
    moment(c, x, z + 20, 4.5, 'Tunnel Finale', 'A wave of color races down the tunnel and bursts at the far end!', 22);
  }
};

// Shared flags for animated set pieces; main.ts flips these when a moment fires.
export let animalPartyUntil = 0; export let pyramidUntil = 0; export let beaconUntil = 0;
const partyMoments = new Set<Moment>(), pyramidMoments = new Set<Moment>(), beaconMoments = new Set<Moment>();
export function momentTriggered(m: Moment, now: number) { const until = now + m.seconds; if (partyMoments.has(m)) animalPartyUntil = until; if (pyramidMoments.has(m)) pyramidUntil = until; if (beaconMoments.has(m)) beaconUntil = until; }

/** A hidden light switch somewhere off the beaten path in every display. */
export function buildSecret(c: FlagCtx): Secret {
  const rr = c.rand; let p = V(0, 0, 0);
  for (let t = 0; t < 120; t++) { const a = rr() * 6.283, d = 60 + rr() * (c.size - 75); p = V(Math.cos(a) * d, 0, Math.sin(a) * d); if (c.free(p.x, p.z, 4) && Math.abs(p.x) < c.size - 8 && Math.abs(p.z) < c.size - 8 && Math.hypot(p.x, p.z - c.spawnZ) > 55) break; }
  const m = new THREE.Group(); put(m, cyl(0.5, 0.7, 1.1, lit(0x6c7388, 0.2), 10), 0, 0.55, 0); const bt = put(m, sph(0.34, lit(0xff3344, 1.2)), 0, 1.3, 0); m.add(halo(0xff3344, 2.4, 1.3)); m.position.copy(p); c.scene.add(m);
  c.animate.push(t => { bt.scale.setScalar(1 + Math.sin(t * 4) * 0.12); }); c.obstacles.push({ x: p.x, z: p.z, hw: 0.5, hd: 0.5 });
  return { pos: p.clone().setY(1.2), mesh: m };
}
