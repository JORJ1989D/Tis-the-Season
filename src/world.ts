import * as THREE from 'three';
import { LightField } from './lights';
import { mulberry32 } from './rng';
import { snowTexture, asphaltTexture, woodTexture, needleTexture, facade } from './textures';
import type { SceneDef } from './types';

export type LandmarkKind = 'intro' | 'tree' | 'spire' | 'arch' | 'sculpture' | 'pond' | 'plaza' | 'house' | 'stall' | 'hall' | 'edge';
export interface Landmark { kind: LandmarkKind; label: string; pos: THREE.Vector3; dist: number; height: number; focusY: number }
export interface Obstacle { x: number; z: number; hw: number; hd: number }
export interface World { landmarks: Landmark[]; gifts: THREE.Mesh[]; golden: THREE.Mesh; dispose(): void; scene: THREE.Scene; lights: LightField; obstacles: Obstacle[]; size: number; spawn: THREE.Vector3; points: THREE.Vector3[]; houses: THREE.Vector3[]; snow: THREE.Points; sun: THREE.DirectionalLight; update(t: number): void }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildWorld(def: SceneDef, quality: 'low' | 'medium' | 'high'): World {
  const rand = mulberry32(def.seed); const R = (a: number, b: number) => a + rand() * (b - a);
  const size = 150; // half-extent; 300x300 explorable
  const skyHue = def.palette === 'warm' ? 0.07 : def.palette === 'cool' ? 0.6 : 0.72; const skyTint = new THREE.Color().setHSL(skyHue + (rand() - 0.5) * 0.05, 0.6, 0.035);
  const scene = new THREE.Scene(); scene.background = skyTint; scene.fog = new THREE.FogExp2(skyTint.clone().multiplyScalar(1.6).getHex(), quality === 'low' ? 0.014 : 0.009);
  scene.add(new THREE.HemisphereLight(0x8aa4e0, 0x39466a, 1.5));
  const sun = new THREE.DirectionalLight(0xb9c8ff, 1.1); sun.position.set(-60, 120, 40); scene.add(sun);
  if (quality !== 'low') { sun.castShadow = true; const ms = quality === 'high' ? 2048 : 1024; sun.shadow.mapSize.set(ms, ms); const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 320; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun.target); }
  const lights = new LightField(def.palette, rand); const obstacles: Obstacle[] = []; const points: THREE.Vector3[] = []; const houses: THREE.Vector3[] = []; const marks: Landmark[] = []; const counts: Record<string, number> = {};
  const mark = (kind: LandmarkKind, label: string, x: number, z: number, dist: number, height: number, focusY = 4, every = 1) => { counts[kind] = (counts[kind] ?? 0) + 1; if ((counts[kind] - 1) % every === 0) marks.push({ kind, label, pos: V(x, 0, z), dist, height, focusY }); };

  // snowy rolling ground
  const gGeo = new THREE.PlaneGeometry(size * 2, size * 2, 60, 60); gGeo.rotateX(-Math.PI / 2);
  const gp = gGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); const edge = Math.max(Math.abs(x), Math.abs(z)) / size; gp.setY(i, Math.sin(x * 0.05 + def.seed) * Math.cos(z * 0.04) * 0.6 * edge * edge * 6); }
  gGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(gGeo, (() => { const t = snowTexture().clone(); t.repeat.set(28, 28); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, emissive: 0x4a5c88, emissiveIntensity: 0.3, roughness: 0.8, metalness: 0 }); })())); (scene.children[scene.children.length - 1] as THREE.Mesh).receiveShadow = true;

  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.9 }); const leaf = new THREE.MeshStandardMaterial({ map: needleTexture(), color: 0xffffff, emissive: 0x06180e, roughness: 0.9, flatShading: true });
  const wallCols = [0xb89f84, 0xa6735a, 0x8c8f99, 0xc9b28a, 0x7e6a5e].map((c, i) => { const f = facade(def.seed % 97 + i, c); return new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.85 }); });
  const roofMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), color: 0x9aa4c0, roughness: 0.8 });
  const candyRed = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }); const glow = new THREE.MeshBasicMaterial({ color: 0xffd98a }); const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.95 });
  const snowman = (x: number, z: number) => { const g = new THREE.Group(); [[0.9, 0.9], [0.65, 2.0], [0.45, 2.85]].forEach(([r, y]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), snowMat); m.position.y = y; g.add(m); }); const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xff7a1a })); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.85, 0.5); g.add(nose); g.position.set(x, 0, z); scene.add(g); obstacles.push({ x, z, hw: 0.8, hd: 0.8 }); };
  const gift = (x: number, z: number) => { const c = [0xd62839, 0x1b998b, 0xf6ae2d, 0x5c7aea][Math.floor(rand() * 4)]; const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })); m.position.set(x, 0.35, z); const rib = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff })); rib.position.y = 0.2; m.add(rib); scene.add(m); };
  const bush = (x: number, z: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), leaf); m.position.set(x, 0.9, z); m.scale.y = 0.8; scene.add(m); obstacles.push({ x, z, hw: 1, hd: 1 }); const ring: THREE.Vector3[] = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.28; ring.push(V(x + Math.cos(a) * 1.25, 0.6 + (i % 4) * 0.35, z + Math.sin(a) * 1.25)); } lights.string(ring, 0.25, 'twinkle'); };
  const bench = (x: number, z: number, rot: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.7), wood); b.position.set(x, 0.55, z); b.rotation.y = rot; const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.1), wood); back.position.set(0, 0.35, -0.3); b.add(back); scene.add(b); obstacles.push({ x, z, hw: 1.2, hd: 1.2 }); };

  const tree = (x: number, z: number, h: number, decorate = true) => {
    const r = h * 0.32;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.16, h * 0.15, 6), wood); trunk.position.set(x, h * 0.07, z); scene.add(trunk);
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(r * (1 - i * 0.17), h * 0.36, 10), leaf); c.position.set(x, h * (0.22 + i * 0.16), z); c.rotation.y = i * 0.7; c.castShadow = true; scene.add(c); const sc = new THREE.Mesh(new THREE.ConeGeometry(r * (1 - i * 0.17) * 0.55, h * 0.12, 10), snowMat); sc.position.set(x, h * (0.22 + i * 0.16) + h * 0.12, z); scene.add(sc); }
    obstacles.push({ x, z, hw: r * 0.3, hd: r * 0.3 });
    if (h >= 20) mark('tree', h >= 30 ? 'The centerpiece tree' : 'Grand tree', x, z, h * 1.1 + 8, h * 0.45, h * 0.5);
    if (h > 12) { const star = new THREE.Mesh(new THREE.OctahedronGeometry(Math.max(0.4, h * 0.03)), new THREE.MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false })); star.position.set(x, h * 0.98, z); scene.add(star); for (let k = 0; k < 5; k++) gift(x + Math.cos(k * 1.3) * (r * 0.5 + 1), z + Math.sin(k * 1.3) * (r * 0.5 + 1)); }
    if (decorate) lights.spiral(x, h * 0.12, z, r * 0.95, h * 0.8, 4 + Math.floor(h / 4), 0.55, rand() < 0.5 ? 'twinkle' : 'chase');
  };
  const house = (x: number, z: number, w: number, d: number, h: number, rot: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallCols[Math.floor(rand() * wallCols.length)]); body.position.y = h / 2; body.castShadow = true; g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.5, 4), roofMat); roof.rotation.y = Math.PI / 4; roof.position.y = h + h * 0.25; g.add(roof);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.5, h * 0.2, 4), snowMat); cap.rotation.y = Math.PI / 4; cap.position.y = h + h * 0.44; g.add(cap);
    for (let i = 0; i < 3; i++) { const wd = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.15, h * 0.25), glow); wd.position.set(-w / 3 + i * w / 3, h * 0.55, d / 2 + 0.02); g.add(wd); }
    scene.add(g); obstacles.push({ x, z, hw: Math.max(w, d) / 2, hd: Math.max(w, d) / 2 });
    const c = Math.cos(rot), s = Math.sin(rot); const P = (lx: number, ly: number, lz: number) => V(x + lx * c + lz * s, ly, z - lx * s + lz * c);
    lights.string([P(-w / 2, h, d / 2), P(w / 2, h, d / 2), P(w / 2, h, -d / 2), P(-w / 2, h, -d / 2), P(-w / 2, h, d / 2)], 0.6, 'chase');
    lights.string([P(-w / 2, 0.3, d / 2 + 0.2), P(w / 2, 0.3, d / 2 + 0.2)], 0.5, 'twinkle');
    lights.string([P(-w / 2, h, d / 2), P(0, h * 1.5, d / 2), P(w / 2, h, d / 2)], 0.5, 'beat');
    for (let k = 0; k < 7; k++) { const lx = -w / 2 + (k + 0.5) * w / 7; lights.string([P(lx, h, d / 2 + 0.1), P(lx, h - 0.3 - (k % 3) * 0.35, d / 2 + 0.1)], 0.18, 'twinkle'); }
    if (rand() < 0.5) snowman(x + Math.cos(rot) * (w / 2 + 3) + Math.sin(rot) * (d / 2 + 2), z - Math.sin(rot) * (w / 2 + 3) + Math.cos(rot) * (d / 2 + 2));
    houses.push(P(0, 1, d / 2 + 2.5)); mark(w >= 30 ? 'hall' : 'house', w >= 30 ? 'Grand hall' : 'A decorated house', x, z, Math.max(w, d) + 14, h * 0.8 + 3, h * 0.55, 5);
  };
  const stall = (x: number, z: number, rot: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const b = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 2), wood); b.position.y = 0.6; g.add(b);
    const r = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0x8b1f2a })); r.rotation.y = Math.PI / 4; r.position.y = 2.6; g.add(r);
    for (const sx of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2), wood); p.position.set(sx, 1.1, 0.9); g.add(p); }
    scene.add(g); obstacles.push({ x, z, hw: 1.6, hd: 1.2 }); mark('stall', 'Market stalls', x, z, 16, 5, 1.5, 9);
    lights.string([V(x - 1.8, 2.2, z), V(x + 1.8, 2.2, z)], 0.35, 'twinkle', 0.3);
    const wr = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 6, 14), leaf); wr.position.set(0, 1.6, 1.05); g.add(wr);
  };
  const arch = (x: number, z: number, rot: number, w: number, h: number) => {
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14); const lx = Math.cos(a) * w / 2, ly = Math.sin(a) * h; pts.push(V(x + lx * Math.cos(rot), ly, z - lx * Math.sin(rot))); }
    lights.string(pts, 0.4, 'wave'); points.push(V(x, 1, z)); mark('arch', 'A tunnel of arching lights', x, z, 16, 5, 3, 7);
  };
  const spire = (x: number, z: number, h: number, w: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.4, w, h, 8), new THREE.MeshStandardMaterial({ color: 0x70717d, roughness: 0.6 })); m.position.set(x, h / 2, z); scene.add(m);
    const top = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, h * 0.25, 8), roofMat); top.position.set(x, h + h * 0.12, z); scene.add(top); obstacles.push({ x, z, hw: w, hd: w }); mark('spire', h >= 50 ? 'The tower of lights' : 'A spire of lights', x, z, h * 0.9 + 14, h * 0.6, h * 0.55);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; lights.string([V(x + Math.cos(a) * w * 1.02, 0.5, z + Math.sin(a) * w * 1.02), V(x + Math.cos(a) * w * 0.42, h, z + Math.sin(a) * w * 0.42)], 0.6, 'wave'); }
  };
  const lamp = (x: number, z: number) => { for (let k = 0; k < 8; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4), k % 2 ? snowMat : candyRed); p.position.set(x, 0.2 + k * 0.4, z); scene.add(p); } const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glow); bulb.position.set(x, 3.3, z); scene.add(bulb); if (quality !== 'low' && rand() < 0.25) { const l = new THREE.PointLight(0xffc27a, 12, 14); l.position.set(x, 3.2, z); scene.add(l); } };
  const forest = (n: number, minR: number) => { for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2; const r = R(minR, size - 6); tree(Math.cos(a) * r, Math.sin(a) * r, R(5, 11), rand() < 0.35); } };
  const road = (len: number, w: number, rot = 0, x = 0, z = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), (() => { const t = asphaltTexture().clone(); t.repeat.set(2, len / 12); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, emissive: 0x2a3350, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.1 }); })()); m.receiveShadow = true; m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, 0.05, z); scene.add(m); };
  const plaza = (r: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), (() => { const t = asphaltTexture().clone(); t.repeat.set(r / 5, r / 5); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xe6ecff, emissive: 0x303a58, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.2 }); })()); m.receiveShadow = true; m.rotation.x = -Math.PI / 2; m.position.y = 0.05; scene.add(m); mark('plaza', 'The main plaza', 0, 0, r * 1.1 + 10, 9, 2); };
  const pond = (x: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ color: 0x2a6694, roughness: 0.15, metalness: 0.5 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.08, z); scene.add(m); obstacles.push({ x, z, hw: r * 0.8, hd: r * 0.8 }); const ring: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; ring.push(V(x + Math.cos(a) * (r + 0.3), 0.3, z + Math.sin(a) * (r + 0.3))); } lights.string(ring, 0.6, 'wave'); mark('pond', 'A glowing pond', x, z, r * 1.5 + 8, 7, 0.5); };
  const sculpture = (x: number, z: number, kind: number) => { // animal-ish light sculptures built from bulb strings
    const pts: THREE.Vector3[][] = kind % 3 === 0 ? [[V(x - 2, 1, z), V(x + 2, 1, z), V(x + 2, 3, z), V(x - 2, 3, z), V(x - 2, 1, z)], [V(x + 2, 3, z), V(x + 3, 4.5, z), V(x + 3.6, 4, z)]] : kind % 3 === 1 ? [Array.from({ length: 21 }, (_, i) => V(x + Math.cos(i / 20 * 6.28) * 2.5, 3 + Math.sin(i / 20 * 6.28) * 2.5, z))] : [[V(x, 0.5, z), V(x, 6, z)], [V(x - 2, 4, z), V(x, 6, z), V(x + 2, 4, z)]];
    pts.forEach(p => lights.string(p, 0.35, 'beat')); points.push(V(x, 1, z)); mark('sculpture', 'A light sculpture', x, z, 14, 4.5, 3, 4);
  };

  // ---------- archetype layouts ----------
  const a = def.archetype;
  if (a === 'tree' || a === 'square' || a === 'market') {
    plaza(a === 'market' ? 42 : 34);
    if (a === 'tree') { const t = 38; tree(0, 0, t); for (let i = 0; i < 24; i++) lights.string([V(0, t * 0.96, 0), V(Math.cos(i / 24 * 6.28) * 14, 2, Math.sin(i / 24 * 6.28) * 14)], 0.5, 'wave'); const rink = new THREE.Mesh(new THREE.CircleGeometry(10, 32), new THREE.MeshStandardMaterial({ color: 0xaad8ff, roughness: 0.04, metalness: 0.7 })); rink.rotation.x = -Math.PI / 2; rink.position.set(24, 0.09, 0); scene.add(rink); }
    else tree(0, 0, 22);
    const n = a === 'market' ? 36 : 18; for (let i = 0; i < n; i++) { const ang = i / n * 6.28; const rr = 22 + (i % 2) * 8; stall(Math.cos(ang) * rr, Math.sin(ang) * rr, -ang + Math.PI / 2); }
    for (let i = 0; i < 8; i++) { const ang = i / 8 * 6.28 + 0.3; const rr = 62; house(Math.cos(ang) * rr, Math.sin(ang) * rr, R(14, 22), R(12, 16), R(10, 18), -ang + Math.PI / 2 + Math.PI); }
    spire(R(55, 70), R(-40, 40), 34, 4); forest(60, 75);
    for (let i = 0; i < 16; i++) { const ang = i / 16 * 6.28; lamp(Math.cos(ang) * 38, Math.sin(ang) * 38); }
  } else if (a === 'street' || a === 'drive') {
    road(size * 2, 12); const n = 12; for (let i = 0; i < n; i++) { const zz = -size + 18 + i * (size * 2 - 36) / (n - 1); house(-18, zz, R(11, 16), R(10, 14), R(7, 12), Math.PI / 2); house(18, zz, R(11, 16), R(10, 14), R(7, 12), -Math.PI / 2); if (i % 2 === 0) { tree(-10, zz + 6, R(5, 8)); tree(10, zz + 6, R(5, 8)); } arch(0, zz, 0, 12, 6); lamp(-7, zz + 8); lamp(7, zz + 8); }
    for (let i = 0; i < 6; i++) sculpture(i % 2 ? 30 : -30, -size + 40 + i * 50, i);
    forest(50, 40);
  } else if (a === 'garden' || a === 'zoo') {
    // winding path ringed by arches and sculptures
    for (let i = 0; i < 30; i++) { const t = i / 30 * 6.28; const rr = 70 + Math.sin(t * 3) * 18; const x = Math.cos(t) * rr, z = Math.sin(t) * rr; arch(x, z, -t, 8, 5); if (i % 3 === 0) sculpture(x * 1.25, z * 1.25, i); if (i % 2 === 0) tree(x * 0.8, z * 0.8, R(6, 12)); }
    pond(0, 0, 24); tree(0, 36, 14); forest(50, 90); house(-40, 20, 20, 14, 10, 0);
    for (let i = 0; i < 10; i++) lamp(Math.cos(i / 10 * 6.28) * 30, Math.sin(i / 10 * 6.28) * 30);
  } else if (a === 'tower') {
    spire(0, 0, 60, 6); for (let k = 0; k < 18; k++) { const ang = k / 18 * 6.28; lights.string([V(Math.cos(ang) * 6.2, 0.5, Math.sin(ang) * 6.2), V(Math.cos(ang) * 0.5, 62, Math.sin(ang) * 0.5)], 0.55, 'wave'); }
    plaza(40); for (let i = 0; i < 10; i++) { const ang = i / 10 * 6.28; house(Math.cos(ang) * 60, Math.sin(ang) * 60, R(14, 20), R(12, 16), R(12, 22), -ang + Math.PI / 2 + Math.PI); }
    for (let i = 0; i < 12; i++) sculpture(Math.cos(i / 12 * 6.28) * 28, Math.sin(i / 12 * 6.28) * 28, i); forest(60, 85);
  } else if (a === 'village') {
    for (let i = 0; i < 26; i++) { const ang = i * 2.399; const rr = 16 + Math.sqrt(i) * 14; house(Math.cos(ang) * rr, Math.sin(ang) * rr, R(8, 14), R(8, 12), R(6, 10), R(0, 6.28)); }
    tree(0, 0, 24); plaza(14); for (let i = 0; i < 10; i++) stall(Math.cos(i * 0.628) * 20, Math.sin(i * 0.628) * 20, -i * 0.628); forest(70, 80);
  } else if (a === 'water') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, 70), new THREE.MeshStandardMaterial({ color: 0x2a6694, roughness: 0.15, metalness: 0.5 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.06, -115); scene.add(sea); obstacles.push({ x: 0, z: -115, hw: size, hd: 35 });
    for (let i = 0; i < 14; i++) { const x = -90 + i * 14; const g = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 2.4), wood); g.position.set(x, 0.7, -95 - (i % 3) * 14); scene.add(g); lights.string([V(x - 3, 3, g.position.z), V(x, 6, g.position.z), V(x + 3, 3, g.position.z)], 0.35, 'beat'); points.push(V(x, 1, g.position.z)); }
    road(size * 2, 10, Math.PI / 2, 0, 20); for (let i = 0; i < 10; i++) { house(-120 + i * 26, 50, R(12, 18), R(10, 14), R(8, 16), Math.PI); arch(-120 + i * 26, 28, 0, 10, 5); } tree(0, 20, 26); forest(40, 70);
  } else { // castle
    const w = 40, h = 24; house(0, -30, w, 20, h, 0); spire(-24, -30, 36, 4); spire(24, -30, 36, 4); spire(0, -42, 44, 4.5);
    for (let i = 0; i < 20; i++) { const x = -60 + i * 6; lights.string([V(x, 0.4, 0), V(x, 0.4, 70)], 0.6, 'chase'); if (i % 4 === 0) tree(x, 12, R(8, 12)); }
    for (let i = 0; i < 18; i++) arch(0, 5 + i * 5, 0, 10, 5); pond(60, 40, 22); forest(60, 70); plaza(30);
  }

  // ---------- shared decoration pass ----------
  { // bushes, snowmen, benches, perimeter fence, mountains, road markings, plaza ring
    for (let i = 0; i < 24; i++) { const p = V(R(-size + 12, size - 12), 0, R(-size + 12, size - 12)); if (!obstacles.some(o => Math.abs(p.x - o.x) < o.hw + 3 && Math.abs(p.z - o.z) < o.hd + 3)) { if (i % 3 === 0) snowman(p.x, p.z); else bush(p.x, p.z); } }
    for (let i = 0; i < 8; i++) { const ang = i / 8 * 6.28 + 0.4; bench(Math.cos(ang) * 30, Math.sin(ang) * 30, -ang); }
    for (let side = 0; side < 4; side++) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 20; k++) { const t = -size + 4 + k * (size * 2 - 8) / 20; pts.push(side < 2 ? V(side ? size - 3 : -size + 3, 1.2, t) : V(t, 1.2, side === 2 ? size - 3 : -size + 3)); } lights.string(pts, 1.2, 'chase'); }
    const mountMat = new THREE.MeshBasicMaterial({ color: skyTint.clone().multiplyScalar(1.5).getHex(), fog: false });
    for (let i = 0; i < 18; i++) { const ang = i / 18 * 6.28 + rand() * 0.2; const hh = R(40, 90); const m = new THREE.Mesh(new THREE.ConeGeometry(R(35, 60), hh, 5), mountMat); m.position.set(Math.cos(ang) * 330, hh / 2 - 4, Math.sin(ang) * 330); scene.add(m); }
    if (a === 'street' || a === 'drive') for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 3), new THREE.MeshBasicMaterial({ color: 0xe8e2b0 })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.07, -size + 5 + i * 10); scene.add(m); }
  }
  // moon and aurora
  const moon = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false, toneMapped: false })); moon.position.set(-260, 210, -380); scene.add(moon);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.15, fog: false, depthWrite: false })); halo.position.copy(moon.position); scene.add(halo);
  let auroraMat: THREE.ShaderMaterial | null = null;
  if (def.palette === 'cool' || def.seed % 3 === 0) {
    auroraMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { t: { value: 0 }, hue: { value: def.palette === 'warm' ? 0.35 : 0.45 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform float t; uniform float hue; void main(){ float band = smoothstep(0.0,0.5,vUv.y)*smoothstep(1.0,0.5,vUv.y); float w = 0.5+0.5*sin(vUv.x*14.0+t*0.5+sin(vUv.x*5.0+t*0.3)*2.0); vec3 c = mix(vec3(0.1,0.9,0.5), vec3(0.4,0.3,0.9), vUv.y); gl_FragColor = vec4(c, band*w*0.35); }' });
    const au = new THREE.Mesh(new THREE.PlaneGeometry(700, 120, 1, 1), auroraMat); au.position.set(0, 170, -340); scene.add(au);
  }
  // Santa's sleigh: a lit silhouette crossing the sky
  const sleigh = new THREE.Group(); { const body = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 2.4), new THREE.MeshBasicMaterial({ color: 0xc8102e, toneMapped: false })); sleigh.add(body); for (let k = 0; k < 4; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false })); d.position.set(-6 - k * 2.2, 0.3, 0); sleigh.add(d); } scene.add(sleigh); }

  // passive collectible gifts (20 per scene) plus one golden secret gift
  const giftMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.4 });
  const gifts: THREE.Mesh[] = []; const anchors: THREE.Vector3[] = []; for (let tries = 0; tries < 400 && anchors.length < 60; tries++) { const c = V(R(-size + 14, size - 14), 0, R(-size + 14, size - 14)); if (!obstacles.some(o => Math.abs(c.x - o.x) < o.hw + 3 && Math.abs(c.z - o.z) < o.hd + 3)) anchors.push(c); }
  for (let i = 0; i < 20 && anchors.length; i++) { const p = anchors[Math.floor(rand() * anchors.length)]; const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), giftMat([0xff4d6d, 0x4dd2ff, 0x7dff6d, 0xffb84d][i % 4])); m.position.set(p.x + R(-3, 3), 0.9, p.z + R(-3, 3)); scene.add(m); gifts.push(m); }
  const golden = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshBasicMaterial({ color: 0xffd700, toneMapped: false })); { const gp2 = anchors.length ? anchors[Math.floor(rand() * anchors.length)] : V(20, 0, 20); golden.position.set(-gp2.x * 0.9, 1.2, -gp2.z * 0.9); scene.add(golden); }
  // scatter collectible anchor points
  for (let i = 0; i < 40; i++) points.push(V(R(-size + 15, size - 15), 1, R(-size + 15, size - 15)));
  // keep points out of buildings
  const safe = (p: THREE.Vector3) => !obstacles.some(o => Math.abs(p.x - o.x) < o.hw + 1.5 && Math.abs(p.z - o.z) < o.hd + 1.5);
  const safePts = points.filter(safe); points.length = 0; points.push(...safePts);

  // falling snow
  const sn = quality === 'low' ? 1500 : quality === 'medium' ? 4000 : 9000; const sp = new Float32Array(sn * 3);
  for (let i = 0; i < sn; i++) { sp[i * 3] = R(-size, size); sp[i * 3 + 1] = R(0, 40); sp[i * 3 + 2] = R(-size, size); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.85, depthWrite: false })); scene.add(snow);

  // sky dome with horizon glow and twinkling stars
  const sky = new THREE.Mesh(new THREE.SphereGeometry(650, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: skyTint.clone().multiplyScalar(0.55) }, hor: { value: skyTint.clone().multiplyScalar(4.5).lerp(new THREE.Color(0.25, 0.3, 0.55), 0.35) } },
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 hor; void main(){ float h=clamp(vP.y,0.0,1.0); gl_FragColor=vec4(mix(hor, top, pow(h,0.55)),1.0); }' })); sky.renderOrder = -10; scene.add(sky);
  const NS = 700; const st = new Float32Array(NS * 3), ph = new Float32Array(NS); for (let i = 0; i < NS; i++) { const th = rand() * 6.28, el = 0.08 + rand() * 1.1; st[i * 3] = Math.cos(th) * Math.cos(el) * 600; st[i * 3 + 1] = Math.sin(el) * 600; st[i * 3 + 2] = Math.sin(th) * Math.cos(el) * 600; ph[i] = rand() * 6.28; }
  const stg = new THREE.BufferGeometry(); stg.setAttribute('position', new THREE.BufferAttribute(st, 3)); stg.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const starMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: 0 } }, vertexShader: 'attribute float ph; uniform float t; varying float a; void main(){ a=0.45+0.55*sin(t*1.5+ph*3.0); gl_PointSize=1.5+a*2.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ', fragmentShader: 'varying float a; void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c); if(d>0.5) discard; gl_FragColor=vec4(vec3(0.9,0.95,1.0), a*(1.0-d*2.0)); }' });
  scene.add(new THREE.Points(stg, starMat));

  lights.build(scene, quality === 'low' ? 6000 : quality === 'medium' ? 16000 : 40000, quality !== 'low');
  // order landmarks into a tour route: drop near-duplicates, cap the list, then walk greedily from the spawn point
  const spawnPt = V(0, 1.7, a === 'street' || a === 'drive' ? size - 20 : a === 'water' ? 95 : a === 'castle' ? 85 : 30);
  const cand = marks.filter(m => Math.abs(m.pos.x) < size - 6 && Math.abs(m.pos.z) < size - 6);
  const edgeKinds: Landmark[] = [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]].map(([fx, fz], k) => ({ kind: 'edge' as const, label: 'The festive grounds', pos: V(fx * size, 0, fz * size), dist: 30, height: 12, focusY: 3 + k * 0 }));
  const pool: Landmark[] = []; for (const m of cand) { const maxPer = m.kind === 'house' || m.kind === 'stall' || m.kind === 'arch' || m.kind === 'sculpture' ? 3 : 2; if (pool.filter(p => p.kind === m.kind).length < maxPer && !pool.some(p => p.pos.distanceTo(m.pos) < 20)) pool.push(m); }
  for (const e of edgeKinds) if (pool.length < 5 && !pool.some(p => p.pos.distanceTo(e.pos) < 30)) pool.push(e);
  while (pool.length < 4) pool.push(edgeKinds[pool.length % 4]);
  const picked = pool.slice(0, 11); const route: Landmark[] = []; let cur = spawnPt;
  while (picked.length) { let bi = 0, bd = 1e9; picked.forEach((m, i) => { const d = m.pos.distanceTo(cur); if (d < bd) { bd = d; bi = i; } }); const m = picked.splice(bi, 1)[0]; route.push(m); cur = m.pos; }
  const landmarks: Landmark[] = [{ kind: 'intro', label: 'Welcome', pos: V(0, 0, 0), dist: 85, height: 40, focusY: 6 }, ...route];
  let fr = 0; const update = (t: number) => {
    fr++; starMat.uniforms.t.value = t; if (auroraMat) auroraMat.uniforms.t.value = t; sleigh.position.set(-300 + ((t * 9) % 600), 120 + Math.sin(t * 0.4) * 10, -150 - Math.cos(t * 0.2) * 40); gifts.forEach((g, i) => { g.rotation.y = t + i; g.position.y = 0.9 + Math.sin(t * 2 + i) * 0.15; }); golden.rotation.y = t * 2;
    if (quality === 'low' && fr % 2) return; const p = sg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < sn; i++) { let y = p.getY(i) - 0.04 - (i % 5) * 0.006; if (y < 0) y = 40; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * 0.003 + 0.004); } p.needsUpdate = true; };
  const dispose = () => { scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose?.(); }); };
  return { landmarks, gifts, golden, dispose, scene, lights, obstacles, size, spawn: V(0, 1.7, a === 'street' || a === 'drive' ? size - 20 : a === 'water' ? 95 : a === 'castle' ? 85 : 30), points, houses, snow, sun, update };
}
