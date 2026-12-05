import * as THREE from 'three';
import { LightField } from './lights';
import { mulberry32 } from './rng';
import { QUALITY, type Quality } from './quality';
import { buildSky } from './sky';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture, snowTexture, asphaltTexture, woodTexture, needleTexture, facade, feltTexture } from './textures';
import { wobbleScene, snowMounds, wrappedPoints, makeSmoke, clayScene, type Look } from './cozy';
import type { SceneDef } from './types';
import { buildFlagship, buildSecret, type Moment, type Secret, type FlagCtx } from './flagship';

export type LandmarkKind = 'intro' | 'tree' | 'spire' | 'arch' | 'sculpture' | 'pond' | 'plaza' | 'house' | 'stall' | 'hall' | 'edge' | 'santa' | 'garage' | 'barn' | 'inflatable' | 'hillside' | 'flagship';
export interface Landmark { kind: LandmarkKind; label: string; pos: THREE.Vector3; dist: number; height: number; focusY: number }
export interface Obstacle { x: number; z: number; hw: number; hd: number }
export interface World { landmarks: Landmark[]; gifts: THREE.Mesh[]; golden: THREE.Mesh; dispose(): void; scene: THREE.Scene; lights: LightField; obstacles: Obstacle[]; size: number; spawn: THREE.Vector3; points: THREE.Vector3[]; houses: THREE.Vector3[]; santa: THREE.Vector3 | null; moments: Moment[]; secret: Secret; snow: THREE.Points; sun: THREE.DirectionalLight; update(t: number): void; focus: THREE.Vector3 }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildWorld(def: SceneDef, quality: Quality, look: Look = 'cozy'): World {
  const cozy = look !== 'classic';
  const cfg = QUALITY[quality];
  const rand = mulberry32(def.seed); const R = (a: number, b: number) => a + rand() * (b - a);
  const size = 150; // half-extent; 300x300 explorable
  const skyHue = def.palette === 'warm' ? 0.07 : def.palette === 'cool' ? 0.6 : 0.72; const skyTint = new THREE.Color().setHSL(skyHue + (rand() - 0.5) * 0.05, 0.6, 0.035);
  const scene = new THREE.Scene(); scene.background = skyTint; scene.fog = new THREE.FogExp2(skyTint.clone().multiplyScalar(1.6).getHex(), cfg.fog);
  scene.add(look === 'claymation' ? new THREE.HemisphereLight(0xb9b2dc, 0x7d5d4a, 2.0) : cozy ? new THREE.HemisphereLight(0x9aa6dc, 0x6b5042, 1.55) : new THREE.HemisphereLight(0x8aa4e0, 0x39466a, 1.5));
  const sun = new THREE.DirectionalLight(look === 'claymation' ? 0xffe2c4 : cozy ? 0xe6d3cf : 0xb9c8ff, look === 'claymation' ? 1.4 : 1.1); sun.position.set(-60, 120, 40); scene.add(sun);
  if (cfg.shadowMap > 0) { sun.castShadow = true; const ms = cfg.shadowMap; sun.shadow.mapSize.set(ms, ms); const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 320; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun.target); }
  let santaPos: THREE.Vector3 | null = null; const lights = new LightField(def.palette, rand, cfg.lightDensity); const obstacles: Obstacle[] = []; const points: THREE.Vector3[] = []; const houses: THREE.Vector3[] = []; const marks: Landmark[] = []; const counts: Record<string, number> = {};
  const mark = (kind: LandmarkKind, label: string, x: number, z: number, dist: number, height: number, focusY = 4, every = 1) => { counts[kind] = (counts[kind] ?? 0) + 1; if ((counts[kind] - 1) % every === 0) marks.push({ kind, label, pos: V(x, 0, z), dist, height, focusY }); };

  const chimneys: THREE.Vector3[] = [], steam: THREE.Vector3[] = []; const windowGlow = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb25a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 });
  // snowy ground: flat inside the playable square, rising into hills beyond it
  const sm = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hillH = (x: number, z: number) => { const m = Math.max(Math.abs(x), Math.abs(z)); const k = sm(size, size + 140, m); const farmRise = def.archetype === 'farm' ? Math.max(sm(80, 150, -x) * 30, sm(88, 150, x) * 26, sm(100, 150, -z) * 30) * (0.85 + 0.15 * Math.sin(x * 0.05 + z * 0.04)) : 0; if (k <= 0) return farmRise; const n = 0.55 + 0.25 * Math.sin(x * 0.012 + def.seed * 0.01) * Math.cos(z * 0.014 - def.seed * 0.02) + 0.12 * Math.sin(x * 0.037 + z * 0.029) + 0.08 * Math.sin(x * 0.09 - z * 0.07 + def.seed); return Math.max(farmRise, k * 34 * Math.max(0.05, n)); };
  const GS = 920; const gGeo = new THREE.PlaneGeometry(GS, GS, cfg.terrainSeg, cfg.terrainSeg); gGeo.rotateX(-Math.PI / 2);
  { const gp = gGeo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < gp.count; i++) gp.setY(i, hillH(gp.getX(i), gp.getZ(i))); gGeo.computeVertexNormals(); }
  const groundMesh = new THREE.Mesh(gGeo, (() => { const t = snowTexture().clone(); t.repeat.set(86, 86); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, emissive: 0x4a5c88, emissiveIntensity: 0.3, roughness: 0.8, metalness: 0 }); })()); groundMesh.receiveShadow = true; scene.add(groundMesh);

  const felt = (rep: number) => { const t = feltTexture().clone(); t.repeat.set(rep, rep); t.needsUpdate = true; return t; };
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.9 }); const leaf = new THREE.MeshStandardMaterial({ map: needleTexture(), color: 0xffffff, emissive: 0x06180e, roughness: 0.9, flatShading: !cozy, ...(cozy ? { bumpMap: felt(4), bumpScale: 2 } : {}) });
  const wallCols = [0xb89f84, 0xa6735a, 0x8c8f99, 0xc9b28a, 0x7e6a5e].map((c, i) => { const f = facade(def.seed % 97 + i, c); return new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: cozy ? 1.25 : 0.9, roughness: 0.85, ...(cozy ? { bumpMap: felt(6), bumpScale: 1.4 } : {}) }); });
  const roofMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), color: cozy ? 0xa89aa8 : 0x9aa4c0, roughness: 0.8, ...(cozy ? { bumpMap: felt(5), bumpScale: 1.6 } : {}) });
  const candyRed = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }); const glow = new THREE.MeshBasicMaterial({ color: 0xffd98a }); const snowMat = new THREE.MeshStandardMaterial({ color: cozy ? 0xfaf6f4 : 0xf4f8ff, roughness: 0.95, ...(cozy ? { bumpMap: felt(3), bumpScale: 2.2, emissive: 0x1c1816, emissiveIntensity: 0.4 } : {}) });
  const snowman = (x: number, z: number) => { const g = new THREE.Group(); [[0.9, 0.9], [0.65, 2.0], [0.45, 2.85]].forEach(([r, y]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), snowMat); m.position.y = y; g.add(m); }); const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xff7a1a })); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.85, 0.5); g.add(nose); g.position.set(x, 0, z); scene.add(g); obstacles.push({ x, z, hw: 0.8, hd: 0.8 }); };
  const gift = (x: number, z: number) => { const c = [0xd62839, 0x1b998b, 0xf6ae2d, 0x5c7aea][Math.floor(rand() * 4)]; const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })); m.position.set(x, 0.35, z); const rib = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff })); rib.position.y = 0.2; m.add(rib); scene.add(m); };
  const bush = (x: number, z: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), leaf); m.position.set(x, 0.9, z); m.scale.y = 0.8; scene.add(m); obstacles.push({ x, z, hw: 1, hd: 1 }); const ring: THREE.Vector3[] = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.28; ring.push(V(x + Math.cos(a) * 1.25, 0.6 + (i % 4) * 0.35, z + Math.sin(a) * 1.25)); } lights.string(ring, 0.25, 'twinkle'); const ring2: THREE.Vector3[] = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.28 + 0.5; ring2.push(V(x + Math.cos(a) * 1.0, 1.1 + (i % 3) * 0.3, z + Math.sin(a) * 1.0)); } lights.string(ring2, 0.22, 'sparkle'); };
  const bench = (x: number, z: number, rot: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.7), wood); b.position.set(x, 0.55, z); b.rotation.y = rot; const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.1), wood); back.position.set(0, 0.35, -0.3); b.add(back); scene.add(b); obstacles.push({ x, z, hw: 1.2, hd: 1.2 }); };

  const tree = (x: number, z: number, h: number, decorate = true) => {
    const r = h * 0.32;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.16, h * 0.15, 6), wood); trunk.position.set(x, h * 0.07, z); scene.add(trunk);
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(r * (1 - i * 0.17), h * 0.36, 10), leaf); c.position.set(x, h * (0.22 + i * 0.16), z); c.rotation.y = i * 0.7; c.castShadow = true; scene.add(c); const sc = new THREE.Mesh(new THREE.ConeGeometry(r * (1 - i * 0.17) * 0.55, h * 0.12, 10), snowMat); sc.position.set(x, h * (0.22 + i * 0.16) + h * 0.12, z); scene.add(sc); }
    obstacles.push({ x, z, hw: r * 0.3, hd: r * 0.3 });
    if (h >= 20) mark('tree', h >= 30 ? 'The centerpiece tree' : 'Grand tree', x, z, h * 1.1 + 8, h * 0.45, h * 0.5);
    if (h > 12) { const star = new THREE.Mesh(new THREE.OctahedronGeometry(Math.max(0.4, h * 0.03)), new THREE.MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false })); star.position.set(x, h * 0.98, z); scene.add(star); for (let k = 0; k < 5; k++) gift(x + Math.cos(k * 1.3) * (r * 0.5 + 1), z + Math.sin(k * 1.3) * (r * 0.5 + 1)); }
    if (decorate) { const orn: THREE.Vector3[] = []; const nO = Math.floor(h * 5); for (let k = 0; k < nO; k++) { const t = rand() * 0.9; const rr = r * (1 - t) * 1.04; const a = rand() * 6.28; orn.push(V(x + Math.cos(a) * rr, h * 0.12 + t * h * 0.8, z + Math.sin(a) * rr)); } lights.scatter(orn, 'sparkle'); lights.spiral(x, 0.2, z, r * 0.14, h * 0.14, 6, 0.3, 'wave'); }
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
    if (cozy) {
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, h * 0.35, 0.7), new THREE.MeshStandardMaterial({ color: 0x7a4a3a, roughness: 0.9, bumpMap: felt(2), bumpScale: 1.5 })); chim.position.set(w * 0.22, h * 1.15, -d * 0.15); g.add(chim); const cc = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.85), snowMat); cc.position.set(w * 0.22, h * 1.15 + h * 0.18, -d * 0.15); g.add(cc); chimneys.push(P(w * 0.22, h * 1.4, -d * 0.15));
      const wreath = new THREE.Group(); wreath.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 18), leaf)); const bow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), candyRed); bow.position.set(0, -0.42, 0.1); wreath.add(bow); wreath.position.set(0, Math.min(h * 0.38, 2.2), d / 2 + 0.06); g.add(wreath);
      if (cfg.detail > 0.1) for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(windowGlow); sp.position.set(-w / 3 + i * w / 3, h * 0.55, d / 2 + 0.3); sp.scale.setScalar(Math.max(2.4, w * 0.4)); g.add(sp); }
    }
    lights.string([P(-w / 2, h, d / 2), P(w / 2, h, d / 2), P(w / 2, h, -d / 2), P(-w / 2, h, -d / 2), P(-w / 2, h, d / 2)], 0.6, 'chase');
    lights.string([P(-w / 2, 0.3, d / 2 + 0.2), P(w / 2, 0.3, d / 2 + 0.2)], 0.5, 'twinkle');
    lights.string([P(-w / 2, h, d / 2), P(0, h * 1.5, d / 2), P(w / 2, h, d / 2)], 0.5, 'beat');
    for (let k = 0; k < 18; k++) { const lx = -w / 2 + (k + 0.5) * w / 18; lights.string([P(lx, h, d / 2 + 0.1), P(lx, h - 0.5 - (k % 4) * 0.45, d / 2 + 0.1)], 0.18, 'twinkle'); } // light curtain
    for (let i = 0; i < 3; i++) { const wx = -w / 3 + i * w / 3, ww = w * 0.09, wh = h * 0.16, wy = h * 0.55; lights.string([P(wx - ww, wy - wh, d / 2 + 0.12), P(wx + ww, wy - wh, d / 2 + 0.12), P(wx + ww, wy + wh, d / 2 + 0.12), P(wx - ww, wy + wh, d / 2 + 0.12), P(wx - ww, wy - wh, d / 2 + 0.12)], 0.3, 'twinkle'); } // window frames
    for (const [cx, cz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) lights.string([P(cx * w / 2, 0.3, cz * d / 2), P(cx * w / 2, h, cz * d / 2)], 0.5, 'wave'); // corner wraps
    for (const [cx, cz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) lights.string([P(cx * w / 2, h, cz * d / 2), P(0, h * 1.5, 0)], 0.55, 'chase'); // roof hips
    { const ring: THREE.Vector3[] = []; for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.28; ring.push(P(Math.cos(a) * 0.65, h * 0.22 + Math.sin(a) * 0.65, d / 2 + 0.2)); } lights.string(ring, 0.25, 'beat'); } // door wreath
    lights.string([P(-w / 2, 1, d / 2 + 0.5), P(w / 2, 1, d / 2 + 0.5)], 0.4, 'wave'); // porch rail
    if (rand() < 0.5) snowman(x + Math.cos(rot) * (w / 2 + 3) + Math.sin(rot) * (d / 2 + 2), z - Math.sin(rot) * (w / 2 + 3) + Math.cos(rot) * (d / 2 + 2));
    houses.push(P(0, 1, d / 2 + 2.5)); mark(w >= 30 ? 'hall' : 'house', w >= 30 ? 'Grand hall' : 'A decorated house', x, z, Math.max(w, d) + 14, h * 0.8 + 3, h * 0.55, 5);
  };
  const stall = (x: number, z: number, rot: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const b = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 2), wood); b.position.y = 0.6; g.add(b);
    const r = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0x8b1f2a })); r.rotation.y = Math.PI / 4; r.position.y = 2.6; g.add(r);
    for (const sx of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2), wood); p.position.set(sx, 1.1, 0.9); g.add(p); }
    if (cozy) steam.push(V(x, 1.5, z)); scene.add(g); obstacles.push({ x, z, hw: 1.6, hd: 1.2 }); mark('stall', 'Market stalls', x, z, 16, 5, 1.5, 9);
    lights.string([V(x - 1.8, 2.2, z), V(x + 1.8, 2.2, z)], 0.35, 'twinkle', 0.3);
    { const cs = Math.cos(rot), sn = Math.sin(rot); const Q = (lx: number, ly: number, lz: number) => V(x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs); lights.string([Q(-1.5, 1.25, 1.05), Q(1.5, 1.25, 1.05), Q(1.5, 1.25, -1.05), Q(-1.5, 1.25, -1.05), Q(-1.5, 1.25, 1.05)], 0.3, 'chase'); lights.string([Q(-2.1, 2.05, 1.5), Q(2.1, 2.05, 1.5)], 0.3, 'wave'); }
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
  const lamp = (x: number, z: number) => { for (let k = 0; k < 8; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4), k % 2 ? snowMat : candyRed); p.position.set(x, 0.2 + k * 0.4, z); scene.add(p); } const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glow); bulb.position.set(x, 3.3, z); scene.add(bulb); { const ring: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * 6.28; ring.push(V(x + Math.cos(a) * 0.5, 3.0, z + Math.sin(a) * 0.5)); } lights.string(ring, 0.2, 'twinkle'); } if (cfg.pointLights && rand() < 0.25) { const l = new THREE.PointLight(0xffc27a, 12, 14); l.position.set(x, 3.2, z); scene.add(l); } };
  const forest = (n: number, minR: number) => { for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2; const r = R(minR, size - 6); tree(Math.cos(a) * r, Math.sin(a) * r, R(5, 11), rand() < 0.35); } };
  const road = (len: number, w: number, rot = 0, x = 0, z = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), (() => { const t = asphaltTexture().clone(); t.repeat.set(2, len / 12); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, emissive: 0x2a3350, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.1 }); })()); m.receiveShadow = true; m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, 0.05, z); scene.add(m); };
  const plaza = (r: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), (() => { const t = asphaltTexture().clone(); t.repeat.set(r / 5, r / 5); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xe6ecff, emissive: 0x303a58, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.2 }); })()); m.receiveShadow = true; m.rotation.x = -Math.PI / 2; m.position.y = 0.05; scene.add(m); mark('plaza', 'The main plaza', 0, 0, r * 1.1 + 10, 9, 2); };
  const pond = (x: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ color: 0x2a6694, roughness: 0.15, metalness: 0.5 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.08, z); scene.add(m); obstacles.push({ x, z, hw: r * 0.8, hd: r * 0.8 }); const ring: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; ring.push(V(x + Math.cos(a) * (r + 0.3), 0.3, z + Math.sin(a) * (r + 0.3))); } lights.string(ring, 0.6, 'wave'); mark('pond', 'A glowing pond', x, z, r * 1.5 + 8, 7, 0.5); };
  const sculpture = (x: number, z: number, kind: number) => { // light sculptures built from bulb strings
    const L = (...a: [number, number][]) => a.map(([px, py]) => V(x + px, py, z)); let pts: THREE.Vector3[][];
    switch (kind % 6) {
      case 0: pts = [L([-2, 1.4], [1.6, 1.4], [1.6, 3], [-2, 3], [-2, 1.4]), L([-1.7, 1.4], [-1.7, 0.2]), L([-1, 1.4], [-1, 0.2]), L([1, 1.4], [1, 0.2]), L([1.4, 1.4], [1.4, 0.2]), L([1.6, 3], [2.3, 4.2], [3, 4.3], [3.4, 3.8], [2.9, 3.5]), L([2.7, 4.3], [2.5, 5.4], [3.2, 5.8]), L([3.1, 4.2], [3.6, 5.2], [4.2, 5.4])]; break; // reindeer
      case 1: pts = [Array.from({ length: 24 }, (_, i) => V(x + Math.cos(i / 23 * 6.28) * 2.5, 3 + Math.sin(i / 23 * 6.28) * 2.5, z)), Array.from({ length: 18 }, (_, i) => V(x + Math.cos(i / 17 * 6.28) * 1.4, 3 + Math.sin(i / 17 * 6.28) * 1.4, z))]; break; // double ring
      case 2: pts = [L([0, 0.3], [0, 6]), L([-2, 1.5], [0, 6], [2, 1.5], [-2, 1.5]), L([-1.4, 3], [1.4, 3]), L([-0.9, 4.4], [0.9, 4.4])]; break; // tree of light
      case 3: pts = Array.from({ length: 6 }, (_, k) => { const a = k / 6 * 6.28; return [V(x, 3.5, z), V(x + Math.cos(a) * 3, 3.5 + Math.sin(a) * 3, z)]; }).concat(Array.from({ length: 6 }, (_, k) => { const a = k / 6 * 6.28; const bx = Math.cos(a) * 1.8, by = Math.sin(a) * 1.8; return [V(x + bx + Math.cos(a + 0.7) * 0.9, 3.5 + by + Math.sin(a + 0.7) * 0.9, z), V(x + bx, 3.5 + by, z), V(x + bx + Math.cos(a - 0.7) * 0.9, 3.5 + by + Math.sin(a - 0.7) * 0.9, z)]; })); break; // snowflake
      case 4: pts = Array.from({ length: 8 }, (_, k) => { const a = k / 8 * 6.28; return [V(x + Math.cos(a) * 0.6, 3.5 + Math.sin(a) * 0.6, z), V(x + Math.cos(a) * (k % 2 ? 2.2 : 3.4), 3.5 + Math.sin(a) * (k % 2 ? 2.2 : 3.4), z)]; }); break; // starburst
      default: { const e = (a: number, b: number, c: number, d: number, f: number, g2: number) => [V(x + a, b, z + c), V(x + d, f, z + g2)]; pts = [e(-1.5, 0.3, -1.5, 1.5, 0.3, -1.5), e(1.5, 0.3, -1.5, 1.5, 0.3, 1.5), e(1.5, 0.3, 1.5, -1.5, 0.3, 1.5), e(-1.5, 0.3, 1.5, -1.5, 0.3, -1.5), e(-1.5, 3.3, -1.5, 1.5, 3.3, -1.5), e(1.5, 3.3, -1.5, 1.5, 3.3, 1.5), e(1.5, 3.3, 1.5, -1.5, 3.3, 1.5), e(-1.5, 3.3, 1.5, -1.5, 3.3, -1.5), e(-1.5, 0.3, -1.5, -1.5, 3.3, -1.5), e(1.5, 0.3, -1.5, 1.5, 3.3, -1.5), e(1.5, 0.3, 1.5, 1.5, 3.3, 1.5), e(-1.5, 0.3, 1.5, -1.5, 3.3, 1.5), [V(x, 3.3, z), V(x - 1.6, 4.5, z), V(x - 0.4, 4.6, z), V(x, 3.3, z), V(x + 0.4, 4.6, z), V(x + 1.6, 4.5, z), V(x, 3.3, z)]]; } // gift box with bow
    }
    pts.forEach(p => lights.string(p, 0.3, 'beat')); points.push(V(x, 1, z)); mark('sculpture', ['A reindeer of lights', 'A double ring of lights', 'A tree of lights', 'A snowflake of lights', 'A starburst of lights', 'A giant gift of lights'][kind % 6], x, z, 14, 4.5, 3, 4);
  };

  // ---------- archetype layouts ----------
  const a = def.archetype; const spawnZ = a === 'street' || a === 'drive' ? size - 20 : a === 'farm' ? 135 : a === 'water' ? 95 : a === 'castle' ? 85 : 30;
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

  } else if (a === 'farm') {
    // Elkview, WV style family farm: a country road up to a lit farmyard, cozy house with Santa, garage, barn, inflatables, lit hillsides
    road(190, 8, 0, 0, 55); plaza(36);
    obstacles.push({ x: -117, z: 0, hw: 37, hd: 150 }, { x: 119, z: 0, hw: 31, hd: 150 }, { x: 0, z: -125, hw: 150, hd: 25 }); // hills you can see but not climb
    const mat = new Map<number, THREE.MeshStandardMaterial>(); const gm = (c: number, ei = 0.75) => { const k = c * 10 + Math.round(ei * 4); let m2 = mat.get(k); if (!m2) { m2 = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: ei, roughness: 0.55 }); mat.set(k, m2); } return m2; };
    const part = (g: THREE.Object3D, geo: THREE.BufferGeometry, c: number, x: number, y: number, zz: number, ei = 0.75, sc: [number, number, number] = [1, 1, 1]) => { const m = new THREE.Mesh(geo, gm(c, ei)); m.position.set(x, y, zz); m.scale.set(...sc); g.add(m); return m; };
    const SP = (r: number) => new THREE.SphereGeometry(r, 14, 10); const CN = (r: number, h: number) => new THREE.ConeGeometry(r, h, 12); const CY = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 10);
    const inflatable = (kind: number, x: number, z: number, sc: number, rot: number) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(sc);
      switch (kind % 8) {
        case 0: part(g, CN(1.15, 2.2), 0xe01b2f, 0, 1.2, 0); part(g, SP(0.5), 0xffe0c4, 0, 2.6, 0.1); part(g, CN(0.5, 0.9), 0xe01b2f, 0, 3.3, 0); part(g, SP(0.14), 0xffffff, 0, 3.8, 0); part(g, CY(0.62, 0.25), 0x151515, 0, 1.45, 0, 0.1); part(g, SP(0.55), 0xffffff, 0, 2.3, 0.35, 0.8, [1, 0.8, 0.8]); part(g, SP(0.3), 0xe01b2f, -1.1, 1.6, 0.2); part(g, SP(0.3), 0xe01b2f, 1.1, 1.6, 0.2); break;
        case 1: part(g, SP(1), 0xffffff, 0, 1, 0); part(g, SP(0.75), 0xffffff, 0, 2.5, 0); part(g, SP(0.55), 0xffffff, 0, 3.55, 0); part(g, CY(0.45, 0.7), 0x111111, 0, 4.25, 0, 0.15); part(g, CN(0.09, 0.5), 0xff8a1f, 0, 3.55, 0.55); part(g, new THREE.TorusGeometry(0.5, 0.12, 8, 14), 0xd62839, 0, 3.0, 0, 0.8).rotation.x = Math.PI / 2; break;
        case 2: part(g, SP(1), 0x161616, 0, 1.2, 0, 0.35, [0.8, 1.2, 0.8]); part(g, SP(0.7), 0xffffff, 0, 1.1, 0.35, 0.9, [0.9, 1.1, 0.5]); part(g, CN(0.12, 0.4), 0xff8a1f, 0, 2.1, 0.6).rotation.x = Math.PI / 2; part(g, SP(0.3), 0xd62839, 0, 2.55, 0.1); break;
        case 3: part(g, SP(1), 0x8a5a2b, 0, 1.6, 0, 0.7, [1.3, 0.9, 0.8]); part(g, SP(0.5), 0x8a5a2b, 1.4, 2.5, 0); part(g, SP(0.18), 0xff2020, 1.85, 2.45, 0, 1.2); for (const sx of [-0.8, 0.8]) part(g, CY(0.12, 1), 0x8a5a2b, sx, 0.5, 0.4); part(g, CY(0.05, 0.9), 0xffe9a0, 1.3, 3.2, 0.2); part(g, CY(0.05, 0.9), 0xffe9a0, 1.55, 3.2, -0.2); break;
        case 4: for (let i = 0; i < 4; i++) part(g, CN(1.5 - i * 0.3, 1.6), 0x1f9d55, 0, 1 + i * 0.95, 0, 0.7); part(g, new THREE.OctahedronGeometry(0.3), 0xffd84a, 0, 5.1, 0, 1.4); part(g, new THREE.BoxGeometry(0.9, 0.7, 0.9), 0xc8102e, 0, 0.35, 0); break;
        case 5: { const gl = new THREE.Mesh(SP(1.8), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x4a9ad8, emissiveIntensity: 0.5, transparent: true, opacity: 0.45, roughness: 0.1 })); gl.position.y = 2.4; g.add(gl); part(g, CY(1.3, 0.7), 0xb8862b, 0, 0.35, 0, 0.5); part(g, SP(0.55), 0xffffff, 0, 1.4, 0); part(g, SP(0.38), 0xffffff, 0, 2.2, 0); part(g, CN(0.08, 0.3), 0xff8a1f, 0, 2.2, 0.38); break; }
        case 6: part(g, new THREE.BoxGeometry(1.8, 1.4, 1.8), 0xc8102e, 0, 0.7, 0); part(g, new THREE.BoxGeometry(1.4, 1.1, 1.4), 0x1f9d55, 0, 1.95, 0); part(g, new THREE.BoxGeometry(1, 0.9, 1), 0x2f6ad9, 0, 3, 0); part(g, new THREE.BoxGeometry(0.2, 3.5, 1.85), 0xffe27a, 0, 1.75, 0, 0.5); break;
        default: part(g, SP(0.9), 0x2fae4e, 0, 1.2, 0, 0.7, [1, 1.3, 1]); part(g, SP(0.55), 0x2fae4e, 0, 2.9, 0); part(g, CN(0.6, 1.2), 0xe01b2f, 0, 3.7, 0); part(g, SP(0.12), 0xffffff, 0, 4.4, 0); part(g, SP(0.12), 0xff2020, 0.2, 2.95, 0.5, 1.5); part(g, SP(0.12), 0xff2020, -0.2, 2.95, 0.5, 1.5);
      }
      scene.add(g); obstacles.push({ x, z, hw: 1.3 * sc, hd: 1.3 * sc });
      lights.scatter([V(x + 1.4 * sc, 0.3, z), V(x - 1.4 * sc, 0.3, z), V(x, 0.3, z + 1.4 * sc), V(x, 0.3, z - 1.4 * sc)], 'twinkle'); points.push(V(x, 1, z + 2.5 * sc));
    };
    // cozy house (left) with Santa out front, and the garage (right)
    house(-30, -40, 17, 11, 6.5, 0); { const sx = -30, sz = -28; const g = new THREE.Group(); g.position.set(sx, 0, sz); g.rotation.y = 0.35; g.scale.setScalar(1.12);
      part(g, new THREE.BoxGeometry(0.28, 0.4, 0.5), 0x111111, -0.2, 0.2, 0.05, 0.1); part(g, new THREE.BoxGeometry(0.28, 0.4, 0.5), 0x111111, 0.2, 0.2, 0.05, 0.1);
      part(g, CY(0.19, 0.9), 0xc8102e, -0.2, 0.8, 0, 0.55); part(g, CY(0.19, 0.9), 0xc8102e, 0.2, 0.8, 0, 0.55); part(g, CY(0.5, 0.95), 0xc8102e, 0, 1.45, 0, 0.55, [1, 1, 0.85]); part(g, SP(0.5), 0xc8102e, 0, 1.5, 0.1, 0.55, [1, 0.9, 0.9]);
      part(g, CY(0.52, 0.12), 0xffffff, 0, 1.0, 0, 0.7, [1, 1, 0.9]); part(g, CY(0.51, 0.16), 0x151515, 0, 1.3, 0, 0.1, [1, 1, 0.9]); part(g, new THREE.BoxGeometry(0.2, 0.17, 0.05), 0xffd24a, 0, 1.3, 0.47, 1);
      part(g, SP(0.26), 0xf2c8a0, 0, 2.15, 0, 0.4); part(g, SP(0.3), 0xffffff, 0, 1.95, 0.12, 0.9, [1, 1.1, 0.7]); part(g, SP(0.05), 0xe2796a, 0, 2.17, 0.26, 0.5); part(g, CN(0.27, 0.6), 0xc8102e, 0, 2.55, -0.02, 0.6); part(g, CY(0.29, 0.1), 0xffffff, 0, 2.3, 0, 0.9); part(g, SP(0.08), 0xffffff, 0.05, 2.9, 0, 0.9);
      part(g, CY(0.1, 0.8), 0xc8102e, -0.62, 1.55, 0.05, 0.55).rotation.z = 0.5; { const arm = part(g, CY(0.1, 0.8), 0xc8102e, 0.62, 1.7, 0.3, 0.55); arm.rotation.z = -0.7; arm.rotation.x = -0.6; }
      part(g, SP(0.1), 0xffffff, 0.95, 1.95, 0.6, 0.9); for (let i = 0; i < 6; i++) part(g, CY(0.035, 0.12), i % 2 ? 0xffffff : 0xe01b2f, 0.95, 2.05 + i * 0.12, 0.6, 1);
      part(g, new THREE.TorusGeometry(0.14, 0.035, 6, 10, Math.PI), 0xe01b2f, 0.95, 2.8, 0.6, 1);
      scene.add(g); obstacles.push({ x: sx, z: sz, hw: 0.9, hd: 0.9 }); lights.scatter([V(sx - 1.3, 0.3, sz + 1.2), V(sx + 1.3, 0.3, sz + 1.2), V(sx, 0.3, sz + 1.7)], 'twinkle'); mark('santa', 'Santa Kermit with candy canes', sx, sz, 9, 3.2, 1.8); santaPos = V(sx, 0, sz + 1);
      const basket = new THREE.Group(); basket.position.set(sx + 2, 0, sz + 0.8); part(basket, CY(0.4, 0.5), 0x8a5a2b, 0, 0.25, 0, 0.3); for (let i = 0; i < 7; i++) { const c = part(basket, CY(0.03, 0.9), i % 2 ? 0xffffff : 0xe01b2f, -0.25 + i * 0.08, 0.85, 0, 0.9); c.rotation.z = (i - 3) * 0.12; } scene.add(basket);
    }
    house(30, -42, 14, 10, 5.5, 0); { const dm = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc36a, emissiveIntensity: 0.9 }); const door = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.6), dm); door.position.set(30, 1.9, -42 + 5.12); scene.add(door); for (let i = 1; i < 5; i++) lights.string([V(26 - 0, 0.4 + i * 0.7, -36.8), V(34, 0.4 + i * 0.7, -36.8)], 0.5, 'twinkle'); mark('garage', 'The garage, glowing with lights', 30, -42, 26, 6, 2.5); }
    // red barn up the hill
    { const bx = 72, bz = -62; const g = new THREE.Group(); g.position.set(bx, 0, bz); const bm = new THREE.MeshStandardMaterial({ color: 0x9a2a22, emissive: 0x30100c, emissiveIntensity: 0.9, roughness: 0.85 }); const body = new THREE.Mesh(new THREE.BoxGeometry(24, 9, 15), bm); body.position.y = 4.5; g.add(body); const sh = new THREE.Shape(); sh.moveTo(-8.4, 0); sh.lineTo(8.4, 0); sh.lineTo(0, 5.5); sh.closePath(); const rg = new THREE.ExtrudeGeometry(sh, { depth: 25, bevelEnabled: false }); rg.translate(0, 0, -12.5); const roof = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.8 })); roof.rotation.y = Math.PI / 2; roof.position.y = 9; g.add(roof); const bd = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb050, emissiveIntensity: 0.7 })); bd.position.set(0, 3.5, 7.55); g.add(bd); scene.add(g); obstacles.push({ x: bx, z: bz, hw: 12.5, hd: 8 });
      lights.string([V(bx - 12, 9, bz + 7.6), V(bx - 12, 9.5, bz + 7.6), V(bx, 15, bz + 7.6), V(bx + 12, 9.5, bz + 7.6), V(bx + 12, 9, bz + 7.6)], 0.5, 'chase'); lights.string([V(bx - 12, 0.4, bz + 7.7), V(bx - 12, 9, bz + 7.7)], 0.5, 'wave'); lights.string([V(bx + 12, 0.4, bz + 7.7), V(bx + 12, 9, bz + 7.7)], 0.5, 'wave'); lights.string([V(bx - 3.6, 0.4, bz + 7.7), V(bx - 3.6, 7.2, bz + 7.7), V(bx + 3.6, 7.2, bz + 7.7), V(bx + 3.6, 0.4, bz + 7.7)], 0.4, 'beat'); lights.string([V(bx - 12, 9.1, bz + 7.5), V(bx + 12, 9.1, bz + 7.5)], 0.45, 'twinkle', 0.4); mark('barn', 'The lit barn', bx, bz, 40, 12, 5); }
    tree(0, -10, 26); for (const [tx, tz] of [[-52, -6], [52, -6], [-44, 40], [46, 36]]) tree(tx, tz, R(12, 18));
    for (let i = 0; i < 6; i++) sculpture(i % 2 ? 42 : -42, -20 + i * 22, i + 1);
    // inflatables: the crowd that fills the yard and lines the lane
    let placed = 0; for (let t = 0; t < 600 && placed < 56; t++) { const ix = R(-70, 70), iz = R(-34, 100); if (Math.abs(ix) < 6.5 || (Math.abs(ix) < 22 && iz < -20) || !obstacles.every(o => Math.abs(ix - o.x) > o.hw + 2.6 || Math.abs(iz - o.z) > o.hd + 2.6)) continue; inflatable(placed, ix, iz, R(1.3, 2.6), Math.atan2(-ix, 20 - iz) + R(-0.4, 0.4)); mark('inflatable', 'A crowd of glowing inflatables', ix, iz, 18, 6, 2.5, 8); placed++; }
    // neighbours along the lane and arches over the road
    for (let i = 0; i < 9; i++) { const zz = 30 + i * 12.5; house(i % 2 ? 26 : -26, zz, R(11, 15), R(9, 12), R(5.5, 8), i % 2 ? -Math.PI / 2 : Math.PI / 2); }
    for (let i = 0; i < 12; i++) arch(0, 20 + i * 10, 0, 10, 5.6);
    for (const sx of [-5.2, 5.2]) { lights.string(Array.from({ length: 36 }, (_, i) => V(sx, 1.0, 140 - i * 4)), 0.55, 'wave'); lights.string(Array.from({ length: 36 }, (_, i) => V(sx, 0.5, 140 - i * 4)), 0.55, 'chase'); }
    // lit hillsides: contour rows, light trees and a giant tree outline
    const hl = (x: number, zz: number, off = 0.5) => V(x, hillH(x, zz) + off, zz);
    for (let r = 0; r < 12; r++) { const x = -84 - r * 5.2; lights.string(Array.from({ length: 48 }, (_, i) => hl(x + Math.sin(i * 0.4 + r) * 1.2, -96 + i * 5)), 0.55, r % 3 === 0 ? 'chase' : r % 3 === 1 ? 'twinkle' : 'wave'); }
    for (let r = 0; r < 9; r++) { const x = 92 + r * 5.4; lights.string(Array.from({ length: 48 }, (_, i) => hl(x + Math.sin(i * 0.4 + r) * 1.2, -96 + i * 5)), 0.55, r % 2 ? 'twinkle' : 'chase'); }
    for (let r = 0; r < 8; r++) { const zz = -106 - r * 5.5; lights.string(Array.from({ length: 56 }, (_, i) => hl(-84 + i * 3.1, zz + Math.sin(i * 0.5) * 1.2)), 0.55, r % 2 ? 'wave' : 'beat'); }
    for (let i = 0; i < 46; i++) { const west = i % 3 !== 0; const lx = west ? R(-148, -88) : R(96, 148), lz = R(-95, 100), lh = R(7, 15); lights.spiral(lx, hillH(lx, lz), lz, lh * 0.32, lh * 0.9, 6, 0.55, i % 2 ? 'twinkle' : 'chase'); points.push(V(lx, 1, lz)); }
    { const tx = 0, tz = -112, base = hillH(tx, tz); const ring: THREE.Vector3[] = []; for (let l = 0; l < 4; l++) { const w = 22 - l * 4.5, y0 = base + 3 + l * 8; ring.push(V(tx - w, y0, tz), V(tx, y0 + 11, tz), V(tx + w, y0, tz), V(tx - w, y0, tz)); } lights.string(ring, 0.6, 'chase'); lights.string([V(tx, base + 2, tz), V(tx, base + 38, tz)], 0.5, 'beat'); const st: THREE.Vector3[] = []; for (let k = 0; k <= 10; k++) { const ang = k / 5 * Math.PI * 2 * 0.5 * 2; const rr = k % 2 ? 2.2 : 5; st.push(V(tx + Math.sin(ang) * rr, base + 41 + Math.cos(ang) * rr, tz)); } lights.string(st, 0.35, 'beat'); mark('hillside', 'The glowing hillside', tx, -96, 60, 30, 14); mark('hillside', 'The west hillside', -70, 0, 40, 25, 10); mark('hillside', 'The east hillside', 80, 10, 40, 24, 10); }
    // details from photos of the real display: blue arch tunnel, tiered light fountain, white fenced yard, North Pole cottage, hill star line
    for (let i = 0; i < 14; i++) { const zz = 28 + i * 3.2, w = 9.5; const pts: THREE.Vector3[] = []; for (let k = 0; k <= 16; k++) { const an = Math.PI * k / 16; pts.push(V(Math.cos(an) * w / 2, Math.sin(an) * 5.2 + 0.2, zz)); } lights.string(pts, 0.32, 'wave'); }
    for (const sx of [-4.9, 4.9]) lights.string(Array.from({ length: 15 }, (_, i) => V(sx, 0.3 + (i === 0 ? 0 : 0), 28 + i * 3.2)), 0.35, 'chase');
    { const fx = 14, fz = 14; for (let t = 0; t < 4; t++) { const r = 4.2 - t * 0.95, y = 0.4 + t * 1.9; lights.string(Array.from({ length: 24 }, (_, i) => V(fx + Math.cos(i / 23 * 6.283) * r, y, fz + Math.sin(i / 23 * 6.283) * r)), 0.3, t % 2 ? 'beat' : 'twinkle'); for (let k = 0; k < 8; k++) { const an = k / 8 * 6.283; lights.string([V(fx + Math.cos(an) * r, y, fz + Math.sin(an) * r), V(fx + Math.cos(an) * (r - 0.9), y + 1.9, fz + Math.sin(an) * (r - 0.9))], 0.3, 'wave'); } } lights.string([V(fx, 0.3, fz), V(fx, 9.5, fz)], 0.3, 'beat'); obstacles.push({ x: fx, z: fz, hw: 4.5, hd: 4.5 }); mark('sculpture', 'A fountain of lights', fx, fz, 18, 6, 4); }
    for (const [x0, z0, x1, z1] of [[-60, -30, -60, 70], [60, -30, 60, 70], [-60, 70, -8, 70], [8, 70, 60, 70]] as [number, number, number, number][]) { const n = Math.floor(Math.hypot(x1 - x0, z1 - z0) / 2.4); for (let i = 0; i <= n; i++) { const px = x0 + (x1 - x0) * i / n, pz = z0 + (z1 - z0) * i / n; const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), wood); post.position.set(px, 0.55, pz); scene.add(post); } lights.string([V(x0, 1.0, z0), V(x1, 1.0, z1)], 0.4, 'twinkle'); lights.string([V(x0, 0.6, z0), V(x1, 0.6, z1)], 0.4, 'chase'); }
    { const cx = 0, cz = 100; const cg = new THREE.Group(); cg.position.set(-48, 0, -12); const cb = new THREE.Mesh(new THREE.BoxGeometry(10, 4.4, 7), gm(0x9b6a3a, 0.5)); cb.position.y = 2.2; cg.add(cb); const cr = new THREE.Mesh(new THREE.ConeGeometry(7.4, 3, 4), gm(0xc8102e, 0.6)); cr.rotation.y = Math.PI / 4; cr.position.y = 5.8; cg.add(cr); scene.add(cg); obstacles.push({ x: -48, z: -12, hw: 5.2, hd: 3.7 }); void cx; void cz;
      lights.string([V(-53, 4.4, -8.4), V(-43, 4.4, -8.4)], 0.35, 'twinkle'); lights.string([V(-53, 0.3, -8.4), V(-53, 4.4, -8.4), V(-48, 7.4, -8.4), V(-43, 4.4, -8.4), V(-43, 0.3, -8.4)], 0.35, 'chase'); for (let i = 0; i < 6; i++) { const cc = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.2, 8), gm(i % 2 ? 0xffffff : 0xe01b2f, 0.8)); cc.position.set(-52.5 + i * 2, 1.6, -8.1); scene.add(cc); } mark('house', 'The North Pole cottage', -48, -12, 22, 8, 3); }
    { const bx = -120, bz = -80, tx = -88, tz = -20; const pts: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const t = i / 40; const x = bx + (tx - bx) * t, zz = bz + (tz - bz) * t; pts.push(V(x, hillH(x, zz) + 0.6, zz)); } lights.string(pts, 0.5, 'chase'); const stx = bx, stz = bz, sy = hillH(stx, stz) + 12; const star: THREE.Vector3[] = []; for (let k = 0; k <= 10; k++) { const an = k / 5 * Math.PI; const rr = k % 2 ? 2.6 : 6; star.push(V(stx + Math.sin(an) * rr, sy + Math.cos(an) * rr, stz)); } lights.string(star, 0.35, 'beat'); lights.string([V(stx, hillH(stx, stz), stz), V(stx, sy - 5, stz)], 0.5, 'twinkle'); }
    forest(30, 60);
  } else { // castle
    const w = 40, h = 24; house(0, -30, w, 20, h, 0); spire(-24, -30, 36, 4); spire(24, -30, 36, 4); spire(0, -42, 44, 4.5);
    for (let i = 0; i < 20; i++) { const x = -60 + i * 6; lights.string([V(x, 0.4, 0), V(x, 0.4, 70)], 0.6, 'chase'); if (i % 4 === 0) tree(x, 12, R(8, 12)); }
    for (let i = 0; i < 18; i++) arch(0, 5 + i * 5, 0, 10, 5); pond(60, 40, 22); forest(60, 70); plaza(30);
  }

  // ---------- shared decoration pass ----------
  { // bushes, snowmen, benches, perimeter fence, mountains, road markings, plaza ring
    for (let i = 0; i < 24; i++) { const p = V(R(-size + 12, size - 12), 0, R(-size + 12, size - 12)); if (!obstacles.some(o => Math.abs(p.x - o.x) < o.hw + 3 && Math.abs(p.z - o.z) < o.hd + 3)) { if (i % 3 === 0) snowman(p.x, p.z); else bush(p.x, p.z); } }
    for (let i = 0; i < 8; i++) { const ang = i / 8 * 6.28 + 0.4; bench(Math.cos(ang) * 30, Math.sin(ang) * 30, -ang); }
    for (let side = 0; side < 4; side++) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 20; k++) { const t = -size + 4 + k * (size * 2 - 8) / 20; pts.push(side < 2 ? V(side ? size - 3 : -size + 3, 1.2, t) : V(t, 1.2, side === 2 ? size - 3 : -size + 3)); } lights.string(pts, 0.7, 'chase'); lights.string(pts.map(p => V(p.x, 0.45, p.z)), 0.9, 'sparkle'); }
    const mountMat = new THREE.MeshBasicMaterial({ color: skyTint.clone().multiplyScalar(1.5).getHex(), fog: false });
    for (let i = 0; i < 18; i++) { const ang = i / 18 * 6.28 + rand() * 0.2; const hh = R(40, 90); const m = new THREE.Mesh(new THREE.ConeGeometry(R(35, 60), hh, 5), mountMat); m.position.set(Math.cos(ang) * 400, hh / 2 + 6, Math.sin(ang) * 400); scene.add(m); }
    if (a === 'street' || a === 'drive') for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 3), new THREE.MeshBasicMaterial({ color: 0xe8e2b0 })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.07, -size + 5 + i * 10); scene.add(m); }
  }

  // ---------- extra detail: path lights, giant props, searchlights ----------
  const freeSpot = (minGap = 4) => { for (let t = 0; t < 60; t++) { const px = R(-size + 22, size - 22), pz = R(-size + 22, size - 22); if (!obstacles.some(o => Math.abs(px - o.x) < o.hw + minGap && Math.abs(pz - o.z) < o.hd + minGap)) return V(px, 0, pz); } return V(R(-30, 30), 0, R(-30, 30)); };
  if (a === 'street' || a === 'drive' || a === 'water') { const edge: THREE.Vector3[] = []; for (let zz = -size + 4; zz < size - 4; zz += 1.8) { edge.push(V(-6.4, 0.25, zz), V(6.4, 0.25, zz)); } if (a !== 'water') lights.scatter(edge, 'chase'); }
  { const stakes: THREE.Vector3[] = []; for (let k = 0; k < 160; k++) { const p = freeSpot(1.5); stakes.push(V(p.x, 0.35, p.z)); } lights.scatter(stakes, 'sparkle'); }
  for (let k = 0; k < 7; k++) { // giant candy canes
    const p = freeSpot(5); const g = new THREE.Group(); for (let sI = 0; sI < 10; sI++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 8), sI % 2 ? snowMat : candyRed); seg.position.y = 0.3 + sI * 0.6; g.add(seg); }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.2, 8, 14, Math.PI), candyRed); hook.position.set(0.9, 6, 0); g.add(hook); g.position.set(p.x, 0, p.z); g.castShadow = true; scene.add(g); obstacles.push({ x: p.x, z: p.z, hw: 0.8, hd: 0.8 });
    lights.spiral(p.x, 0.2, p.z, 0.45, 5.8, 5, 0.3, 'chase'); const hk: THREE.Vector3[] = []; for (let i = 0; i <= 10; i++) { const an = Math.PI * i / 10; hk.push(V(p.x + 0.9 + Math.cos(an) * 0.9, 6 + Math.sin(an) * 0.9, p.z)); } lights.string(hk, 0.25, 'wave');
  }
  for (let k = 0; k < 6; k++) { // giant ornaments
    const p = freeSpot(5); const col = [0xd62839, 0x1b998b, 0xf6ae2d, 0x5c7aea, 0xbf5af2][k % 5]; const ball = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, metalness: 0.7, roughness: 0.2 })); ball.position.set(p.x, 2.2, p.z); ball.castShadow = true; scene.add(ball);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xffd36b, metalness: 0.8, roughness: 0.3 })); cap.position.set(p.x, 3.95, p.z); scene.add(cap); obstacles.push({ x: p.x, z: p.z, hw: 1.5, hd: 1.5 });
    for (const tilt of [0, Math.PI / 3, -Math.PI / 3]) { const ring: THREE.Vector3[] = []; for (let i = 0; i <= 26; i++) { const an = i / 26 * 6.28; ring.push(V(p.x + Math.cos(an) * 1.56 * Math.cos(tilt), 2.2 + Math.sin(an) * 1.56, p.z + Math.cos(an) * 1.56 * Math.sin(tilt))); } lights.string(ring, 0.28, 'beat'); }
  }
  // sweeping searchlight beams
  const beamDefs: { m: THREE.Mesh; speed: number; phase: number; tilt: number }[] = [];
  { const beamGeo = new THREE.ConeGeometry(14, 420, 16, 1, true); beamGeo.rotateX(Math.PI); beamGeo.translate(0, 210, 0); const bc = def.palette === 'warm' ? 0xffd9a0 : def.palette === 'cool' ? 0xa8d4ff : 0xffb0ec;
    const nb = cfg.beams; for (let k = 0; k < nb; k++) { const bm = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { col: { value: new THREE.Color(k % 2 ? bc : 0xffffff) } }, vertexShader: 'varying float h; void main(){ h=position.y/420.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ', fragmentShader: 'uniform vec3 col; varying float h; void main(){ float a=0.075*pow(1.0-clamp(h,0.0,1.0),1.6)*smoothstep(0.0,0.03,h); gl_FragColor=vec4(col*a*4.0,a); }' })); const ang = k / nb * 6.28; bm.position.set(Math.cos(ang) * (size - 20), 0, Math.sin(ang) * (size - 20)); bm.rotation.order = 'YXZ'; scene.add(bm); beamDefs.push({ m: bm, speed: 0.15 + (k % 3) * 0.08, phase: k, tilt: 0.25 + (k % 3) * 0.12 }); } }
  // aurora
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
  const gifts: THREE.Mesh[] = []; const anchors: THREE.Vector3[] = []; for (let tries = 0; tries < 400 && anchors.length < 60; tries++) { const c = V(R(-size + 22, size - 22), 0, R(-size + 22, size - 22)); if (!obstacles.some(o => Math.abs(c.x - o.x) < o.hw + 3 && Math.abs(c.z - o.z) < o.hd + 3)) anchors.push(c); }
  for (let i = 0; i < 20 && anchors.length; i++) { const p = anchors[Math.floor(rand() * anchors.length)]; const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), giftMat([0xff4d6d, 0x4dd2ff, 0x7dff6d, 0xffb84d][i % 4])); m.position.set(p.x + R(-3, 3), 0.9, p.z + R(-3, 3)); scene.add(m); gifts.push(m); }
  const golden = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshBasicMaterial({ color: 0xffd700, toneMapped: false })); { const gp2 = anchors.length ? anchors[Math.floor(rand() * anchors.length)] : V(20, 0, 20); golden.position.set(-gp2.x * 0.9, 1.2, -gp2.z * 0.9); scene.add(golden); }
  // scatter collectible anchor points
  for (let i = 0; i < 40; i++) points.push(V(R(-size + 22, size - 22), 1, R(-size + 22, size - 22)));
  // keep points out of buildings
  const safe = (p: THREE.Vector3) => !obstacles.some(o => Math.abs(p.x - o.x) < o.hw + 1.5 && Math.abs(p.z - o.z) < o.hd + 1.5);
  const safePts = points.filter(safe); points.length = 0; points.push(...safePts);

  // falling snow
  const sn = cfg.snow; const sp = new Float32Array(sn * 3);
  for (let i = 0; i < sn; i++) { sp[i * 3] = R(-size, size); sp[i * 3 + 1] = R(0, 40); sp[i * 3 + 2] = R(-size, size); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.4, map: glowTexture(), transparent: true, opacity: 0.9, depthWrite: false })); scene.add(snow);

  // sky dome with horizon glow and twinkling stars
  const sky = new THREE.Mesh(new THREE.SphereGeometry(650, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: skyTint.clone().multiplyScalar(0.55) }, hor: { value: skyTint.clone().multiplyScalar(4.5).lerp(new THREE.Color(0.25, 0.3, 0.55), 0.35) } },
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 hor; void main(){ float h=clamp(vP.y,0.0,1.0); gl_FragColor=vec4(mix(hor, top, pow(h,0.55)),1.0); }' })); sky.renderOrder = -10; scene.add(sky);
  const skyApi = buildSky(scene, def.lat, def.lon, cfg.starMag, cfg.milkyWay); // real star positions for this place, Christmas Eve 9 pm


  // ---------- map detail: dense forests, drifts, rocks and grass tufts (instanced; amount scales with graphics mode) ----------
  const D = cfg.detail; const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, place: (i: number, o: THREE.Object3D) => boolean, tint?: (i: number) => THREE.Color) => {
    if (n < 1) return; const m = new THREE.InstancedMesh(geo, mat, n); const o = new THREE.Object3D(); let used = 0;
    for (let i = 0; i < n; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); if (!place(i, o)) continue; o.updateMatrix(); m.setMatrixAt(used, o.matrix); if (tint) m.setColorAt(used, tint(i)); used++; }
    m.count = used; m.frustumCulled = false; scene.add(m);
  };
  const free = (x: number, z: number, gap: number) => !obstacles.some(o => Math.abs(x - o.x) < o.hw + gap && Math.abs(z - o.z) < o.hd + gap);
  const roadX = a === 'street' || a === 'drive' ? 9 : a === 'farm' ? 5.5 : 0;
  const treeGeo = (() => { const cones = [0, 1, 2, 3].map(k => { const g = new THREE.ConeGeometry(1 - k * 0.2, 0.42, 8); g.translate(0, 0.25 + k * 0.22, 0); return g; }); const trunk = new THREE.CylinderGeometry(0.08, 0.12, 0.3, 5); trunk.translate(0, 0.15, 0); return mergeGeometries([...cones, trunk])!; })();
  const needle = new THREE.MeshStandardMaterial({ map: needleTexture(), color: 0xffffff, emissive: 0x04100a, roughness: 0.9, flatShading: true });
  const forestN = Math.floor(900 * D); const edgeBand = Math.floor(forestN * 0.3);
  const colors = [0xffffff, 0xd8ffe8, 0xbfe6d0, 0xe8fff0, 0xa8d4bd];
  inst(treeGeo, needle, forestN, (i, o) => {
    const h = R(6, 17); let x: number, z: number, y = 0;
    if (i < edgeBand) { const ring = R(size - 18, size - 4); const side = Math.floor(rand() * 4); const t = R(-size, size); x = side === 0 ? -ring : side === 1 ? ring : t; z = side === 2 ? -ring : side === 3 ? ring : t; if (Math.max(Math.abs(x), Math.abs(z)) > size - 3 || !free(x, z, 2.5)) return false; obstacles.push({ x, z, hw: 0.7, hd: 0.7 }); }
    else { const ang = rand() * 6.28, rr = R(size + 6, 360); x = Math.cos(ang) * rr; z = Math.sin(ang) * rr; if (Math.max(Math.abs(x), Math.abs(z)) < size + 4) return false; y = hillH(x, z) - 0.4; }
    o.position.set(x, y, z); o.scale.set(h * 0.34, h, h * 0.34); o.rotation.y = rand() * 6.28; return true;
  }, () => new THREE.Color(colors[Math.floor(rand() * colors.length)]).multiplyScalar(0.7 + rand() * 0.5));
  const snowSoft = new THREE.MeshStandardMaterial({ map: snowTexture(), color: 0xf2f6ff, emissive: 0x3a4a70, emissiveIntensity: 0.3, roughness: 0.9 });
  inst(new THREE.SphereGeometry(1, 7, 5), snowSoft, Math.floor(500 * D), (i, o) => {
    const ang = rand() * 6.28, rr = i % 5 < 3 ? R(8, size - 4) : R(size, 330); const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr; if (Math.abs(x) < roadX && rr < size) return false; if (rr < size && !free(x, z, 1.2)) return false;
    const s = R(1.2, 5); o.position.set(x, hillH(x, z) - s * 0.25, z); o.scale.set(s, s * R(0.25, 0.5), s * R(0.7, 1.3)); o.rotation.y = rand() * 3; return true;
  });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d7587, roughness: 0.95, flatShading: true });
  inst(new THREE.IcosahedronGeometry(1, 0), rockMat, Math.floor(260 * D), (i, o) => {
    const ang = rand() * 6.28, rr = i % 3 ? R(10, size - 4) : R(size, 320); const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr; if (Math.abs(x) < roadX && rr < size) return false; if (rr < size && !free(x, z, 1.2)) return false;
    const s = R(0.4, 2.2); o.position.set(x, hillH(x, z) + s * 0.2, z); o.scale.set(s, s * R(0.5, 0.9), s * R(0.7, 1.2)); o.rotation.set(rand(), rand() * 6, rand()); return true;
  }, () => new THREE.Color().setHSL(0.6, 0.12, 0.35 + rand() * 0.25));
  const tuft = (() => { const bl = [0, 1, 2].map(k => { const g = new THREE.ConeGeometry(0.05, 0.55, 3); g.rotateZ((k - 1) * 0.35); g.translate((k - 1) * 0.09, 0.27, 0); return g; }); return mergeGeometries(bl)!; })();
  inst(tuft, new THREE.MeshStandardMaterial({ color: 0xb8a36e, roughness: 1 }), Math.floor(1600 * D), (_i, o) => {
    const x = R(-size + 6, size - 6), z = R(-size + 6, size - 6); if (Math.abs(x) < roadX || !free(x, z, 0.8)) return false; o.position.set(x, 0.0, z); o.scale.setScalar(R(0.5, 1.1)); o.rotation.y = rand() * 6; return true;
  }, () => new THREE.Color().setHSL(0.11 + rand() * 0.05, 0.35, 0.35 + rand() * 0.25));
  // cozy finishing: handmade wobble, snow drifts, chimney smoke, cocoa steam, ground sparkle and a near layer of big flakes
  const focus = V(0, 0, 0); let smokeA: { update(t: number, w?: number): void } | null = null, steamA: { update(t: number, w?: number): void } | null = null; let sparkle: ReturnType<typeof wrappedPoints> | null = null, flakesNear: ReturnType<typeof wrappedPoints> | null = null;
  if (cozy) {
    wobbleScene(scene, def.seed, look === 'claymation' ? 2.4 : 1); snowMounds(scene, obstacles, def.seed, snowMat, 220 * Math.max(0.3, cfg.detail));
    if (quality !== 'potato') { smokeA = makeSmoke(scene, chimneys.slice(0, 50), 6, new THREE.Color(0.95, 0.82, 0.68), 6, 2.2); steamA = makeSmoke(scene, steam.slice(0, 30), 5, new THREE.Color(0.9, 0.9, 0.95), 2.6, 1.2); }
    if (cfg.sparkle > 0) { sparkle = wrappedPoints(cfg.sparkle, 90, 'sparkle', 9); scene.add(sparkle.pts); } if (cfg.flakes > 0) { flakesNear = wrappedPoints(cfg.flakes, 60, 'flake', 7); scene.add(flakesNear.pts); }
  }
  if (look === 'claymation') clayScene(scene, true);
  const moments: Moment[] = []; const animators: ((t: number) => void)[] = [];
  const fctx: FlagCtx = { scene, lights, obstacles, points, rand: mulberry32(def.seed + 777), size, mark, free, moments, animate: animators, arch, spawnZ };
  if (def.id !== 'kermit-tyree-farm') buildFlagship(def.id, fctx); const secret = buildSecret(fctx);
  lights.build(scene, cfg.bulbCap, cfg.glow);
  // order landmarks into a tour route: drop near-duplicates, cap the list, then walk greedily from the spawn point
  const spawnPt = V(0, 1.7, spawnZ);
  const cand = marks.filter(m => Math.abs(m.pos.x) < size - 6 && Math.abs(m.pos.z) < size - 6);
  const edgeKinds: Landmark[] = [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]].map(([fx, fz], k) => ({ kind: 'edge' as const, label: 'The festive grounds', pos: V(fx * size, 0, fz * size), dist: 30, height: 12, focusY: 3 + k * 0 }));
  cand.sort((p, q) => Number(q.kind === 'flagship') - Number(p.kind === 'flagship'));
  if (a === 'farm') { const pr = ['santa', 'garage', 'barn', 'inflatable', 'hillside', 'tree', 'arch', 'sculpture', 'house']; cand.sort((p, q) => pr.indexOf(p.kind) - pr.indexOf(q.kind)); }
  const pool: Landmark[] = []; for (const m of cand) { const maxPer = m.kind === 'house' || m.kind === 'stall' || m.kind === 'arch' || m.kind === 'sculpture' ? 3 : 2; if (pool.filter(p => p.kind === m.kind).length < maxPer && !pool.some(p => p.pos.distanceTo(m.pos) < 20)) pool.push(m); }
  for (const e of edgeKinds) if (pool.length < 5 && !pool.some(p => p.pos.distanceTo(e.pos) < 30)) pool.push(e);
  while (pool.length < 4) pool.push(edgeKinds[pool.length % 4]);
  const picked = pool.slice(0, 11); const route: Landmark[] = []; let cur = spawnPt;
  while (picked.length) { let bi = 0, bd = 1e9; picked.forEach((m, i) => { const d = m.pos.distanceTo(cur); if (d < bd) { bd = d; bi = i; } }); const m = picked.splice(bi, 1)[0]; route.push(m); cur = m.pos; }
  const landmarks: Landmark[] = [{ kind: 'intro', label: 'Welcome', pos: V(0, 0, 0), dist: 85, height: 40, focusY: 6 }, ...route];
  let fr = 0; const update = (t: number) => {
    fr++; for (const f of animators) f(t); smokeA?.update(t); steamA?.update(t, 0.2); if (sparkle) { sparkle.uniforms.uTime.value = t; sparkle.uniforms.uCenter.value.set(focus.x, focus.z); } if (flakesNear) { flakesNear.uniforms.uTime.value = t; flakesNear.uniforms.uCenter.value.set(focus.x, focus.z); } for (const b of beamDefs) { b.m.rotation.y = t * b.speed + b.phase; b.m.rotation.x = b.tilt + Math.sin(t * 0.4 + b.phase) * 0.18; } skyApi.update(t); if (auroraMat) auroraMat.uniforms.t.value = t; sleigh.position.set(-300 + ((t * 9) % 600), 120 + Math.sin(t * 0.4) * 10, -150 - Math.cos(t * 0.2) * 40); gifts.forEach((g, i) => { g.rotation.y = t + i; g.position.y = 0.9 + Math.sin(t * 2 + i) * 0.15; }); golden.rotation.y = t * 2;
    if ((quality === 'potato' || quality === 'low') && fr % 2) return; const p = sg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < sn; i++) { let y = p.getY(i) - 0.04 - (i % 5) * 0.006; if (y < 0) y = 40; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * 0.003 + 0.004); } p.needsUpdate = true; };
  const dispose = () => { scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose?.(); }); };
  // never start inside a stall, house or tree: slide the start point to the nearest open spot with room to walk
  let spawnAt = V(0, 1.7, spawnZ); const roomy = (x: number, z: number) => free(x, z, 2.4) && Math.abs(x) < size - 8 && Math.abs(z) < size - 8;
  if (!roomy(spawnAt.x, spawnAt.z)) search: for (let r = 2; r < 80; r += 2) for (let k = 0; k < 20; k++) { const ang = k / 20 * 6.283 + r; const x = spawnAt.x + Math.cos(ang) * r, z = spawnAt.z + Math.sin(ang) * r; if (roomy(x, z)) { spawnAt = V(x, 1.7, z); break search; } }
  return { landmarks, gifts, golden, dispose, scene, lights, obstacles, size, spawn: spawnAt, santa: santaPos, moments, secret, focus, points, houses, snow, sun, update };
}
