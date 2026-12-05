import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Playable and wandering characters. Every character is built from primitives at runtime (no downloaded art): a rig with a pivoting
 * head, arms, legs and tail, so it walks, idles and jumps. Feet always rest at y = 0 so characters stand on the map floor.
 * These are stylized fan-tribute models written from public descriptions of each character, not copies of the original puppets.
 */
export type Show = 'farm' | 'rudolph' | 'toy' | 'otter' | 'carol' | 'story';
export const SHOWS: Record<Show, string> = { farm: 'Christmas farm', rudolph: 'Rudolph the Red-Nosed Reindeer (1964)', toy: 'The Christmas Toy', otter: "Emmet Otter's Jug-Band Christmas", carol: 'The Muppet Christmas Carol', story: 'A Christmas Story' };
export interface Rig { group: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; head: THREE.Object3D | null; tail: THREE.Object3D | null; wheels: THREE.Object3D[]; height: number; float: boolean; bounce: boolean }
export interface Character { id: string; name: string; show: Show; about: string; make(): Rig }

const mats = new Map<string, THREE.MeshStandardMaterial>();
const M = (c: number, ei = 0.12, rough = 0.78) => { const k = `${c}:${ei}:${rough}`; let m = mats.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: ei, roughness: rough }); mats.set(k, m); } return m; };
const geos = new Map<string, THREE.BufferGeometry>();
const G = <T extends THREE.BufferGeometry>(k: string, f: () => T): T => { let g = geos.get(k) as T | undefined; if (!g) { g = f(); geos.set(k, g); } return g; };
let DETAIL = 1; export const setCharacterDetail = (d: number) => { DETAIL = Math.max(0.15, Math.min(1, d)); }; export const getCharacterDetail = () => DETAIL;
const hi = () => DETAIL > 0.6;
const SPH = () => hi() ? G('s2', () => new THREE.SphereGeometry(1, 28, 20)) : G('s', () => new THREE.SphereGeometry(1, 14, 10)); const CYL = () => hi() ? G('c2', () => new THREE.CylinderGeometry(1, 1, 1, 20, 2)) : G('c', () => new THREE.CylinderGeometry(1, 1, 1, 10)); const BOX = () => G('b', () => new THREE.BoxGeometry(1, 1, 1)); const CON = () => hi() ? G('n2', () => new THREE.ConeGeometry(1, 1, 18, 2)) : G('n', () => new THREE.ConeGeometry(1, 1, 10));
const TUFT = () => G('tuft', () => new THREE.SphereGeometry(1, 6, 4));
let RS = 1; const rnd = () => { RS = (RS * 1664525 + 1013904223) >>> 0; return RS / 4294967296; };
const seedFrom = (n: number) => { RS = (n * 2654435761) >>> 0 || 1; };
const jit = (c: number, a: number) => { const k = 1 + (rnd() - 0.5) * a; const col = new THREE.Color(c); col.multiplyScalar(k); return col.getHex(); };
const N = (n: number) => Math.max(1, Math.round(n * DETAIL));
const VC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, emissive: 0x16161e, emissiveIntensity: 1 });
type P = [number, number, number];
function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, col: number, pos: P, scale: P, ei = 0.12, rot: P = [0, 0, 0], rough = 0.78) { const m = new THREE.Mesh(geo, M(col, ei, rough)); m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot); parent.add(m); return m; }
const sph = (p: THREE.Object3D, c: number, pos: P, r: P | number, ei?: number) => mesh(p, SPH(), c, pos, typeof r === 'number' ? [r, r, r] : r, ei);
const box = (p: THREE.Object3D, c: number, pos: P, s: P, ei?: number, rot?: P) => mesh(p, BOX(), c, pos, s, ei, rot);
const cyl = (p: THREE.Object3D, c: number, pos: P, r: number, h: number, ei?: number, rot?: P) => mesh(p, CYL(), c, pos, [r, h, r], ei, rot);
const con = (p: THREE.Object3D, c: number, pos: P, r: number, h: number, ei?: number, rot?: P) => mesh(p, CON(), c, pos, [r, h, r], ei, rot);
const pivot = (p: THREE.Object3D, pos: P) => { const g = new THREE.Group(); g.position.set(...pos); p.add(g); return g; };
const newRig = (): Rig => ({ group: new THREE.Group(), legs: [], arms: [], head: null, tail: null, wheels: [], height: 1.8, float: false, bounce: false });


/** Merge every opaque, non-glowing mesh of each pivot group into one vertex-coloured mesh so a very detailed rig still costs only a few draw calls. */
function bake(r: Rig) {
  const groups: THREE.Object3D[] = []; r.group.traverse(o => { if ((o as THREE.Mesh).isMesh === undefined || !(o as THREE.Mesh).isMesh) groups.push(o); });
  for (const g of groups) {
    const parts: THREE.BufferGeometry[] = []; const remove: THREE.Object3D[] = [];
    for (const c of g.children) { const m = c as THREE.Mesh; if (!m.isMesh) continue; const mat = m.material as THREE.MeshStandardMaterial; if (mat.transparent || mat.emissiveIntensity > 1.0) continue; m.updateMatrix(); const geo = m.geometry.clone(); geo.applyMatrix4(m.matrix); const col = mat.color.clone().multiplyScalar(1 + mat.emissiveIntensity * 0.55); const n = geo.attributes.position.count; const arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = Math.min(1, col.r); arr[i * 3 + 1] = Math.min(1, col.g); arr[i * 3 + 2] = Math.min(1, col.b); } geo.setAttribute('color', new THREE.BufferAttribute(arr, 3)); if (!geo.index) { /* keep non-indexed as is */ } parts.push(geo); remove.push(m); }
    if (parts.length < 2) continue; const indexed = parts.filter(p => p.index).length; if (indexed !== 0 && indexed !== parts.length) { parts.forEach((p, i) => { if (!p.index) { const idx = Array.from({ length: p.attributes.position.count }, (_, k) => k); p.setIndex(idx); void i; } }); }
    const merged = mergeGeometries(parts, false); if (!merged) continue; remove.forEach(m => g.remove(m)); const mm = new THREE.Mesh(merged, VC); mm.castShadow = false; g.add(mm);
  }
}
const tint = (c: number, f: number) => { const k = new THREE.Color(c); k.multiplyScalar(f); return k.getHex(); };
/** Fur or plush texture: many small tufts over an ellipsoid. */
function furTufts(p: THREE.Object3D, col: number, c: P, rad: P, count: number, len: number) {
  const n = N(count * 3.4); const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) { const u = rnd() * Math.PI * 2, v = rnd() * 2 - 1; const sp = Math.sqrt(1 - v * v); const nv = new THREE.Vector3(sp * Math.cos(u) / rad[0], v / rad[1], sp * Math.sin(u) / rad[2]).normalize(); const m = new THREE.Mesh(TUFT(), M(jit(col, 0.22), 0.1)); m.position.set(c[0] + sp * Math.cos(u) * rad[0] * 0.98, c[1] + v * rad[1] * 0.98, c[2] + sp * Math.sin(u) * rad[2] * 0.98).addScaledVector(nv, len * 0.35); m.quaternion.setFromUnitVectors(up, nv); m.scale.set(len * 0.36, len * 0.3, len * 0.36); p.add(m); }
}
/** Eye with sclera, iris, pupil, highlight, eyelid and brow. */
function eye(p: THREE.Object3D, sx: number, y: number, z: number, r: number, iris: number, lidCol: number, browCol: number, sad = 0) {
  sph(p, 0xfafafa, [sx, y, z], [r, r * 1.08, r * 0.7], 0.3); sph(p, iris, [sx, y, z + r * 0.45], [r * 0.62, r * 0.66, r * 0.3], 0.12); sph(p, 0x050505, [sx, y, z + r * 0.62], [r * 0.32, r * 0.34, r * 0.2], 0.02); sph(p, 0xffffff, [sx + r * 0.16, y + r * 0.2, z + r * 0.78], r * 0.12, 1.1);
  if (hi()) { sph(p, lidCol, [sx, y + r * 0.62, z + r * 0.12], [r * 1.05, r * 0.46, r * 0.72], 0.14); box(p, browCol, [sx, y + r * 1.5, z + r * 0.15], [r * 1.5, r * 0.22, r * 0.2], 0.08, [0, 0, sad * Math.sign(sx || 1)]); }
}
function hand(p: THREE.Object3D, skin: number, y: number, s: number, claws = false) {
  sph(p, skin, [0, y, 0], [0.07 * s, 0.065 * s, 0.045 * s], 0.15);
  if (!hi()) return;
  for (let f = 0; f < 4; f++) { const fx = (f - 1.5) * 0.026 * s; const len = (0.05 + (f === 1 || f === 2 ? 0.012 : 0)) * s; cyl(p, skin, [fx, y - 0.075 * s, 0.01 * s], 0.0115 * s, len, 0.14); cyl(p, skin, [fx, y - 0.075 * s - len * 0.8, 0.018 * s], 0.0105 * s, len * 0.8, 0.14, [0.35, 0, 0]); sph(p, skin, [fx, y - 0.075 * s - len * 1.15, 0.03 * s], 0.0105 * s, 0.14); if (claws) con(p, 0x2a2a2a, [fx, y - 0.075 * s - len * 1.3, 0.036 * s], 0.006 * s, 0.025 * s, 0.1, [Math.PI + 0.5, 0, 0]); }
  cyl(p, skin, [0.055 * s, y - 0.02 * s, 0.025 * s], 0.0135 * s, 0.05 * s, 0.14, [0, 0, -0.7]); sph(p, skin, [0.075 * s, y - 0.04 * s, 0.03 * s], 0.0125 * s, 0.14);
}
function shoe(p: THREE.Object3D, col: number, legL: number, s: number, ang = 0) {
  box(p, tint(col, 0.5), [0, -legL + 0.012 * s, 0.05 * s], [0.145 * s, 0.025 * s, 0.29 * s], 0.05); sph(p, col, [0, -legL + 0.06 * s, 0.07 * s], [0.075 * s, 0.062 * s, 0.15 * s], 0.08); sph(p, tint(col, 1.25), [0, -legL + 0.045 * s, 0.17 * s], [0.07 * s, 0.045 * s, 0.07 * s], 0.1); box(p, tint(col, 0.6), [0, -legL + 0.03 * s, -0.05 * s], [0.12 * s, 0.05 * s, 0.05 * s], 0.05);
  if (hi()) { for (let i = 0; i < 3; i++) box(p, 0xe8e8e0, [0, -legL + 0.1 * s - i * 0.0, 0.04 * s + i * 0.035 * s], [0.07 * s, 0.006 * s, 0.012 * s], 0.2); sph(p, tint(col, 0.8), [0, -legL + 0.1 * s, -0.03 * s], [0.07 * s, 0.05 * s, 0.05 * s], 0.08); void ang; }
}

// ---------- species features ----------
type Ears = 'round' | 'pointy' | 'long' | 'floppy' | 'none' | 'big'; type Snout = 'short' | 'long' | 'flat' | 'beak' | 'none' | 'wide'; type Tail = 'thin' | 'thick' | 'bushy' | 'paddle' | 'none' | 'fan' | 'up' | 'stripe';
interface Species { ears: Ears; snout: Snout; tail: Tail; head: number; bulge?: boolean; extras?: string[] }
const SPECIES: Record<string, Species> = {
  human: { ears: 'none', snout: 'none', tail: 'none', head: 1 }, elf: { ears: 'pointy', snout: 'none', tail: 'none', head: 1 },
  otter: { ears: 'round', snout: 'short', tail: 'thick', head: 1.15 }, frog: { ears: 'none', snout: 'wide', tail: 'none', head: 1.25, bulge: true }, bear: { ears: 'round', snout: 'short', tail: 'none', head: 1.2 },
  cat: { ears: 'pointy', snout: 'short', tail: 'thin', head: 1.1 }, tiger: { ears: 'round', snout: 'short', tail: 'stripe', head: 1.2, extras: ['stripes'] }, mouse: { ears: 'big', snout: 'long', tail: 'thin', head: 1.1 }, rat: { ears: 'big', snout: 'long', tail: 'thin', head: 1.1 },
  rabbit: { ears: 'long', snout: 'short', tail: 'bushy', head: 1.1 }, porcupine: { ears: 'round', snout: 'long', tail: 'thin', head: 1.1, extras: ['quills'] }, beaver: { ears: 'round', snout: 'flat', tail: 'paddle', head: 1.15, extras: ['teeth'] },
  muskrat: { ears: 'round', snout: 'short', tail: 'thin', head: 1.1 }, stoat: { ears: 'round', snout: 'long', tail: 'thin', head: 1.0 }, lizard: { ears: 'none', snout: 'long', tail: 'thick', head: 1.05, extras: ['crest'] }, snake: { ears: 'none', snout: 'long', tail: 'thick', head: 1.0, extras: ['hood'] },
  fox: { ears: 'pointy', snout: 'long', tail: 'bushy', head: 1.1 }, possum: { ears: 'big', snout: 'long', tail: 'thin', head: 1.0 }, badger: { ears: 'round', snout: 'long', tail: 'none', head: 1.1, extras: ['facestripe'] }, turtle: { ears: 'none', snout: 'short', tail: 'none', head: 1.0, extras: ['shell'] },
  squirrel: { ears: 'pointy', snout: 'short', tail: 'up', head: 1.1 }, eagle: { ears: 'none', snout: 'beak', tail: 'fan', head: 1.1 }, dog: { ears: 'floppy', snout: 'long', tail: 'up', head: 1.15 }, pig: { ears: 'floppy', snout: 'flat', tail: 'none', head: 1.25 },
  turkey: { ears: 'none', snout: 'beak', tail: 'fan', head: 0.9, extras: ['wattle'] }, monkey: { ears: 'big', snout: 'short', tail: 'thin', head: 1.15, extras: ['heels'] }, dragon: { ears: 'pointy', snout: 'long', tail: 'thick', head: 1.2, extras: ['horns', 'wings'] },
  catfish: { ears: 'none', snout: 'wide', tail: 'paddle', head: 1.3, bulge: true, extras: ['whiskers'] }, mole: { ears: 'none', snout: 'long', tail: 'none', head: 1.1, extras: ['pinknose'] }, woodchuck: { ears: 'round', snout: 'short', tail: 'none', head: 1.15, extras: ['teeth'] },
  snowman: { ears: 'none', snout: 'long', tail: 'none', head: 1.0, extras: ['snowman'] }, bumble: { ears: 'pointy', snout: 'wide', tail: 'none', head: 1.2, extras: ['horns', 'fangs', 'bluefacebig'] }, gonzo: { ears: 'big', snout: 'long', tail: 'none', head: 1.1, extras: ['hooknose'] },
  fraggle: { ears: 'round', snout: 'short', tail: 'none', head: 1.1 }, ghost: { ears: 'none', snout: 'none', tail: 'none', head: 1.0 }, doll: { ears: 'none', snout: 'none', tail: 'none', head: 1.1, extras: ['yarn'] }, clown: { ears: 'none', snout: 'none', tail: 'none', head: 1.1, extras: ['clown'] }
};
interface BipedSpec { species: string; fur: number; belly?: number; top?: number; bottom?: number; hair?: number; hairStyle?: 'short' | 'long' | 'bun' | 'bald' | 'curly' | 'cap' | 'part'; hat?: 'top' | 'santa' | 'elf' | 'cap' | 'bonnet' | 'coon' | 'cowboy' | 'crown' | 'beret' | 'band' | 'helm'; hatCol?: number; hatCol2?: number; scale?: number; kid?: boolean; fat?: number; tall?: number; coat?: number; scarf?: number; glasses?: boolean; beard?: number; nose?: number; boots?: number; tool?: 'banjo' | 'washtub' | 'jug' | 'kazoo' | 'candycane' | 'bb' | 'sack' | 'lamp' | 'cane' | 'bag' | 'guitar' | 'keys' | 'drum' | 'sword' | 'hammer' | 'book' | 'wrench' | 'flag'; eye?: number; apron?: number; chain?: boolean; glow?: boolean; sleeveless?: boolean; skirt?: number; wings?: boolean }


function biped(sp: BipedSpec): Rig {
  const r = newRig(); const s = (sp.scale ?? 1) * (sp.kid ? 0.72 : 1); const sh = SPECIES[sp.species]; const fat = sp.fat ?? 1; const tall = sp.tall ?? 1;
  const fur = sp.fur, top = sp.top ?? fur, bot = sp.bottom ?? fur; const legL = 0.78 * s * tall, torsoH = 0.72 * s * tall, headR = 0.25 * s * sh.head * (sp.kid ? 1.15 : 1); const W = 0.36 * s * fat;
  seedFrom(sp.fur ^ (sp.species.length * 7919) ^ ((sp.top ?? 0) & 0xffff)); const g = pivot(r.group, [0, 0, 0]); const furry = sp.species !== 'human' && sp.species !== 'elf' && sp.species !== 'doll' && sp.species !== 'clown';
  for (const sx of [-1, 1]) { const lg = pivot(g, [sx * 0.13 * s * fat, legL, 0]); cyl(lg, bot, [0, -legL / 2 + 0.03, 0], 0.085 * s * fat, legL, 0.1); const bootC = sp.boots ?? (furry ? fur : 0x2a2420);
      if (hi()) { sph(lg, bot, [0, -legL * 0.5, 0.01], [0.092 * s * fat, 0.07 * s, 0.092 * s * fat], 0.1); cyl(lg, tint(bot, 1.1), [0, -0.1 * s, 0], 0.092 * s * fat, 0.03 * s, 0.1); cyl(lg, tint(bootC, 0.9), [0, -legL + 0.09 * s, 0], 0.086 * s * fat, 0.07 * s, 0.1); if (furry) furTufts(lg, bot, [0, -legL * 0.5, 0], [0.09 * s * fat, legL * 0.5, 0.09 * s * fat], 28, 0.06 * s); }
      shoe(lg, bootC, legL, s * fat); r.legs.push(lg); }
  sph(g, bot, [0, legL + 0.02 * s, 0], [W * 0.95, 0.13 * s, 0.2 * s * fat]);
  if (sp.skirt !== undefined) con(g, sp.skirt, [0, legL - 0.08 * s, 0], 0.34 * s * fat, 0.5 * s, 0.1);
  const tor = cyl(g, top, [0, legL + torsoH / 2, 0], W, torsoH, 0.14); tor.scale.z = W * 0.66;
  if (sp.coat !== undefined) { cyl(g, sp.coat, [0, legL + torsoH * 0.3, 0], W * 1.1, torsoH * 0.65, 0.12).scale.z = W * 0.72; }
  if (sp.belly !== undefined) sph(g, sp.belly, [0, legL + torsoH * 0.45, 0.12 * s], [W * 0.78, torsoH * 0.38, 0.14 * s], 0.15);
  if (sp.apron !== undefined) box(g, sp.apron, [0, legL + torsoH * 0.42, W * 0.5], [W * 1.2, torsoH * 0.7, 0.03], 0.12);
  if (sp.chain) cyl(g, 0xc9c9c9, [0, legL + torsoH * 0.55, W * 0.5], 0.22 * s, 0.03, 0.4, [Math.PI / 2, 0, 0]);
  if (hi()) {
    tor.scale.x = W * 0.9; sph(g, top, [0, legL + torsoH * 0.66, 0], [W * 1.02, torsoH * 0.4, W * 0.68], 0.14); sph(g, top, [0, legL + torsoH * 0.3, 0], [W * 0.97, torsoH * 0.34, W * 0.66], 0.14);
    const tz = W * 0.66 + 0.012; sph(g, top, [0, legL + torsoH - 0.03 * s, 0], [W * 0.98, 0.07 * s, W * 0.66], 0.14); cyl(g, tint(top, 0.85), [0, legL + torsoH + 0.035 * s, 0], 0.075 * s, 0.07 * s, 0.14); // shoulders + neck
    if (sp.coat !== undefined || sp.species === 'human' || sp.species === 'elf' || sp.species === 'clown') { for (let i = 0; i < 5; i++) sph(g, tint(sp.coat ?? top, 1.5), [0, legL + torsoH * (0.82 - i * 0.16), tz + 0.02], 0.018 * s, 0.35); box(g, tint(sp.coat ?? top, 0.7), [0, legL + torsoH * 0.5, tz + 0.004], [0.012, torsoH * 0.78, 0.01], 0.1); for (const sx of [-1, 1]) { box(g, tint(sp.coat ?? top, 1.15), [sx * 0.05 * s, legL + torsoH - 0.06 * s, tz + 0.006], [0.07 * s, 0.1 * s, 0.014], 0.12, [0, 0, sx * 0.5]); box(g, tint(sp.coat ?? top, 0.8), [sx * W * 0.55, legL + torsoH * 0.3, tz], [0.1 * s, 0.09 * s, 0.015], 0.1); } }
    cyl(g, 0x2a2018, [0, legL + 0.05 * s, 0], W * 0.97, 0.05 * s, 0.1).scale.z = W * 0.67; box(g, 0xd8b04a, [0, legL + 0.05 * s, tz + 0.01], [0.06 * s, 0.045 * s, 0.014], 0.5); // belt + buckle
    for (let i = 0; i < 8; i++) { const sxn = i % 2 ? 1 : -1; box(g, tint(top, 0.75), [sxn * (0.02 + (i >> 1) * 0.07) * s, legL + 0.12 * s + (i >> 1) * 0.15 * s, -tz], [0.012, 0.1 * s, 0.01], 0.05); }
    for (const sx of [-1, 1]) { sph(g, tint(bot, 1.1), [sx * 0.13 * s * fat, legL - 0.02 * s, 0.01], [0.1 * s * fat, 0.1 * s, 0.095 * s], 0.1); box(g, tint(bot, 0.72), [sx * 0.13 * s * fat, legL - 0.18 * s, 0.087 * s * fat], [0.008, 0.28 * s, 0.006], 0.05); } // hips, trouser creases
    if (furry) { furTufts(g, top === fur ? fur : fur, [0, legL + torsoH / 2, 0], [W, torsoH / 2, W * 0.66], 130, 0.075 * s); furTufts(g, fur, [0, legL + torsoH * 0.4, -0.02], [W * 0.9, torsoH * 0.3, W * 0.7], 40, 0.07 * s); }
    if (sp.species === 'doll' || sp.species === 'bear' || sp.species === 'tiger' || sp.species === 'mouse' || sp.species === 'monkey' || sp.species === 'rabbit') for (let i = 0; i < 22; i++) box(g, 0x2a1c14, [0, legL + 0.06 * s + i * (torsoH - 0.1 * s) / 22, tz + 0.006], [0.02 * s, 0.008, 0.008], 0.05, [0, 0, (i % 2) * 0.9 - 0.45]); // plush stitching
  }
  if (sp.scarf !== undefined) { cyl(g, sp.scarf, [0, legL + torsoH + 0.02 * s, 0], W * 0.75, 0.1 * s, 0.2); box(g, sp.scarf, [W * 0.55, legL + torsoH - 0.2 * s, W * 0.5], [0.1 * s, 0.4 * s, 0.04], 0.2); }
  if (sp.species === 'snowman') { sph(g, 0xf4f8ff, [0, legL + torsoH * 0.5, 0], [W * 1.5, torsoH * 0.8, W * 1.2], 0.4); }
  for (const sx of [-1, 1]) { const ar = pivot(g, [sx * (W + 0.05 * s), legL + torsoH - 0.07 * s, 0]); const sleeveC = sp.sleeveless ? fur : (sp.coat ?? top); const arm = cyl(ar, sleeveC, [0, -0.27 * s * tall, 0], 0.065 * s, 0.56 * s * tall, 0.12); void arm; const handC = furry && !sp.sleeveless ? fur : (sp.species === 'doll' ? sp.fur : 0xf0c8a0);
      if (hi()) { sph(ar, sleeveC, [0, 0, 0], 0.085 * s, 0.12); sph(ar, sleeveC, [0, -0.27 * s * tall, -0.01], [0.072 * s, 0.07 * s, 0.072 * s], 0.12); cyl(ar, tint(sleeveC, 0.8), [0, -0.5 * s * tall, 0], 0.072 * s, 0.045 * s, 0.1); cyl(ar, tint(sleeveC, 1.18), [0, -0.53 * s * tall, 0], 0.07 * s, 0.015 * s, 0.1); if (furry && !sp.sleeveless) furTufts(ar, handC, [0, -0.27 * s * tall, 0], [0.065 * s, 0.28 * s * tall, 0.065 * s], 24, 0.055 * s); }
      const hg = pivot(ar, [0, -0.58 * s * tall, 0]); hand(hg, handC, 0, s, furry && (sp.species === 'bumble' || sp.species === 'dragon' || sp.species === 'cat' || sp.species === 'tiger')); r.arms.push(ar); }
  const hd = pivot(g, [0, legL + torsoH + headR * 0.85, 0]); r.head = hd; const faceCol = furry ? fur : (sp.species === 'doll' ? fur : 0xf0c8a0);
  if (sp.species === 'ghost') { /* handled by object builder */ }
  sph(hd, faceCol, [0, 0, 0], [headR, headR * (sp.species === 'frog' || sp.species === 'catfish' ? 0.8 : 1.02), headR * 0.95], 0.18);
  const eyeC = sp.eye ?? 0x111111; const ez = headR * 0.82; const ex = headR * 0.38;
  if (sh.bulge) { for (const sx of [-1, 1]) { sph(hd, faceCol, [sx * ex, headR * 0.7, ez * 0.5], headR * 0.36, 0.2); eye(hd, sx * ex, headR * 0.78, ez * 0.6, headR * 0.26, hi() ? 0xd8a020 : eyeC, faceCol, tint(faceCol, 0.6)); } }
  else for (const sx of [-1, 1]) { if (hi()) eye(hd, sx * ex, headR * 0.12, ez, headR * 0.17, sp.eye !== undefined ? sp.eye : (furry ? 0x2a1608 : 0x3a6a8a), faceCol, sp.hair !== undefined ? sp.hair : tint(faceCol, 0.55), sp.kid ? 0.15 : 0); else { sph(hd, 0xffffff, [sx * ex, headR * 0.12, ez], headR * 0.16, 0.3); sph(hd, eyeC, [sx * ex, headR * 0.12, ez + headR * 0.11], headR * 0.09, 0.05); } }
  if (hi()) { for (const sx of [-1, 1]) { sph(hd, 0xff9aa0, [sx * headR * 0.62, -headR * 0.18, ez * 0.78], [headR * 0.15, headR * 0.1, headR * 0.06], 0.12); } sph(hd, tint(faceCol, 0.95), [0, -headR * 0.05, ez + headR * 0.05], [headR * 0.1, headR * 0.16, headR * 0.1], 0.14); sph(hd, 0x8a2a3a, [0, -headR * 0.5, ez * 0.86], [headR * 0.2, headR * 0.05, headR * 0.06], 0.1); sph(hd, 0xe0707a, [0, -headR * 0.54, ez * 0.84], [headR * 0.11, headR * 0.03, headR * 0.05], 0.1); for (const sx of [-1, 1]) box(hd, tint(faceCol, 0.65), [sx * headR * 0.1, -headR * 0.05, ez + headR * 0.17], [headR * 0.03, headR * 0.05, headR * 0.03], 0.05); if (furry) { furTufts(hd, faceCol, [0, 0, 0], [headR, headR, headR * 0.95], 90, headR * 0.28); furTufts(hd, faceCol, [0, headR * 0.3, -headR * 0.2], [headR * 0.9, headR * 0.7, headR * 0.8], 40, headR * 0.3); } }
  const nose = sp.nose ?? (furry ? 0x1b1b1b : 0xe0a58a);
  switch (sh.snout) {
    case 'short': sph(hd, faceCol, [0, -headR * 0.25, ez * 0.95], [headR * 0.42, headR * 0.3, headR * 0.35], 0.18); sph(hd, nose, [0, -headR * 0.12, ez * 0.95 + headR * 0.3], headR * 0.1, 0.1); break;
    case 'long': con(hd, faceCol, [0, -headR * 0.15, ez + headR * 0.45], headR * 0.33, headR * 1.1, 0.18, [Math.PI / 2, 0, 0]); sph(hd, nose, [0, -headR * 0.15, ez + headR * 1.0], headR * 0.12, 0.1); break;
    case 'flat': sph(hd, sp.species === 'pig' ? 0xf0a0a8 : faceCol, [0, -headR * 0.2, ez + headR * 0.1], [headR * 0.5, headR * 0.36, headR * 0.22], 0.2); sph(hd, 0x3a2a2a, [-headR * 0.15, -headR * 0.2, ez + headR * 0.3], headR * 0.06, 0.05); sph(hd, 0x3a2a2a, [headR * 0.15, -headR * 0.2, ez + headR * 0.3], headR * 0.06, 0.05); break;
    case 'beak': con(hd, 0xf0b020, [0, -headR * 0.15, ez + headR * 0.35], headR * 0.32, headR * 0.8, 0.25, [Math.PI / 2, 0, 0]); break;
    case 'wide': box(hd, 0x2a1210, [0, -headR * 0.42, ez * 0.88], [headR * 1.2, headR * 0.1, headR * 0.12], 0.05); box(hd, sp.species === 'bumble' ? 0x3a78d8 : faceCol, [0, -headR * 0.3, ez * 0.7], [headR * 1.4, headR * 0.35, headR * 0.5], 0.15); break;
    default: break;
  }
  if (sp.species === 'human' || sp.species === 'elf' || sp.species === 'clown') { sph(hd, 0xe39a86, [0, -headR * 0.12, ez + headR * 0.1], headR * 0.13, 0.12); box(hd, 0x8a2a2a, [0, -headR * 0.45, ez * 0.9], [headR * 0.36, headR * 0.06, headR * 0.05], 0.05); }
  if (sp.species === 'clown') { sph(hd, 0xe01b2f, [0, -headR * 0.1, ez + headR * 0.15], headR * 0.17, 0.3); }
  switch (sh.ears) {
    case 'round': for (const sx of [-1, 1]) sph(hd, faceCol, [sx * headR * 0.78, headR * 0.78, 0], headR * 0.3, 0.15); break;
    case 'big': for (const sx of [-1, 1]) { sph(hd, faceCol, [sx * headR * 0.85, headR * 0.7, 0], [headR * 0.42, headR * 0.5, headR * 0.1], 0.15); sph(hd, 0xf0a0a8, [sx * headR * 0.85, headR * 0.7, headR * 0.06], [headR * 0.28, headR * 0.35, headR * 0.05], 0.2); } break;
    case 'pointy': for (const sx of [-1, 1]) con(hd, faceCol, [sx * headR * 0.6, headR * 0.95, 0], headR * 0.28, headR * 0.6, 0.15, [0, 0, -sx * 0.25]); break;
    case 'long': for (const sx of [-1, 1]) sph(hd, faceCol, [sx * headR * 0.38, headR * 1.7, 0], [headR * 0.2, headR * 0.85, headR * 0.1], 0.15); break;
    case 'floppy': for (const sx of [-1, 1]) sph(hd, sp.hair ?? faceCol, [sx * headR * 0.95, -headR * 0.05, 0], [headR * 0.14, headR * 0.5, headR * 0.3], 0.15); break;
    default: break;
  }
  const ex2 = sh.extras ?? [];
  if (ex2.includes('stripes')) for (let i = 0; i < 4; i++) box(g, 0x1c1c1c, [0, legL + 0.1 * s + i * 0.16 * s, W * 0.62], [W * 1.3, 0.05 * s, 0.05], 0.05);
  if (ex2.includes('quills')) for (let i = 0; i < 14; i++) con(g, 0x3a2a22, [Math.sin(i * 1.7) * W * 0.6, legL + torsoH * (0.2 + (i % 5) * 0.16), -W * 0.65], 0.04 * s, 0.4 * s, 0.1, [-1.2, 0, Math.sin(i) * 0.4]);
  if (ex2.includes('teeth')) box(hd, 0xffffff, [0, -headR * 0.4, ez + headR * 0.25], [headR * 0.18, headR * 0.2, headR * 0.05], 0.4);
  if (ex2.includes('crest')) for (let i = 0; i < 4; i++) con(hd, 0xd04a2a, [0, headR * (0.9 - i * 0.3), -headR * i * 0.3], headR * 0.12, headR * 0.5, 0.2);
  if (ex2.includes('hood')) { sph(hd, fur, [0, 0, -headR * 0.2], [headR * 1.35, headR * 1.15, headR * 0.3], 0.15); }
  if (ex2.includes('facestripe')) { box(hd, 0x111111, [-headR * 0.32, headR * 0.1, ez * 0.7], [headR * 0.18, headR * 1.1, 0.04], 0.05); box(hd, 0x111111, [headR * 0.32, headR * 0.1, ez * 0.7], [headR * 0.18, headR * 1.1, 0.04], 0.05); }
  if (ex2.includes('shell')) sph(g, 0x6a8a3a, [0, legL + torsoH * 0.55, -W * 0.8], [W * 1.1, torsoH * 0.6, W * 0.6], 0.15);
  if (ex2.includes('wattle')) sph(hd, 0xd02a2a, [0, -headR * 0.45, ez * 0.8], [headR * 0.14, headR * 0.3, headR * 0.1], 0.3);
  if (ex2.includes('heels')) for (const sx of [-1, 1]) sph(g, 0xc8102e, [sx * 0.13 * s, 0.07 * s, -0.02], 0.08 * s, 0.2);
  if (ex2.includes('horns')) for (const sx of [-1, 1]) con(hd, 0xe8d8a8, [sx * headR * 0.55, headR * 1.05, 0], headR * 0.15, headR * 0.7, 0.2, [0, 0, -sx * 0.4]);
  if (ex2.includes('fangs')) for (const sx of [-1, 1]) con(hd, 0xffffff, [sx * headR * 0.25, -headR * 0.5, ez * 0.9], headR * 0.07, headR * 0.3, 0.4, [Math.PI, 0, 0]);
  if (ex2.includes('hooknose')) { cyl(hd, faceCol, [0, -headR * 0.2, ez + headR * 0.5], headR * 0.12, headR * 1.1, 0.15, [Math.PI / 2 - 0.4, 0, 0]); }
  if (ex2.includes('pinknose')) sph(hd, 0xf08aa0, [0, -headR * 0.15, ez + headR * 0.9], headR * 0.2, 0.3);
  if (ex2.includes('whiskers')) for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) cyl(hd, 0x222222, [sx * headR * 0.7, -headR * (0.3 + k * 0.15), ez * 0.7], 0.012 * s, headR * 0.9, 0.05, [0, 0, Math.PI / 2 + sx * (k - 0.5) * 0.3]);
  if (ex2.includes('snowman')) { sph(hd, 0xf4f8ff, [0, -headR * 0.1, 0], [headR * 1.1, headR * 1.1, headR * 1.05], 0.4); for (let i = 0; i < 4; i++) sph(hd, 0x222222, [(i - 1.5) * headR * 0.18, -headR * 0.45 - Math.abs(i - 1.5) * headR * 0.04, ez * 0.95], headR * 0.05, 0.05); }
  if (ex2.includes('yarn')) for (let i = 0; i < 9; i++) cyl(hd, sp.hair ?? 0xd8a43a, [Math.cos(i * 0.7) * headR * 0.95, headR * 0.35 - i * 0.04 * s, Math.sin(i * 0.7) * headR * 0.4], 0.04 * s, 0.4 * s, 0.1, [0, 0, 0.2]);
  if (ex2.includes('clown')) { for (const sx of [-1, 1]) sph(hd, 0x3a78d8, [sx * headR * 0.8, headR * 0.35, 0], headR * 0.35, 0.3); }
  if (ex2.includes('bluefacebig')) { sph(hd, 0x3a78d8, [0, -headR * 0.1, ez * 0.4], [headR * 0.8, headR * 0.7, headR * 0.5], 0.2); }
  if (sp.beard !== undefined) { sph(hd, sp.beard, [0, -headR * 0.55, ez * 0.55], [headR * 0.8, headR * 0.65, headR * 0.45], 0.4); sph(hd, sp.beard, [0, -headR * 0.1, ez * 0.9], [headR * 0.5, headR * 0.12, headR * 0.12], 0.4); }
  if (sp.glasses) for (const sx of [-1, 1]) { cyl(hd, 0x222222, [sx * ex, headR * 0.12, ez + headR * 0.1], headR * 0.24, 0.03, 0.05, [Math.PI / 2, 0, 0]); }
  if (sp.hair !== undefined && (sp.species === 'human' || sp.species === 'elf' || sp.species === 'clown' || sp.species === 'doll')) {
    const hs = sp.hairStyle ?? 'short'; if (hs !== 'bald') { sph(hd, sp.hair, [0, headR * 0.28, -headR * 0.12], [headR * 1.06, headR * 0.86, headR * 1.02], 0.15); }
    if (hs === 'long') sph(hd, sp.hair, [0, -headR * 0.5, -headR * 0.5], [headR * 1.0, headR * 1.3, headR * 0.5], 0.15);
    if (hi() && hs !== 'bald') { for (let i = 0; i < 70; i++) { const u = rnd() * Math.PI * 2, v = rnd() * 0.9 + 0.1; const sp2 = Math.sqrt(1 - v * v); const nv = new THREE.Vector3(sp2 * Math.cos(u), v, sp2 * Math.sin(u)); if (nv.z > 0.55 && nv.y < 0.5) continue; const m = new THREE.Mesh(TUFT(), M(jit(sp.hair, 0.3), 0.1)); m.position.set(nv.x * headR * 1.04, headR * 0.1 + nv.y * headR * 1.04, nv.z * headR * 1.0 - headR * 0.1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nv); m.scale.set(headR * 0.1, headR * (hs === 'long' ? 0.75 : 0.42), headR * 0.1); hd.add(m); } for (let i = 0; i < 5; i++) box(hd, sp.hair, [(i - 2) * headR * 0.28, headR * 0.72, ez * 0.9], [headR * 0.3, headR * 0.12, headR * 0.1], 0.1, [0.4, 0, (i - 2) * 0.12]); }
    if (hs === 'bun') sph(hd, sp.hair, [0, headR * 1.2, -headR * 0.3], headR * 0.4, 0.15);
    if (hs === 'curly') for (let i = 0; i < 8; i++) sph(hd, sp.hair, [Math.cos(i * 0.8) * headR * 0.9, headR * 0.5, Math.sin(i * 0.8) * headR * 0.9], headR * 0.28, 0.15);
    if (hs === 'part') box(hd, 0x111111, [headR * 0.2, headR * 0.98, headR * 0.1], [0.02, 0.02, headR * 1.2], 0.05);
  }
  const hc = sp.hatCol ?? 0xc8102e, hc2 = sp.hatCol2 ?? 0xffffff;
  switch (sp.hat) {
    case 'top': cyl(hd, hc, [0, headR * 1.0, 0], headR * 1.25, 0.04 * s, 0.1); cyl(hd, hc, [0, headR * 1.0 + 0.2 * s, 0], headR * 0.75, 0.4 * s, 0.1); cyl(hd, hc2, [0, headR * 1.0 + 0.1 * s, 0], headR * 0.77, 0.07 * s, 0.1); break;
    case 'santa': con(hd, hc, [0, headR * 1.3, -headR * 0.15], headR * 0.95, headR * 1.6, 0.4, [-0.25, 0, 0]); cyl(hd, hc2, [0, headR * 0.72, 0], headR * 1.05, headR * 0.28, 0.4); sph(hd, hc2, [0, headR * 2.0, -headR * 0.55], headR * 0.26, 0.4); break;
    case 'elf': con(hd, hc, [0, headR * 1.4, -headR * 0.1], headR * 0.9, headR * 1.7, 0.3, [-0.2, 0, 0]); cyl(hd, hc2, [0, headR * 0.7, 0], headR * 1.0, headR * 0.15, 0.3); sph(hd, hc2, [0, headR * 2.2, -headR * 0.5], headR * 0.16, 0.3); break;
    case 'cap': sph(hd, hc, [0, headR * 0.55, 0], [headR * 1.08, headR * 0.65, headR * 1.08], 0.15); box(hd, hc, [0, headR * 0.45, headR * 0.95], [headR * 1.0, 0.03, headR * 0.5], 0.15); break;
    case 'bonnet': sph(hd, hc, [0, headR * 0.5, -headR * 0.1], [headR * 1.12, headR * 0.8, headR * 1.1], 0.15); cyl(hd, hc2, [0, headR * 0.3, headR * 0.3], headR * 1.0, 0.04, 0.15); break;
    case 'coon': sph(hd, 0x6a4a2a, [0, headR * 0.6, 0], [headR * 1.1, headR * 0.6, headR * 1.1], 0.12); cyl(hd, 0x3a2a1a, [-headR * 0.2, headR * 0.5, -headR * 1.1], 0.06, headR * 1.2, 0.1, [0.3, 0, 0]); break;
    case 'cowboy': cyl(hd, hc, [0, headR * 0.95, 0], headR * 1.7, 0.03, 0.1); cyl(hd, hc, [0, headR * 1.25, 0], headR * 0.75, 0.35 * s, 0.1); break;
    case 'crown': for (let i = 0; i < 6; i++) con(hd, 0xffd24a, [Math.cos(i / 6 * 6.28) * headR * 0.7, headR * 1.05, Math.sin(i / 6 * 6.28) * headR * 0.7], headR * 0.12, headR * 0.35, 0.8); cyl(hd, 0xffd24a, [0, headR * 0.92, 0], headR * 0.74, headR * 0.15, 0.8); break;
    case 'beret': sph(hd, hc, [0, headR * 0.85, 0], [headR * 1.15, headR * 0.28, headR * 1.15], 0.12); break;
    case 'band': cyl(hd, hc, [0, headR * 0.6, 0], headR * 1.05, headR * 0.2, 0.2); break;
    case 'helm': sph(hd, 0x2a60c8, [0, headR * 0.3, 0], [headR * 1.25, headR * 1.2, headR * 1.2], 0.3); box(hd, 0x8ad8ff, [0, 0, headR * 1.0], [headR * 1.2, headR * 0.45, 0.04], 0.5); break;
    default: break;
  }
  if (sp.glow) sph(hd, 0xff2020, [0, -headR * 0.15, ez + headR * 0.95], headR * 0.2, 1.6);
  if (sp.wings) for (const sx of [-1, 1]) { const w = box(g, 0xcfe0ff, [sx * 0.5 * s, legL + torsoH * 0.7, -0.25 * s], [0.6 * s, 0.7 * s, 0.03], 0.35, [0, sx * 0.4, sx * 0.3]); void w; }
  // tail
  const tl = pivot(g, [0, legL + 0.1 * s, -W * 0.65]); r.tail = tl;
  switch (sh.tail) {
    case 'thin': cyl(tl, fur, [0, -0.15 * s, -0.25 * s], 0.025 * s, 0.7 * s, 0.1, [1.2, 0, 0]); break;
    case 'thick': con(tl, fur, [0, -0.05 * s, -0.3 * s], 0.1 * s, 0.75 * s, 0.15, [-1.4, 0, 0]); break;
    case 'bushy': sph(tl, sp.belly ?? fur, [0, 0.05 * s, -0.12 * s], [0.12 * s, 0.14 * s, 0.2 * s], 0.2); break;
    case 'paddle': box(tl, 0x3a2a1c, [0, -0.1 * s, -0.35 * s], [0.28 * s, 0.05 * s, 0.5 * s], 0.1); break;
    case 'fan': for (let i = -3; i <= 3; i++) cyl(tl, i % 2 ? hc2 : fur, [i * 0.1 * s, 0.3 * s, -0.2 * s], 0.05 * s, 0.7 * s, 0.15, [-0.3, 0, -i * 0.28]); break;
    case 'up': sph(tl, fur, [0, 0.45 * s, -0.2 * s], [0.14 * s, 0.4 * s, 0.14 * s], 0.2); break;
    case 'stripe': cyl(tl, fur, [0, -0.1 * s, -0.4 * s], 0.05 * s, 0.9 * s, 0.1, [1.1, 0, 0]); for (let i = 0; i < 4; i++) cyl(tl, 0x1c1c1c, [0, -0.0 * s - i * 0.02 * s, -(0.15 + i * 0.18) * s], 0.055 * s, 0.05 * s, 0.05, [1.1, 0, 0]); break;
    default: break;
  }
  if (hi() && sh.tail !== 'none') furTufts(tl, sh.tail === 'bushy' || sh.tail === 'up' ? (sp.belly ?? fur) : fur, [0, 0, -0.2 * s], [0.07 * s, 0.07 * s, 0.3 * s], sh.tail === 'bushy' || sh.tail === 'up' ? 50 : 24, 0.06 * s);
  addTool(r, g, sp, s, legL, torsoH, W);
  r.height = legL + torsoH + headR * 2.2 + (sp.hat === 'top' ? 0.4 * s : sp.hat === 'santa' || sp.hat === 'elf' ? headR : 0.05); r.group.add(g); bake(r); return r;
}
function addTool(r: Rig, g: THREE.Object3D, sp: BipedSpec, s: number, legL: number, torsoH: number, W: number) {
  const arm = r.arms[1]; if (!sp.tool || !arm) return; const hand: P = [0, -0.6 * s, 0.05];
  switch (sp.tool) {
    case 'candycane': for (let i = 0; i < 6; i++) cyl(arm, i % 2 ? 0xffffff : 0xe01b2f, [hand[0], hand[1] + 0.1 * s + i * 0.1 * s, 0.1 * s], 0.035 * s, 0.1 * s, 0.6); break;
    case 'banjo': cyl(g, 0xd8c8a0, [0.2 * s, legL + torsoH * 0.45, W + 0.1], 0.2 * s, 0.05, 0.2, [Math.PI / 2 - 0.2, 0, 0]); cyl(g, 0x8a5a2b, [0.38 * s, legL + torsoH * 0.9, W + 0.15], 0.025, 0.6 * s, 0.1, [0, 0, -0.6]); break;
    case 'guitar': sph(g, 0xc8862b, [0.2 * s, legL + torsoH * 0.4, W + 0.1], [0.2 * s, 0.26 * s, 0.06 * s], 0.2); cyl(g, 0x4a2a14, [0.4 * s, legL + torsoH * 0.85, W + 0.12], 0.03, 0.6 * s, 0.1, [0, 0, -0.9]); break;
    case 'washtub': cyl(g, 0xa8b0b8, [0, legL + torsoH * 0.2, W + 0.25], 0.28 * s, 0.3 * s, 0.25); cyl(g, 0x8a5a2b, [0.1 * s, legL + torsoH * 1.1, W + 0.3], 0.02, 0.9 * s, 0.1, [0, 0, -0.15]); break;
    case 'jug': cyl(arm, 0x6a8a52, [0, hand[1], 0.12 * s], 0.1 * s, 0.22 * s, 0.2); break;
    case 'kazoo': cyl(arm, 0xc8c8c8, [0, hand[1] + 0.05, 0.1 * s], 0.03 * s, 0.2 * s, 0.4, [Math.PI / 2, 0, 0]); break;
    case 'sack': sph(g, 0x8a5a2b, [0, legL + torsoH * 0.8, -W - 0.2 * s], [0.34 * s, 0.4 * s, 0.26 * s], 0.15); break;
    case 'bb': cyl(arm, 0x7a4a22, [0, hand[1], 0.35 * s], 0.025 * s, 0.9 * s, 0.1, [Math.PI / 2, 0, 0]); box(arm, 0x3a2a1a, [0, hand[1] - 0.04 * s, 0.1 * s], [0.04, 0.1, 0.25], 0.1); break;
    case 'lamp': cyl(arm, 0xffd98a, [0, hand[1] + 0.2 * s, 0.1 * s], 0.15 * s, 0.25 * s, 1.0); break;
    case 'cane': cyl(arm, 0x3a2a1a, [0, hand[1] - 0.1 * s, 0.05], 0.02 * s, 1.0 * s, 0.1); break;
    case 'bag': box(arm, 0x4a3a2a, [0, hand[1] - 0.05 * s, 0.1 * s], [0.25 * s, 0.2 * s, 0.1 * s], 0.1); break;
    case 'keys': cyl(arm, 0xe0c040, [0, hand[1] - 0.05 * s, 0.1 * s], 0.06 * s, 0.02, 0.5, [Math.PI / 2, 0, 0]); break;
    case 'drum': cyl(g, 0xc8102e, [0, legL + torsoH * 0.35, W + 0.2], 0.22 * s, 0.2 * s, 0.2); break;
    case 'sword': cyl(arm, 0xe8f0ff, [0, hand[1] + 0.25 * s, 0.1 * s], 0.02 * s, 0.7 * s, 0.6); break;
    case 'hammer': cyl(arm, 0x6a4a2a, [0, hand[1] + 0.1 * s, 0.05], 0.02 * s, 0.5 * s, 0.1); box(arm, 0x888888, [0, hand[1] + 0.38 * s, 0.05], [0.2 * s, 0.1 * s, 0.1 * s], 0.2); break;
    case 'book': box(arm, 0x7a2a2a, [0, hand[1] - 0.02 * s, 0.1 * s], [0.14 * s, 0.2 * s, 0.04], 0.15); break;
    case 'wrench': cyl(arm, 0xbbbbbb, [0, hand[1] + 0.1 * s, 0.05], 0.02 * s, 0.4 * s, 0.3); break;
    case 'flag': cyl(g, 0x888888, [W + 0.4 * s, legL + torsoH * 0.9, 0.1], 0.02, 1.0 * s, 0.2); box(g, 0xd62839, [W + 0.4 * s, legL + torsoH * 1.4, 0.1], [0.4 * s, 0.25 * s, 0.02], 0.2); break;
    default: break;
  }
}

// ---------- four legged characters ----------
interface QuadSpec { kind: 'reindeer' | 'dog' | 'horse' | 'elephant' | 'lion' | 'deer'; body: number; belly?: number; nose?: number; scale?: number; antlers?: boolean; glow?: boolean; collar?: number; spots?: boolean; saddle?: number; wings?: boolean; blanket?: number; bells?: boolean; rocker?: boolean; hair?: number; fawn?: boolean; star?: number }
function quad(sp: QuadSpec): Rig {
  seedFrom(sp.body ^ 977); const r = newRig(); const s = sp.scale ?? 1; const g = pivot(r.group, [0, 0, 0]); const el = sp.kind === 'elephant', hs = sp.kind === 'horse' || sp.kind === 'reindeer' || sp.kind === 'deer'; const legL = (el ? 0.7 : sp.kind === 'dog' ? 0.38 : 0.8) * s; const bodyL = (el ? 1.5 : sp.kind === 'dog' ? 0.8 : 1.2) * s; const bodyH = (el ? 0.8 : 0.45) * s;
  sph(g, sp.body, [0, legL + bodyH * 0.55, 0], [bodyH * 0.8, bodyH, bodyL * 0.6], 0.15); if (sp.belly !== undefined) sph(g, sp.belly, [0, legL + bodyH * 0.2, 0.05], [bodyH * 0.62, bodyH * 0.55, bodyL * 0.5], 0.15);
  if (sp.blanket !== undefined) box(g, sp.blanket, [0, legL + bodyH * 1.1, 0], [bodyH * 1.2, 0.05, bodyL * 0.5], 0.2);
  if (sp.saddle !== undefined) box(g, sp.saddle, [0, legL + bodyH * 1.25, 0.05], [bodyH * 0.9, 0.08, bodyL * 0.3], 0.2);
  const lp: P[] = [[-1, 1, 1], [1, 1, 1], [-1, 1, -1], [1, 1, -1]];
  for (const [sx, , sz] of lp) { const lg = pivot(g, [sx * bodyH * 0.45, legL + bodyH * 0.15, sz * bodyL * 0.3]); cyl(lg, sp.body, [0, -legL / 2, 0], (el ? 0.16 : 0.06) * s, legL, 0.12); box(lg, sp.kind === 'horse' || sp.kind === 'reindeer' || sp.kind === 'deer' ? 0x2a1c14 : sp.body, [0, -legL + 0.03 * s, 0.03], [0.12 * s, 0.07 * s, 0.14 * s], 0.05); r.legs.push(lg); }
  const nk = pivot(g, [0, legL + bodyH * 0.9, bodyL * 0.38]); const nl = (hs ? 0.5 : el ? 0.3 : 0.2) * s; cyl(nk, sp.body, [0, nl * 0.4, nl * 0.2], 0.1 * s * (el ? 1.8 : 1), nl, 0.15, [0.5, 0, 0]);
  const hd = pivot(nk, [0, nl * 0.85, nl * 0.5]); r.head = hd; const hr = (el ? 0.3 : sp.kind === 'dog' ? 0.2 : 0.17) * s; sph(hd, sp.body, [0, 0, 0], [hr, hr * 0.95, hr * 1.15], 0.15);
  const mz = sp.kind === 'dog' ? 0.5 : hs ? 0.8 : 0.45; sph(hd, sp.belly ?? sp.body, [0, -hr * 0.3, hr * (1.0 + mz * 0.4)], [hr * 0.6, hr * 0.5, hr * mz], 0.15);
  sph(hd, sp.nose ?? 0x1a1a1a, [0, -hr * 0.2, hr * (1.5 + mz * 0.6)], hr * 0.2, sp.glow ? 1.8 : 0.08); if (sp.glow) { sph(hd, 0xff2020, [0, -hr * 0.2, hr * (1.5 + mz * 0.6)], hr * 0.34, 2.2); }
  for (const sx of [-1, 1]) { if (hi()) eye(hd, sx * hr * 0.6, hr * 0.22, hr * 0.78, hr * 0.2, 0x3a2410, sp.body, tint(sp.body, 0.6)); else { sph(hd, 0xffffff, [sx * hr * 0.55, hr * 0.2, hr * 0.85], hr * 0.2, 0.3); sph(hd, 0x111111, [sx * hr * 0.55, hr * 0.2, hr * 1.0], hr * 0.1, 0.05); } }
  if (hi()) { for (const sx of [-1, 1]) { sph(hd, 0x1a1010, [sx * hr * 0.14, -hr * 0.18, hr * (1.5 + mz * 0.6) + hr * 0.1], hr * 0.05, 0.05); } box(hd, 0x3a1818, [0, -hr * 0.42, hr * (1.0 + mz * 0.5)], [hr * 0.4, hr * 0.03, hr * 0.5], 0.05); sph(hd, 0xe0707a, [0, -hr * 0.44, hr * (1.0 + mz * 0.4)], [hr * 0.14, hr * 0.03, hr * 0.2], 0.1); for (let k = 0; k < 6; k++) cyl(hd, 0xdddddd, [(k - 2.5) * hr * 0.09, -hr * 0.25, hr * (1.45 + mz * 0.4)], 0.004 * s, hr * 0.5, 0.1, [Math.PI / 2, 0, (k - 2.5) * 0.12]); furTufts(hd, sp.body, [0, 0, 0], [hr, hr * 0.95, hr * 1.1], 70, hr * 0.28); furTufts(hd, sp.belly ?? sp.body, [0, -hr * 0.3, hr * (1.0 + mz * 0.4)], [hr * 0.6, hr * 0.5, hr * mz], 30, hr * 0.2); }
  for (const sx of [-1, 1]) { if (el) sph(hd, sp.body, [sx * hr * 1.2, hr * 0.2, -hr * 0.1], [hr * 0.15, hr * 1.1, hr * 1.0], 0.12); else if (sp.kind === 'dog') sph(hd, sp.hair ?? sp.body, [sx * hr * 0.9, 0, -hr * 0.2], [hr * 0.15, hr * 0.6, hr * 0.35], 0.12); else con(hd, sp.body, [sx * hr * 0.6, hr * 1.1, -hr * 0.2], hr * 0.22, hr * 0.7, 0.12, [0, 0, -sx * 0.4]); }
  if (sp.antlers) for (const sx of [-1, 1]) { cyl(hd, 0xd8c8a0, [sx * hr * 0.5, hr * 1.5, -hr * 0.3], 0.02 * s, hr * 2.2, 0.2, [0, 0, -sx * 0.45]); for (let k = 0; k < 3; k++) cyl(hd, 0xd8c8a0, [sx * (hr * (0.9 + k * 0.35)), hr * (1.8 + k * 0.55), -hr * 0.3], 0.016 * s, hr * 0.9, 0.2, [0.3, 0, -sx * (0.9 + k * 0.1)]); }
  if (el) { for (let i = 0; i < 5; i++) cyl(hd, sp.body, [0, -hr * 0.3 - i * hr * 0.35, hr * (1.2 + i * 0.25)], hr * (0.3 - i * 0.03), hr * 0.5, 0.15, [0.7 + i * 0.15, 0, 0]); for (const sx of [-1, 1]) con(hd, 0xf4f0e0, [sx * hr * 0.35, -hr * 0.6, hr * 1.3], hr * 0.07, hr * 0.5, 0.3, [1.2, 0, 0]); }
  if (sp.kind === 'lion') { for (let i = 0; i < 10; i++) sph(hd, sp.hair ?? 0xd09030, [Math.cos(i * 0.63) * hr * 1.1, Math.sin(i * 0.63) * hr * 1.1, -hr * 0.3], hr * 0.5, 0.2); }
  if (hi()) {
    if (sp.kind !== 'elephant') furTufts(g, sp.body, [0, legL + bodyH * 0.55, 0], [bodyH * 0.8, bodyH, bodyL * 0.6], 260, 0.08 * s); else for (let i = 0; i < 80; i++) { const an = rnd() * 6.28; box(g, tint(sp.body, 0.85), [Math.cos(an) * bodyH * 0.78, legL + bodyH * (0.2 + rnd() * 0.8), (rnd() - 0.5) * bodyL * 0.9], [0.18 * s, 0.01, 0.01], 0.05, [0, 0, an]); } // elephant skin wrinkles
    furTufts(nk, sp.body, [0, nl * 0.4, nl * 0.2], [0.1 * s, nl * 0.5, 0.1 * s], 40, 0.07 * s);
    if (sp.kind === 'horse' || sp.kind === 'reindeer' || sp.kind === 'deer') for (let i = 0; i < 26; i++) { const t2 = i / 26; const m = new THREE.Mesh(TUFT(), M(jit(sp.hair ?? tint(sp.body, 0.6), 0.2), 0.1)); m.position.set((rnd() - 0.5) * 0.03, legL + bodyH * 0.95 + nl * 0.2 + t2 * nl * 0.75, bodyL * 0.38 - 0.05 * s + t2 * nl * 0.2); m.rotation.x = -0.4; m.scale.set(0.02 * s, 0.14 * s, 0.02 * s); g.add(m); }
    for (const lg of r.legs) { sph(lg, sp.body, [0, -legL * 0.5, 0], [0.075 * s * (el ? 2.2 : 1), 0.09 * s, 0.075 * s * (el ? 2.2 : 1)], 0.1); furTufts(lg, sp.body, [0, -legL / 2, 0], [0.07 * s * (el ? 2.2 : 1), legL * 0.5, 0.07 * s * (el ? 2.2 : 1)], 22, 0.06 * s); if (hs) { for (const sx of [-1, 1]) box(lg, 0x15100c, [sx * 0.018 * s, -legL + 0.02 * s, 0.045 * s], [0.03 * s, 0.05 * s, 0.1 * s], 0.05); cyl(lg, 0x3a2c22, [0, -legL + 0.09 * s, 0], 0.062 * s, 0.03 * s, 0.1); } else if (!el) { for (let c = 0; c < 4; c++) con(lg, 0x222222, [(c - 1.5) * 0.02 * s, -legL + 0.02 * s, 0.07 * s], 0.006 * s, 0.03 * s, 0.1, [Math.PI / 2 + 0.2, 0, 0]); } }
  }
  if (sp.collar !== undefined) { cyl(nk, sp.collar, [0, nl * 0.1, nl * 0.1], 0.12 * s, 0.05, 0.4); if (sp.bells) sph(nk, 0xffd24a, [0, nl * 0.05, nl * 0.3], 0.04 * s, 0.9); }
  if (sp.spots) for (let i = 0; i < 6; i++) sph(g, 0xe0407a, [Math.cos(i * 1.1) * bodyH * 0.55, legL + bodyH * (0.7 + (i % 3) * 0.2), Math.sin(i * 2.3) * bodyL * 0.3], 0.09 * s, 0.3);
  if (sp.wings) for (const sx of [-1, 1]) { const w = pivot(g, [sx * bodyH * 0.6, legL + bodyH * 1.0, 0]); box(w, 0xf4ecd8, [sx * 0.5 * s, 0.2 * s, 0], [1.0 * s, 0.04, 0.6 * s], 0.35, [0, 0, sx * 0.4]); r.arms.push(w); }
  if (sp.star !== undefined) sph(g, sp.star, [0, legL + bodyH * 1.2, 0.2 * s], 0.06 * s, 1.2);
  const tl = pivot(g, [0, legL + bodyH * 0.9, -bodyL * 0.35]); r.tail = tl; if (sp.kind === 'dog') cyl(tl, sp.body, [0, 0.12 * s, -0.08 * s], 0.04 * s, 0.35 * s, 0.1, [-0.6, 0, 0]); else if (sp.kind === 'lion') { cyl(tl, sp.body, [0, -0.2 * s, -0.1 * s], 0.025 * s, 0.7 * s, 0.1, [0.2, 0, 0]); sph(tl, sp.hair ?? 0xd09030, [0, -0.55 * s, -0.12 * s], 0.08 * s, 0.2); } else sph(tl, sp.belly ?? sp.body, [0, -0.05 * s, -0.08 * s], [0.07 * s, 0.1 * s, 0.1 * s], 0.2);
  if (sp.rocker) for (const sx of [-1, 1]) { const rk = box(g, 0x6a3a1a, [sx * bodyH * 0.55, 0.06 * s, 0], [0.08 * s, 0.07 * s, bodyL * 1.2], 0.1); rk.rotation.x = 0; }
  r.height = legL + bodyH + nl + hr * 2.4 + (sp.antlers ? hr * 2 : 0); r.group.add(g); bake(r); return r;
}

// ---------- object style characters ----------
interface ObjSpec { kind: 'taxi' | 'robot' | 'phone' | 'jackbox' | 'egg' | 'ghost' | 'train' | 'boat' | 'plane' | 'scooter' | 'ouija' | 'ostrich' | 'birdfish' | 'cowboyostrich' | 'dragon' | 'leglamp' | 'present'; color: number; color2?: number; scale?: number; light?: number }
function obj(sp: ObjSpec): Rig {
  const r = newRig(); const s = sp.scale ?? 1; const g = pivot(r.group, [0, 0, 0]); const c2 = sp.color2 ?? 0xffffff;
  const wheel = (parent: THREE.Object3D, x: number, y: number, z: number, rad: number, col = 0x151515, square = false) => { const w = pivot(parent, [x, y, z]); if (square) box(w, col, [0, 0, 0], [0.12 * s, rad * 1.7, rad * 1.7], 0.05); else cyl(w, col, [0, 0, 0], rad, 0.1 * s, 0.05, [0, 0, Math.PI / 2]); r.wheels.push(w); return w; };
  const eyes = (parent: THREE.Object3D, y: number, z: number, d: number, rr: number) => { for (const sx of [-1, 1]) { sph(parent, 0xffffff, [sx * d, y, z], rr, 0.35); sph(parent, 0x111111, [sx * d, y, z + rr * 0.7], rr * 0.5, 0.05); } };
  const legs2 = (parent: THREE.Object3D, y: number, col: number, spread: number) => { for (const sx of [-1, 1]) { const lg = pivot(parent, [sx * spread, y, 0]); cyl(lg, col, [0, -y / 2, 0], 0.05 * s, y, 0.1); box(lg, 0x222222, [0, -y + 0.03, 0.05], [0.12 * s, 0.06 * s, 0.2 * s], 0.05); r.legs.push(lg); } };
  switch (sp.kind) {
    case 'taxi': box(g, sp.color, [0, 0.45 * s, 0], [0.9 * s, 0.35 * s, 1.9 * s], 0.25); box(g, sp.color, [0, 0.8 * s, -0.1 * s], [0.8 * s, 0.35 * s, 1.0 * s], 0.25); box(g, 0x9fd8ff, [0, 0.82 * s, -0.1 * s], [0.82 * s, 0.22 * s, 0.9 * s], 0.5); box(g, 0x111111, [0, 1.05 * s, -0.1 * s], [0.4 * s, 0.12 * s, 0.3 * s], 0.3); for (const sx of [-1, 1]) { wheel(g, sx * 0.5 * s, 0.22 * s, 0.6 * s, 0.22 * s); wheel(g, sx * 0.5 * s, 0.22 * s, -0.6 * s, 0.22 * s); sph(g, 0xfff2a0, [sx * 0.3 * s, 0.5 * s, 0.95 * s], 0.08 * s, 1.5); } box(g, 0x111111, [0, 0.4 * s, 0.95 * s], [0.6 * s, 0.1 * s, 0.05], 0.1); sph(g, 0xf0c8a0, [0, 0.95 * s, 0.1 * s], 0.13 * s, 0.2); r.height = 1.3 * s; break;
    case 'robot': box(g, sp.color, [0, 0.7 * s, 0], [0.55 * s, 0.6 * s, 0.4 * s], 0.25); legs2(g, 0.4 * s, sp.color, 0.14 * s); const hd = pivot(g, [0, 1.2 * s, 0]); r.head = hd; box(hd, sp.color, [0, 0, 0], [0.5 * s, 0.38 * s, 0.4 * s], 0.25); eyes(hd, 0.03 * s, 0.2 * s, 0.12 * s, 0.07 * s); cyl(hd, 0xcccccc, [0, 0.3 * s, 0], 0.02 * s, 0.25 * s, 0.4); sph(hd, 0xff3a3a, [0, 0.45 * s, 0], 0.05 * s, 1.5); for (const sx of [-1, 1]) { const a = pivot(g, [sx * 0.37 * s, 0.9 * s, 0]); cyl(a, 0xbbbbbb, [0, -0.2 * s, 0], 0.04 * s, 0.4 * s, 0.3); r.arms.push(a); } for (let i = 0; i < 3; i++) sph(g, [0xff4a4a, 0x4aff6a, 0x4a8aff][i], [(i - 1) * 0.12 * s, 0.75 * s, 0.21 * s], 0.04 * s, 1.2); r.height = 1.6 * s; break;
    case 'phone': box(g, sp.color, [0, 0.55 * s, 0], [0.6 * s, 0.4 * s, 0.5 * s], 0.25); legs2(g, 0.38 * s, 0x222222, 0.16 * s); box(g, sp.color, [0, 0.8 * s, 0], [0.7 * s, 0.1 * s, 0.25 * s], 0.25); cyl(g, 0x111111, [0, 0.9 * s, 0], 0.07 * s, 0.7 * s, 0.1, [0, 0, Math.PI / 2]); cyl(g, 0xf4ecd8, [0, 0.68 * s, 0.22 * s], 0.19 * s, 0.03, 0.4, [Math.PI / 2, 0, 0]); for (let i = 0; i < 8; i++) sph(g, 0x222222, [Math.cos(i * 0.7) * 0.13 * s, 0.68 * s + Math.sin(i * 0.7) * 0.13 * s, 0.25 * s], 0.025 * s, 0.1); eyes(g, 0.62 * s, 0.24 * s, 0.2 * s, 0.05 * s); for (const sx of [-1, 1]) { const a = pivot(g, [sx * 0.34 * s, 0.7 * s, 0]); cyl(a, 0x222222, [0, -0.15 * s, 0], 0.03 * s, 0.3 * s, 0.1); r.arms.push(a); } r.height = 1.2 * s; break;
    case 'jackbox': box(g, sp.color, [0, 0.3 * s, 0], [0.6 * s, 0.6 * s, 0.6 * s], 0.2); for (let i = 0; i < 4; i++) box(g, c2, [0, 0.12 * s + i * 0.15 * s, 0.31 * s], [0.5 * s, 0.05 * s, 0.01], 0.3); const sp2 = pivot(g, [0, 0.6 * s, 0]); cyl(sp2, 0xcccccc, [0, 0.2 * s, 0], 0.04 * s, 0.4 * s, 0.3); const h2 = pivot(sp2, [0, 0.5 * s, 0]); r.head = h2; sph(h2, 0xf0e0d0, [0, 0, 0], 0.26 * s, 0.2); sph(h2, 0xe01b2f, [0, -0.02 * s, 0.26 * s], 0.07 * s, 0.3); eyes(h2, 0.06 * s, 0.22 * s, 0.1 * s, 0.05 * s); con(h2, 0x2a60c8, [0, 0.35 * s, 0], 0.22 * s, 0.4 * s, 0.2); sph(h2, 0xffd24a, [0, 0.58 * s, 0], 0.06 * s, 0.6); r.bounce = true; for (const sx of [-1, 1]) { const a = pivot(g, [sx * 0.33 * s, 0.4 * s, 0]); r.arms.push(a); } for (const sx of [-1, 1]) { const lg = pivot(g, [sx * 0.15 * s, 0.1 * s, 0.1 * s]); r.legs.push(lg); } r.height = 1.4 * s; break;
    case 'egg': sph(g, sp.color, [0, 0.55 * s, 0], [0.38 * s, 0.5 * s, 0.38 * s], 0.2); for (const [x, y, z] of [[-0.2, 0.55, 0.3], [0.2, 0.7, 0.28], [0, 0.35, 0.34]]) sph(g, c2, [x * s, y * s, z * s], 0.07 * s, 0.2); eyes(g, 0.75 * s, 0.33 * s, 0.12 * s, 0.07 * s); legs2(g, 0.2 * s, 0xf0c8a0, 0.12 * s); for (const sx of [-1, 1]) { const a = pivot(g, [sx * 0.38 * s, 0.6 * s, 0]); cyl(a, 0xf0c8a0, [0, -0.12 * s, 0], 0.03 * s, 0.25 * s, 0.1); r.arms.push(a); } r.height = 1.1 * s; break;
    case 'ghost': { r.float = true; const bodyG = pivot(g, [0, 0.4 * s, 0]); con(bodyG, sp.color, [0, 0.9 * s, 0], 0.6 * s, 1.8 * s, sp.light ?? 0.5); sph(bodyG, sp.color, [0, 1.9 * s, 0], 0.35 * s, sp.light ?? 0.5); for (const sx of [-1, 1]) sph(bodyG, 0x111133, [sx * 0.13 * s, 1.95 * s, 0.3 * s], 0.07 * s, 0.1); for (const sx of [-1, 1]) { const a = pivot(bodyG, [sx * 0.4 * s, 1.5 * s, 0]); cyl(a, sp.color, [0, -0.3 * s, 0], 0.07 * s, 0.7 * s, sp.light ?? 0.5); r.arms.push(a); } r.head = bodyG; r.height = 2.8 * s; break; }
    case 'train': box(g, sp.color, [0, 0.55 * s, 0.5 * s], [0.7 * s, 0.6 * s, 0.9 * s], 0.25); cyl(g, sp.color, [0, 0.95 * s, 0.7 * s], 0.2 * s, 0.4 * s, 0.25); cyl(g, 0x222222, [0, 1.2 * s, 0.7 * s], 0.12 * s, 0.15 * s, 0.1); box(g, c2, [0, 0.75 * s, -0.7 * s], [0.7 * s, 0.7 * s, 0.9 * s], 0.25); for (const sx of [-1, 1]) { wheel(g, sx * 0.4 * s, 0.22 * s, 0.7 * s, 0.22 * s, 0x222222); wheel(g, sx * 0.4 * s, 0.22 * s, 0.3 * s, 0.22 * s, 0x222222); wheel(g, sx * 0.4 * s, 0.22 * s, -0.5 * s, 0.22 * s, 0x222222, true); wheel(g, sx * 0.4 * s, 0.22 * s, -0.9 * s, 0.22 * s, 0x222222, true); } sph(g, 0xfff2a0, [0, 0.65 * s, 0.97 * s], 0.08 * s, 1.5); r.height = 1.4 * s; break;
    case 'boat': box(g, sp.color, [0, 0.35 * s, 0], [0.9 * s, 0.4 * s, 1.8 * s], 0.25); con(g, sp.color, [0, 0.35 * s, 1.15 * s], 0.5 * s, 0.7 * s, 0.25, [Math.PI / 2, 0, 0]); cyl(g, 0x8a5a2b, [0, 1.0 * s, 0], 0.03 * s, 1.3 * s, 0.1); box(g, c2, [0, 1.15 * s, -0.25 * s], [0.02, 0.8 * s, 0.7 * s], 0.3); r.legs.push(pivot(g, [-0.2 * s, 0.1 * s, 0]), pivot(g, [0.2 * s, 0.1 * s, 0])); r.legs.forEach(l => cyl(l, 0x2a1c14, [0, -0.05 * s, 0], 0.05 * s, 0.1 * s, 0.05)); r.height = 1.8 * s; break;
    case 'plane': cyl(g, sp.color, [0, 0.7 * s, 0], 0.22 * s, 1.5 * s, 0.25, [Math.PI / 2, 0, 0]); box(g, sp.color, [0, 0.72 * s, 0], [1.9 * s, 0.05 * s, 0.4 * s], 0.25); box(g, sp.color, [0, 0.95 * s, -0.7 * s], [0.05 * s, 0.3 * s, 0.3 * s], 0.25); cyl(g, 0xcccccc, [0, 0.7 * s, 0.78 * s], 0.18 * s, 0.03, 0.3, [Math.PI / 2, 0, 0]); for (let i = 0; i < 5; i++) sph(g, c2, [Math.cos(i * 1.4) * 0.5 * s, 0.75 * s, Math.sin(i * 2) * 0.4 * s], 0.08 * s, 0.3); for (const sx of [-1, 1]) { wheel(g, sx * 0.3 * s, 0.2 * s, 0.3 * s, 0.2 * s); r.legs.push(pivot(g, [sx * 0.15 * s, 0.4 * s, 0])); } sph(g, 0x9fd8ff, [0, 0.9 * s, 0.1 * s], [0.18 * s, 0.14 * s, 0.3 * s], 0.5); r.height = 1.3 * s; break;
    case 'scooter': box(g, sp.color, [0, 0.35 * s, 0], [0.3 * s, 0.08 * s, 1.1 * s], 0.25); cyl(g, 0xcccccc, [0, 0.8 * s, 0.5 * s], 0.03 * s, 0.9 * s, 0.3); cyl(g, 0xcccccc, [0, 1.2 * s, 0.5 * s], 0.03 * s, 0.6 * s, 0.3, [0, 0, Math.PI / 2]); wheel(g, 0, 0.18 * s, 0.5 * s, 0.18 * s); wheel(g, 0, 0.18 * s, -0.5 * s, 0.18 * s); eyes(g, 0.9 * s, 0.55 * s, 0.1 * s, 0.05 * s); r.height = 1.3 * s; break;
    case 'ouija': box(g, 0xc8a060, [0, 0.55 * s, 0], [0.9 * s, 0.7 * s, 0.1 * s], 0.2); for (let i = 0; i < 12; i++) box(g, 0x2a1c14, [(i - 5.5) * 0.065 * s, 0.7 * s, 0.06 * s], [0.04 * s, 0.05 * s, 0.01], 0.1); sph(g, 0x2a1c14, [0, 0.5 * s, 0.1 * s], 0.1 * s, 0.1); legs2(g, 0.22 * s, 0x2a1c14, 0.2 * s); r.height = 1.0 * s; break;
    case 'ostrich': case 'cowboyostrich': { for (const sx of [-1, 1]) { const lg = pivot(g, [sx * 0.15 * s, 1.1 * s, 0]); cyl(lg, 0xe8c8b0, [0, -0.55 * s, 0], 0.04 * s, 1.1 * s, 0.1); box(lg, 0xe8c8b0, [0, -1.1 * s, 0.1], [0.12 * s, 0.05, 0.3 * s], 0.1); r.legs.push(lg); } sph(g, sp.color, [0, 1.3 * s, -0.1 * s], [0.45 * s, 0.4 * s, 0.6 * s], 0.15); const nk = pivot(g, [0, 1.5 * s, 0.4 * s]); cyl(nk, 0xe8c8b0, [0, 0.45 * s, 0.1 * s], 0.05 * s, 0.9 * s, 0.1); r.head = nk; sph(nk, 0xe8c8b0, [0, 0.95 * s, 0.15 * s], 0.11 * s, 0.1); con(nk, 0xf0b020, [0, 0.93 * s, 0.3 * s], 0.04 * s, 0.2 * s, 0.2, [Math.PI / 2, 0, 0]); if (sp.kind === 'cowboyostrich') { sph(g, 0x2a60c8, [0, 1.75 * s, -0.1 * s], [0.18 * s, 0.3 * s, 0.14 * s], 0.15); sph(g, 0xf0c8a0, [0, 2.15 * s, -0.1 * s], 0.13 * s, 0.15); cyl(g, 0x7a4a22, [0, 2.27 * s, -0.1 * s], 0.3 * s, 0.03, 0.1); cyl(g, 0x7a4a22, [0, 2.35 * s, -0.1 * s], 0.14 * s, 0.15 * s, 0.1); } for (let i = 0; i < 6; i++) sph(g, c2, [Math.sin(i * 1.6) * 0.3 * s, 1.2 * s + (i % 3) * 0.1 * s, -0.5 * s], 0.14 * s, 0.15); r.height = sp.kind === 'cowboyostrich' ? 2.5 * s : 2.2 * s; break; }
    case 'birdfish': sph(g, sp.color, [0, 0.6 * s, 0], [0.4 * s, 0.35 * s, 0.6 * s], 0.2); box(g, c2, [0, 0.6 * s, -0.7 * s], [0.04, 0.4 * s, 0.4 * s], 0.2); for (const sx of [-1, 1]) box(g, c2, [sx * 0.5 * s, 0.7 * s, 0], [0.5 * s, 0.04, 0.3 * s], 0.2, [0, 0, sx * 0.3]); con(g, 0xf0b020, [0, 0.65 * s, 0.7 * s], 0.08 * s, 0.3 * s, 0.2, [Math.PI / 2, 0, 0]); eyes(g, 0.78 * s, 0.4 * s, 0.17 * s, 0.07 * s); legs2(g, 0.3 * s, 0xf0b020, 0.12 * s); r.height = 1.0 * s; break;
    case 'dragon': case 'leglamp': case 'present': box(g, sp.color, [0, 0.4 * s, 0], [0.7 * s, 0.7 * s, 0.7 * s], 0.2); box(g, c2, [0, 0.4 * s, 0], [0.1 * s, 0.72 * s, 0.72 * s], 0.3); legs2(g, 0.1 * s, 0x222222, 0.2 * s); r.height = 1 * s; break;
  }
  if (hi()) { seedFrom(sp.color ^ 31337); const bb = new THREE.Box3().setFromObject(g); const sz = bb.getSize(new THREE.Vector3()), cn = bb.getCenter(new THREE.Vector3()); for (let i = 0; i < 70; i++) { const ax = i % 3; const pos = new THREE.Vector3((rnd() - 0.5) * sz.x, bb.min.y + 0.15 * sz.y + rnd() * sz.y * 0.7, (rnd() - 0.5) * sz.z); const side = rnd() < 0.5 ? -1 : 1; if (ax === 0) pos.x = cn.x + side * sz.x * 0.5; else if (ax === 1) pos.z = cn.z + side * sz.z * 0.5; else pos.y = bb.max.y - 0.02; pos.x += cn.x * (ax === 0 ? 0 : 1) * 0; sph(g, tint(sp.color, 0.55), [pos.x, pos.y, pos.z], 0.018 * s, 0.35); if (i % 5 === 0) box(g, tint(sp.color, 1.35), [pos.x, pos.y, pos.z], [0.09 * s, 0.012 * s, 0.012 * s], 0.2); } }
  r.group.add(g); bake(r); return r;
}

// ---------- roster ----------
const humanoid = (o: Omit<BipedSpec, 'species'>) => () => biped({ species: 'human', ...o });
const critter = (species: string, o: Omit<BipedSpec, 'species'>) => () => biped({ species, ...o });
const SKIN = 0xf0c8a0, TAN = 0xd9a47a, PALE = 0xf6dcc4;
const C = (id: string, name: string, show: Show, about: string, make: () => Rig): Character => ({ id, name, show, about, make });
export const CHARACTERS: Character[] = [
  // --- the farm ---
  C('kermit-tyree-santa', 'Santa Kermit', 'farm', 'The Santa who hands out candy canes at the farm', humanoid({ fur: SKIN, top: 0xc8102e, bottom: 0xc8102e, fat: 1.25, beard: 0xffffff, hat: 'santa', hatCol: 0xc8102e, hatCol2: 0xffffff, hair: 0xffffff, boots: 0x111111, tool: 'candycane', belly: 0xc8102e, chain: false })),
  C('joann-tyree', 'Joann (Mrs. Claus)', 'farm', 'Santa\'s partner in the red coat', humanoid({ fur: SKIN, top: 0xc8102e, bottom: 0x7a1020, skirt: 0xc8102e, hat: 'bonnet', hatCol: 0xc8102e, hatCol2: 0xffffff, hair: 0xe8e8e8, hairStyle: 'bun', apron: 0xffffff, boots: 0x3a2a1a })),
  C('farm-elf', 'Farm Elf', 'farm', 'A helper from the North Pole cottage', critter('elf', { fur: SKIN, top: 0x1f9d55, bottom: 0xc8102e, kid: true, hat: 'elf', hatCol: 0x1f9d55, hatCol2: 0xc8102e, hair: 0x8a5a2b, boots: 0xc8102e })),
  // --- Rudolph (1964) ---
  C('rudolph', 'Rudolph', 'rudolph', 'Young reindeer with a glowing red nose', () => quad({ kind: 'reindeer', body: 0x9a6a3a, belly: 0xe8d4b0, glow: true, antlers: true, scale: 0.85 })),
  C('sam-snowman', 'Sam the Snowman', 'rudolph', 'Banjo-playing narrator in a top hat and scarf', critter('snowman', { fur: 0xf4f8ff, hat: 'top', hatCol: 0x222222, hatCol2: 0xc8102e, scarf: 0xc8102e, tool: 'banjo', scale: 1.1 })),
  C('hermey', 'Hermey', 'rudolph', 'Elf who dreams of being a dentist', critter('elf', { fur: SKIN, top: 0x2f9a45, bottom: 0x7a3a1a, hat: 'elf', hatCol: 0x2f9a45, hatCol2: 0xc8102e, hair: 0xd9a43a, kid: true, boots: 0x7a3a1a, glasses: false, tool: 'bag' })),
  C('yukon-cornelius', 'Yukon Cornelius', 'rudolph', 'Loud, optimistic prospector', humanoid({ fur: SKIN, top: 0xc83a2a, bottom: 0x3a3a4a, coat: 0xc83a2a, beard: 0xd4a050, hat: 'cap', hatCol: 0x3a2a1a, hair: 0xd4a050, fat: 1.2, tall: 1.05, boots: 0x2a1c14, tool: 'hammer' })),
  C('clarice', 'Clarice', 'rudolph', 'Kind doe who believes in Rudolph', () => quad({ kind: 'deer', body: 0xc89868, belly: 0xf0e0c0, nose: 0x3a2a2a, scale: 0.8, fawn: true, collar: 0xe0407a })),
  C('santa-rudolph', 'Santa Claus', 'rudolph', 'Leader of the North Pole', humanoid({ fur: SKIN, top: 0xc8102e, bottom: 0xc8102e, fat: 1.4, beard: 0xffffff, hat: 'santa', hair: 0xffffff, boots: 0x111111, belly: 0xc8102e, chain: true })),
  C('mrs-claus', 'Mrs. Claus', 'rudolph', "Santa's wife", humanoid({ fur: SKIN, top: 0x2a7a8a, bottom: 0x2a7a8a, skirt: 0x2a7a8a, hair: 0xd8d8d8, hairStyle: 'bun', apron: 0xffffff, boots: 0x3a2a1a, glasses: true, fat: 1.15 })),
  C('donner', 'Donner', 'rudolph', "Rudolph's father, a lead reindeer", () => quad({ kind: 'reindeer', body: 0x8a5a2a, belly: 0xe0cba8, antlers: true, scale: 1.0, collar: 0xc8102e, bells: true })),
  C('mrs-donner', 'Mrs. Donner', 'rudolph', "Rudolph's mother", () => quad({ kind: 'deer', body: 0x9a6a3a, belly: 0xf0e0c0, nose: 0x3a2a2a, scale: 0.9, collar: 0x4a8a3a })),
  C('coach-comet', 'Coach Comet', 'rudolph', 'Coach of the reindeer games', () => quad({ kind: 'reindeer', body: 0x7a4a22, belly: 0xd8c4a0, antlers: true, scale: 1.05, collar: 0xe8e8e8, star: 0xffd24a })),
  C('fireball', 'Fireball', 'rudolph', 'A young reindeer from the games', () => quad({ kind: 'reindeer', body: 0xa87a42, belly: 0xece0c8, antlers: true, scale: 0.75 })),
  C('clarices-father', "Clarice's Father", 'rudolph', 'Protective buck', () => quad({ kind: 'reindeer', body: 0x6a4a2a, belly: 0xcfc0a0, antlers: true, scale: 1.0, nose: 0x2a2a2a })),
  C('head-elf', 'Head Elf', 'rudolph', 'Oversees the workshop', critter('elf', { fur: SKIN, top: 0x2f9a45, bottom: 0xc8102e, hat: 'elf', hatCol: 0xc8102e, hatCol2: 0xffffff, hair: 0x3a2a1a, boots: 0x3a2a1a, tool: 'keys', scale: 1.0, fat: 1.1 })),
  C('bumble', 'The Bumble', 'rudolph', 'The abominable snow monster', critter('bumble', { fur: 0xf2f4fa, scale: 1.7, fat: 1.5, hair: 0xffffff, eye: 0x111111 })),
  C('king-moonracer', 'King Moonracer', 'rudolph', 'Winged lion ruler of the Island of Misfit Toys', () => quad({ kind: 'lion', body: 0xe8b04a, hair: 0xd06a20, wings: true, scale: 1.1, belly: 0xf0d090 })),
  C('charlie-in-the-box', 'Charlie-in-the-Box', 'rudolph', 'A jack-in-the-box who feels unwanted', () => obj({ kind: 'jackbox', color: 0xe0407a, color2: 0xffd24a })),
  C('dolly', 'Dolly for Sue', 'rudolph', 'A rag doll with a sad heart', critter('doll', { fur: PALE, top: 0x3a7ad8, bottom: 0xffffff, skirt: 0x3a7ad8, hair: 0xd8a43a, hairStyle: 'long', kid: true, boots: 0xc8102e })),
  C('spotted-elephant', 'Spotted Elephant', 'rudolph', 'Pink spots are not so bad', () => quad({ kind: 'elephant', body: 0x9a9ab0, spots: true, scale: 0.8 })),
  C('cowboy-ostrich', 'Cowboy on an Ostrich', 'rudolph', 'A cowboy who rides an ostrich', () => obj({ kind: 'cowboyostrich', color: 0x8a5a3a, color2: 0xe8d8c0 })),
  C('square-wheel-train', 'Train with Square Wheels', 'rudolph', 'A little train with a bumpy ride', () => obj({ kind: 'train', color: 0x2a60c8, color2: 0xc8102e })),
  C('boat-misfit', "Boat That Can't Stay Afloat", 'rudolph', 'A toy boat that sinks', () => obj({ kind: 'boat', color: 0xd04a2a, color2: 0xffffff })),
  C('bird-fish', 'Bird-Fish', 'rudolph', 'Part bird, part fish', () => obj({ kind: 'birdfish', color: 0x3ab0c8, color2: 0xffd24a })),
  C('misfit-plane', "Plane That Can't Fly", 'rudolph', 'A spotted plane that stays on the ground', () => obj({ kind: 'plane', color: 0xd83a3a, color2: 0xffffff })),
  C('misfit-scooter', 'Toy Scooter', 'rudolph', 'A red scooter from the island', () => obj({ kind: 'scooter', color: 0xd83a3a })),
  C('sled-dog', 'Yukon\'s Sled Dog', 'rudolph', 'One of Yukon\'s sled dogs', () => quad({ kind: 'dog', body: 0x8a8a96, belly: 0xf0f0f0, hair: 0x4a4a56, collar: 0xc8102e, scale: 1.0 })),
  ...['Dasher', 'Dancer', 'Prancer', 'Vixen', 'Cupid', 'Blitzen'].map((n, i) => C('reindeer-' + n.toLowerCase(), n, 'rudolph', "One of Santa's reindeer", () => quad({ kind: 'reindeer', body: [0x8a5a2a, 0x9a6a3a, 0x7a4a22, 0xa87a42, 0x8a6a4a, 0x6a4a2a][i], belly: 0xe8d8b8, antlers: true, collar: [0xc8102e, 0x1f9d55, 0x2a60c8, 0xe0407a, 0xffd24a, 0x8a4ad8][i], bells: true, scale: 0.95 }))),
  C('workshop-elf', 'Workshop Elf', 'rudolph', 'Sings and makes toys', critter('elf', { fur: SKIN, top: 0xc8102e, bottom: 0x2f9a45, hat: 'elf', hatCol: 0x2f9a45, hatCol2: 0xffffff, hair: 0xa8602a, kid: true, boots: 0x2a1c14, tool: 'hammer' })),
  C('forest-critter', 'Forest Critter', 'rudolph', 'A squirrel that listens to Sam', critter('squirrel', { fur: 0xa86a3a, belly: 0xf0e0c0, kid: true, scale: 0.9 })),
  // --- The Christmas Toy ---
  C('rugby-tiger', 'Rugby the Tiger', 'toy', "Last year's favorite plush toy", critter('tiger', { fur: 0xf09a2a, belly: 0xfff0d0, scale: 1.0, fat: 1.15 })),
  C('mew', 'Mew', 'toy', "A squeaky catnip mouse and Rugby's friend", critter('mouse', { fur: 0x8a8a9a, belly: 0xe8e8f0, kid: true, scale: 0.85, boots: 0xc8102e })),
  C('apple', 'Apple', 'toy', 'A smart, practical rag doll', critter('doll', { fur: PALE, top: 0xc8102e, bottom: 0x2a60c8, skirt: 0xc8102e, hair: 0xd8a43a, hairStyle: 'long', apron: 0xffffff, boots: 0x7a2a2a, scale: 0.9 })),
  C('balthazar', 'Balthazar', 'toy', 'Wise old teddy bear leader of the playroom', critter('bear', { fur: 0xc89a5a, belly: 0xe8d0a0, top: 0x6a3a1a, scarf: 0x2a60c8, glasses: true, scale: 1.05, fat: 1.2, tool: 'cane' })),
  C('meteora', 'Meteora, Queen of the Asteroids', 'toy', 'Space-faring action figure', humanoid({ fur: SKIN, top: 0x6a2ad8, bottom: 0x2a2a6a, coat: 0x6a2ad8, hat: 'helm', hatCol: 0x6a2ad8, hair: 0xf0e0a0, hairStyle: 'long', boots: 0xffd24a, tool: 'sword', tall: 1.1, wings: false })),
  C('belmont', 'Belmont', 'toy', 'A nervous rocking horse', () => quad({ kind: 'horse', body: 0xd8b078, belly: 0xf0e0c0, saddle: 0xc8102e, blanket: 0x2a60c8, rocker: true, hair: 0x3a2a1a, scale: 0.95 })),
  C('ditz', 'Ditz', 'toy', 'A goofy toy clown', critter('clown', { fur: PALE, top: 0xe0407a, bottom: 0x2a60c8, hair: 0xe8602a, hairStyle: 'curly', hat: 'cap', hatCol: 0xffd24a, boots: 0xc8102e, scarf: 0xffd24a, scale: 1.0 })),
  C('cruiser', 'Cruiser', 'toy', 'A toy taxi driver', () => obj({ kind: 'taxi', color: 0xf0c020 })),
  C('bleep', 'Bleep', 'toy', 'A small toy robot', () => obj({ kind: 'robot', color: 0x8a9aa8, scale: 0.8 })),
  C('ding-a-ling', 'Ding-a-ling', 'toy', 'A cheerful rotary dial telephone', () => obj({ kind: 'phone', color: 0xc8102e })),
  C('dauntless-dragon', 'Dauntless Dragon', 'toy', 'A toy dragon from the playroom', critter('dragon', { fur: 0x2fae4e, belly: 0xe8e08a, hair: 0xe8e08a, scale: 1.1, wings: true })),
  C('toy-jack-in-the-box', 'Jack-in-the-Box', 'toy', 'A little jack-in-the-box', () => obj({ kind: 'jackbox', color: 0x2a60c8, color2: 0xffd24a, scale: 0.9 })),
  C('leader-of-the-pack', 'Leader of the Pack', 'toy', 'A rhyming toy biker', humanoid({ fur: SKIN, top: 0x1a1a1a, bottom: 0x1a1a1a, coat: 0x1a1a1a, hat: 'helm', hatCol: 0x1a1a1a, boots: 0x111111, chain: true, glasses: true, tall: 1.0, scale: 0.8 })),
  C('mandi', 'Best Dressed Mandi', 'toy', 'A fashion doll who keeps changing outfits', critter('doll', { fur: PALE, top: 0xe0407a, bottom: 0xffffff, skirt: 0xe0407a, hair: 0xf0d070, hairStyle: 'long', hat: 'beret', hatCol: 0x6a2ad8, boots: 0xe0407a, scale: 0.9, tall: 1.1 })),
  C('eggie', 'Eggie', 'toy', 'An egg-shaped playroom toy', () => obj({ kind: 'egg', color: 0xf4ead0, color2: 0xe0407a })),
  C('ouija', 'Ouija', 'toy', 'A talking board in the playroom', () => obj({ kind: 'ouija', color: 0xc8a060 })),
  C('sock-monkey', 'Sock Monkey', 'toy', 'A grinning sock monkey', critter('monkey', { fur: 0xb09a8a, belly: 0xf0e0d0, kid: true, scale: 0.95 })),
  C('toy-rabbit-magician', 'Rabbit Magician', 'toy', 'A toy rabbit magician', critter('rabbit', { fur: 0xf0f0f0, belly: 0xffffff, top: 0x222244, coat: 0x222244, hat: 'top', hatCol: 0x222244, hatCol2: 0xc8102e, scale: 0.95, tool: 'cane' })),
  C('plush-bunny', 'Plush Bunny', 'toy', 'A background plush bunny', critter('rabbit', { fur: 0xf2b8c8, belly: 0xffffff, kid: true })),
  C('jamie-jones', 'Jamie Jones', 'toy', 'The girl who owns Rugby and Apple', humanoid({ fur: SKIN, top: 0xe0407a, bottom: 0x2a60c8, hair: 0xa8602a, hairStyle: 'long', kid: true, skirt: 0x2a60c8, boots: 0xc8102e })),
  C('jesse-jones', 'Jesse Jones', 'toy', "Jamie's brother", humanoid({ fur: SKIN, top: 0x2a60c8, bottom: 0x3a3a4a, hair: 0x7a4a22, kid: true, hat: 'cap', hatCol: 0xc8102e, boots: 0x222222 })),
  C('mr-jones', 'Mr. Jones', 'toy', 'Jamie and Jesse\'s father', humanoid({ fur: SKIN, top: 0x6a8aa8, bottom: 0x3a3a4a, hair: 0x4a3a2a, hairStyle: 'part', boots: 0x2a1c14, tall: 1.05 })),
  C('mrs-jones', 'Mrs. Jones', 'toy', 'Jamie and Jesse\'s mother', humanoid({ fur: SKIN, top: 0x8a4aa8, bottom: 0x3a3a4a, skirt: 0x8a4aa8, hair: 0x7a4a22, hairStyle: 'bun', boots: 0x2a1c14 })),
  C('kermit-host', 'Kermit the Frog', 'toy', 'Host who sings Together at Christmas', critter('frog', { fur: 0x4aae3a, top: 0x4aae3a, bottom: 0x4aae3a, scarf: 0xc8102e, scale: 0.85 })),
  // --- Emmet Otter ---
  C('emmet-otter', 'Emmet Otter', 'otter', 'Hardworking otter with a washtub bass', critter('otter', { fur: 0x8a6a4a, belly: 0xd8c0a0, top: 0x4a7ac8, bottom: 0x6a4a2a, hat: 'cap', hatCol: 0x6a4a2a, scale: 0.85, tool: 'washtub' })),
  C('ma-otter', 'Alice "Ma" Otter', 'otter', 'Emmet\'s mother who takes in laundry', critter('otter', { fur: 0x8a6a4a, belly: 0xd8c0a0, top: 0xc84a5a, bottom: 0xc84a5a, skirt: 0xc84a5a, apron: 0xffffff, hat: 'bonnet', hatCol: 0xe8d8c0, hatCol2: 0xc84a5a, scale: 0.95 })),
  C('wendell-porcupine', 'Wendell Porcupine', 'otter', 'Jug player of the jug band', critter('porcupine', { fur: 0x6a5a4a, belly: 0xd8c8a8, top: 0x3a8a4a, hat: 'cap', hatCol: 0xc8102e, scale: 0.95, tool: 'jug' })),
  C('harvey-beaver', 'Harvey Beaver', 'otter', 'Washboard player', critter('beaver', { fur: 0x7a4a22, belly: 0xc89868, top: 0xd8b04a, bottom: 0x4a3a2a, hat: 'cap', hatCol: 0x2a60c8, scale: 0.95 })),
  C('charlie-muskrat', 'Charlie Muskrat', 'otter', 'Kazoo player', critter('muskrat', { fur: 0x5a4a3a, belly: 0xc8b898, top: 0xc84a5a, hat: 'cap', hatCol: 0x3a8a4a, scale: 0.8, tool: 'kazoo' })),
  C('chuck-stoat', 'Chuck Stoat', 'otter', 'Loud leader of the Riverbottom Nightmare Band', critter('stoat', { fur: 0x6a5a4a, belly: 0xe8d8b8, top: 0x1a1a1a, bottom: 0x1a1a1a, coat: 0x6a2ad8, glasses: true, scale: 1.05, chain: true, hair: 0x1a1a1a })),
  C('stanley-weasel', 'Stanley Weasel', 'otter', 'Riverbottom guitarist', critter('stoat', { fur: 0xa88a5a, belly: 0xf0e0c0, top: 0x1a1a1a, bottom: 0x2a2a2a, hat: 'band', hatCol: 0xc8102e, scale: 1.0, tool: 'guitar' })),
  C('fred-lizard', 'Fred Lizard', 'otter', 'Riverbottom drummer', critter('lizard', { fur: 0x6a9a3a, belly: 0xd8d880, top: 0x1a1a1a, hat: 'band', hatCol: 0xe0407a, scale: 0.95, tool: 'drum' })),
  C('howard-snake', 'Howard Snake', 'otter', 'Riverbottom bassist', critter('snake', { fur: 0x3a8a5a, belly: 0xe0e090, top: 0x1a1a1a, bottom: 0x2a2a2a, scale: 1.0, tall: 1.1 })),
  C('pop-eyed-catfish', '"Pop-Eyed" Catfish', 'otter', 'Silent dancer of the band', critter('catfish', { fur: 0x5a6a7a, belly: 0xc8d0d8, top: 0xffd24a, scale: 0.95 })),
  C('doc-bullfrog', 'Doc Bullfrog', 'otter', 'Restaurant owner and talent judge', critter('frog', { fur: 0x5a8a3a, belly: 0xd8e0a0, top: 0xf0f0f0, bottom: 0x3a3a4a, apron: 0xffffff, hat: 'top', hatCol: 0xf0f0f0, hatCol2: 0xc8102e, scale: 1.05, fat: 1.2 })),
  C('mayor-fox', 'Mayor Harrison Fox', 'otter', 'The pompous mayor of Waterville', critter('fox', { fur: 0xd0702a, belly: 0xf4e8d0, top: 0x2a2a4a, coat: 0x2a2a4a, hat: 'top', hatCol: 0x1a1a1a, scarf: 0xc8102e, scale: 1.05, tool: 'cane', fat: 1.15 })),
  C('gretchen-fox', 'Gretchen Fox', 'otter', 'The mayor\'s snooty wife', critter('fox', { fur: 0xd0702a, belly: 0xf4e8d0, top: 0x8a2a8a, skirt: 0x8a2a8a, hat: 'bonnet', hatCol: 0xe8a0d0, hatCol2: 0xffffff, scale: 1.0 })),
  C('hetty-muskrat', 'Hetty Muskrat', 'otter', 'Charlie\'s mother', critter('muskrat', { fur: 0x5a4a3a, belly: 0xc8b898, top: 0x4a7ac8, skirt: 0x4a7ac8, apron: 0xffffff, hat: 'bonnet', hatCol: 0xe8d8c0, scale: 1.0, fat: 1.2 })),
  C('will-possum', 'Will Possum', 'otter', 'Owner of the Waterville Music Store', critter('possum', { fur: 0xc8c8c0, belly: 0xffffff, top: 0x3a6a3a, apron: 0xffffff, glasses: true, scale: 1.0 })),
  C('yancy-woodchuck', 'Yancy Woodchuck', 'otter', 'Junkyard owner', critter('woodchuck', { fur: 0x8a6a42, belly: 0xd8c098, top: 0x4a5a6a, bottom: 0x3a3a3a, hat: 'cap', hatCol: 0x6a4a2a, scale: 1.0, tool: 'wrench' })),
  C('george-rabbit', 'George Rabbit', 'otter', 'Half of the dance duo', critter('rabbit', { fur: 0xd8d0c0, belly: 0xffffff, top: 0x1a1a2a, coat: 0x1a1a2a, hat: 'top', hatCol: 0x1a1a2a, scarf: 0xc8102e, scale: 1.0, tool: 'cane' })),
  C('melissa-rabbit', 'Melissa Rabbit', 'otter', 'Half of the dance duo', critter('rabbit', { fur: 0xd8d0c0, belly: 0xffffff, top: 0xe0407a, skirt: 0xe0407a, hat: 'beret', hatCol: 0xffd24a, scale: 0.95 })),
  C('james-badger', 'James Badger', 'otter', 'Talent contest contestant', critter('badger', { fur: 0x6a6a72, belly: 0xe8e8e8, top: 0x2a60c8, bottom: 0x3a3a3a, hat: 'cap', hatCol: 0x2a60c8, scale: 1.0, tool: 'bb' })),
  C('sam-turtle', 'Sam Turtle', 'otter', 'Neighbor with the broken stairs', critter('turtle', { fur: 0x6a9a4a, belly: 0xd8d880, top: 0xd89a4a, hat: 'cap', hatCol: 0x6a4a2a, scale: 0.95, fat: 1.2 })),
  C('madame-squirrel', 'Madame Squirrel', 'otter', 'Woodland performer', critter('squirrel', { fur: 0xa86a3a, belly: 0xf0e0c0, top: 0xe0407a, skirt: 0xe0407a, hat: 'bonnet', hatCol: 0xe0407a, scale: 0.95 })),
  C('lindsay-mole', 'Lindsay Mole', 'otter', 'Woodland resident', critter('mole', { fur: 0x5a4a4a, belly: 0x8a7a7a, top: 0x3a8a8a, scale: 0.85, glasses: true })),
  // --- The Muppet Christmas Carol ---
  C('ebenezer-scrooge', 'Ebenezer Scrooge', 'carol', 'The miserly London money-lender', humanoid({ fur: PALE, top: 0x3a2a2a, bottom: 0x2a2a2a, coat: 0x3a2a3a, hat: 'band', hatCol: 0xffffff, hair: 0xd8d8d8, glasses: true, scarf: 0x6a2a2a, tall: 1.05, boots: 0x111111, tool: 'cane' })),
  C('charles-dickens-gonzo', 'The Great Gonzo (Dickens)', 'carol', 'The narrator', critter('gonzo', { fur: 0x6a9ad8, top: 0x7a4a2a, coat: 0x7a4a2a, hat: 'top', hatCol: 0x3a2a1a, scarf: 0xc8102e, scale: 1.0, tool: 'book' })),
  C('rizzo-rat', 'Rizzo the Rat', 'carol', 'Gonzo\'s skeptical sidekick', critter('rat', { fur: 0xa8825a, belly: 0xe8d0b0, top: 0x6a4a2a, hat: 'cap', hatCol: 0x6a4a2a, kid: true, scale: 0.95 })),
  C('fred-nephew', 'Fred', 'carol', "Scrooge's cheerful nephew", humanoid({ fur: SKIN, top: 0x2a6a4a, bottom: 0x3a3a3a, coat: 0x2a6a4a, hair: 0x6a4a2a, hat: 'top', hatCol: 0x222222, scarf: 0xc8102e, boots: 0x111111 })),
  C('clara', 'Clara', 'carol', "Fred's wife", humanoid({ fur: SKIN, top: 0x8a2a4a, bottom: 0x8a2a4a, skirt: 0x8a2a4a, hair: 0x7a4a22, hairStyle: 'bun', hat: 'bonnet', hatCol: 0xe8d8c0, boots: 0x3a2a1a })),
  C('belle', 'Belle', 'carol', "Scrooge's former fiancée", humanoid({ fur: SKIN, top: 0x4a7ac8, skirt: 0x4a7ac8, bottom: 0x4a7ac8, hair: 0xd8a43a, hairStyle: 'long', boots: 0x3a2a1a })),
  C('bob-cratchit', 'Bob Cratchit', 'carol', 'Scrooge\'s clerk', critter('frog', { fur: 0x4aae3a, top: 0x7a6a5a, bottom: 0x3a3a3a, scarf: 0xc8102e, hat: 'top', hatCol: 0x2a2a2a, scale: 0.9, tool: 'bag' })),
  C('emily-cratchit', 'Emily Cratchit', 'carol', 'Bob\'s loving, fiery wife', critter('pig', { fur: 0xf4b8c0, belly: 0xf8d8dc, top: 0xe8e0d0, skirt: 0x6a8aa8, apron: 0xffffff, hat: 'bonnet', hatCol: 0xe8e0d0, hair: 0xe8c040, scale: 1.0 })),
  C('tiny-tim', 'Tiny Tim', 'carol', 'The Cratchits\' sweet youngest', critter('frog', { fur: 0x6ad84a, top: 0x6a7aa8, bottom: 0x3a3a3a, scarf: 0xc8102e, kid: true, scale: 0.9, tool: 'cane' })),
  C('peter-cratchit', 'Peter Cratchit', 'carol', 'Bob and Emily\'s older son', critter('frog', { fur: 0x4aae3a, top: 0x8a6a4a, bottom: 0x3a3a3a, kid: true, hat: 'cap', hatCol: 0x6a4a2a })),
  C('belinda-cratchit', 'Belinda Cratchit', 'carol', 'A twin Cratchit daughter', critter('pig', { fur: 0xf4b8c0, belly: 0xf8d8dc, top: 0xe0407a, skirt: 0xe0407a, kid: true })),
  C('betina-cratchit', 'Betina Cratchit', 'carol', 'A twin Cratchit daughter', critter('pig', { fur: 0xf4b8c0, belly: 0xf8d8dc, top: 0x4a7ac8, skirt: 0x4a7ac8, kid: true })),
  C('jacob-marley', 'Jacob Marley', 'carol', 'Scrooge\'s late partner in chains', critter('gonzo', { fur: 0xc8d0e0, top: 0xa8b0c0, coat: 0x9aa0b0, hair: 0xd8d8e8, glasses: true, chain: true, scale: 1.0, fat: 1.1, glow: false })),
  C('robert-marley', 'Robert Marley', 'carol', 'The other Marley brother', critter('gonzo', { fur: 0xc0c8d8, top: 0xa0a8b8, coat: 0x959caa, hair: 0xe0e0f0, glasses: true, chain: true, scale: 1.0, fat: 1.1 })),
  C('ghost-of-christmas-past', 'Ghost of Christmas Past', 'carol', 'An ethereal, child-like spirit', () => obj({ kind: 'ghost', color: 0xb8d8ff, light: 0.9, scale: 0.7 })),
  C('ghost-of-christmas-present', 'Ghost of Christmas Present', 'carol', 'A giant, jolly spirit in a fur-lined robe', humanoid({ fur: SKIN, top: 0x1f7a3a, bottom: 0x1f7a3a, coat: 0x1f7a3a, hat: 'crown', hair: 0xb87a3a, beard: 0xb87a3a, fat: 1.4, tall: 1.4, scale: 1.3, boots: 0x6a4a2a, hairStyle: 'curly' })),
  C('ghost-of-christmas-yet-to-come', 'Ghost of Christmas Yet to Come', 'carol', 'A silent, towering, hooded phantom', () => obj({ kind: 'ghost', color: 0x1a1a24, light: 0.12, scale: 1.2 })),
  C('fozziwig', 'Fozziwig', 'carol', 'Scrooge\'s jovial employer', critter('bear', { fur: 0xc89a5a, belly: 0xe8d0a0, top: 0x7a2a2a, coat: 0x7a2a2a, hat: 'top', hatCol: 0xffffff, hatCol2: 0xc8102e, scale: 1.0, fat: 1.2 })),
  C('ma-fozziwig', 'Ma Fozziwig', 'carol', 'Fozziwig\'s wife', critter('bear', { fur: 0xc89a5a, belly: 0xe8d0a0, top: 0x2a7a6a, skirt: 0x2a7a6a, hat: 'bonnet', hatCol: 0xe0407a, hatCol2: 0xffffff, scale: 1.0, fat: 1.15 })),
  C('headmaster-sam-eagle', 'Headmaster (Sam the Eagle)', 'carol', 'The strict schoolmaster', critter('eagle', { fur: 0x4a3a2a, belly: 0xffffff, top: 0x2a2a3a, coat: 0x2a2a3a, hat: 'band', hatCol: 0x2a60c8, scale: 1.1, tool: 'cane', hair: 0xffffff })),
  C('dr-bunsen-honeydew', 'Dr. Bunsen Honeydew', 'carol', 'Charity collector', humanoid({ fur: SKIN, top: 0xf0f0f0, bottom: 0x3a3a3a, coat: 0xf0f0f0, hair: 0xd8c898, glasses: true, scarf: 0xc8102e, hat: 'top', hatCol: 0x2a2a2a, scale: 0.95, nose: 0xe88a6a })),
  C('beaker', 'Beaker', 'carol', 'Charity collector who \"meeps\"', humanoid({ fur: 0xf0b898, top: 0xd8e0e8, bottom: 0x3a3a3a, hair: 0xe85a1a, hairStyle: 'curly', scarf: 0xc8102e, scale: 0.9, nose: 0xe86a4a })),
  C('bean-bunny', 'Bean Bunny', 'carol', 'A young caroler', critter('rabbit', { fur: 0xc8a888, belly: 0xf0e0d0, kid: true, scarf: 0xc8102e, hat: 'band', hatCol: 0x4a8a4a, scale: 0.9 })),
  C('dr-teeth', 'Dr. Teeth', 'carol', 'Electric Mayhem bandleader', humanoid({ fur: 0xd8c888, top: 0x6a2ad8, bottom: 0x2a2a6a, hair: 0xe8a02a, hairStyle: 'curly', hat: 'band', hatCol: 0xe0407a, beard: 0xe8a02a, scale: 1.05, glasses: true, tool: 'keys' })),
  C('floyd-pepper', 'Floyd Pepper', 'carol', 'Bassist', humanoid({ fur: 0x8aae6a, top: 0x1a1a1a, bottom: 0x2a2a2a, hat: 'beret', hatCol: 0xc8102e, hair: 0x4a8a3a, beard: 0x4a8a3a, scale: 0.95, tool: 'guitar' })),
  C('janice', 'Janice', 'carol', 'Guitarist', humanoid({ fur: 0xe8a8c0, top: 0x2aaad8, bottom: 0xe0407a, hair: 0xf0c828, hairStyle: 'long', scale: 0.95, tool: 'guitar' })),
  C('zoot', 'Zoot', 'carol', 'Saxophonist', humanoid({ fur: 0xc8b898, top: 0x8a4a2a, bottom: 0x2a2a2a, hair: 0x2a2a2a, hat: 'beret', hatCol: 0x2a2a2a, glasses: true, scale: 0.95 })),
  C('lips', 'Lips', 'carol', 'Trumpeter', humanoid({ fur: 0xe8a898, top: 0x4a2a8a, bottom: 0x2a2a2a, hair: 0x2a2a2a, hairStyle: 'curly', scale: 0.95 })),
  C('animal', 'Animal', 'carol', 'The wild drummer', humanoid({ fur: 0xe87a6a, top: 0xe0e0e0, bottom: 0x3a3a3a, hair: 0xc8301a, hairStyle: 'curly', scale: 1.0, fat: 1.2, tool: 'drum', beard: 0xc8301a })),
  C('swedish-chef', 'The Swedish Chef', 'carol', 'Bork bork bork', humanoid({ fur: 0xe8b898, top: 0xf0f0f0, bottom: 0x3a3a3a, apron: 0xffffff, hat: 'top', hatCol: 0xffffff, hair: 0xe8c040, hairStyle: 'curly', nose: 0xe8885a, scale: 1.0, fat: 1.15 })),
  C('lew-zealand', 'Lew Zealand', 'carol', 'Boomerang fish thrower', humanoid({ fur: 0xd8b898, top: 0x6a8aa8, bottom: 0x3a3a3a, hat: 'cap', hatCol: 0x4a8a8a, hair: 0x6a4a2a, scale: 0.95 })),
  C('rowlf-the-dog', 'Rowlf the Dog', 'carol', 'Piano-playing dog', critter('dog', { fur: 0x8a6a4a, belly: 0xc8a888, top: 0x3a3a5a, bottom: 0x2a2a3a, hat: 'band', hatCol: 0x222222, scale: 1.1, fat: 1.15 })),
  C('link-hogthrob', 'Link Hogthrob', 'carol', 'A dashing pig', critter('pig', { fur: 0xf4b8c0, belly: 0xf8d8dc, top: 0x2a4a8a, coat: 0x2a4a8a, hat: 'band', hatCol: 0xffd24a, scale: 1.05 })),
  C('george-the-janitor', 'George the Janitor', 'carol', 'Town helper', humanoid({ fur: SKIN, top: 0x6a7a5a, bottom: 0x4a4a4a, hat: 'cap', hatCol: 0x4a4a4a, hair: 0x8a8a8a, tool: 'wrench', scale: 0.95 })),
  C('daughter-mouse', 'Daughter Mouse', 'carol', 'A poor mouse family member', critter('mouse', { fur: 0xa8a8b0, belly: 0xe8e8ee, kid: true, scarf: 0xc8102e, scale: 0.85 })),
  C('old-joe', 'Old Joe', 'carol', 'Scavenger of the future timeline', critter('rat', { fur: 0x7a6a5a, belly: 0xb8a898, top: 0x4a3a2a, coat: 0x4a3a2a, hat: 'cap', hatCol: 0x3a2a1a, scale: 1.0, tool: 'sack' })),
  C('christmas-turkey', 'The Christmas Turkey', 'carol', 'A large talking turkey', critter('turkey', { fur: 0x8a5a2a, belly: 0xd8a868, hatCol2: 0xc8402a, top: 0x8a5a2a, scale: 1.1, fat: 1.35 })),
  C('richmond-horse', 'Richmond the Horse', 'carol', 'Pulls the carriage', () => quad({ kind: 'horse', body: 0x6a4a2a, belly: 0x8a6a4a, hair: 0x2a1c14, blanket: 0xc8102e, collar: 0x3a2a1a, bells: true, scale: 1.1 })),
  C('wander-mcmooch', 'Wander McMooch', 'carol', 'A Fraggle Rock puppet in London', critter('fraggle', { fur: 0xd88a4a, belly: 0xf0c898, top: 0x6a8aa8, scale: 0.9, hair: 0xd88a4a })),
  // --- A Christmas Story ---
  C('ralphie-parker', 'Ralphie Parker', 'story', 'Wants a Red Ryder BB gun', humanoid({ fur: SKIN, top: 0x8a2a2a, bottom: 0x4a4a5a, coat: 0x8a6a3a, hat: 'cap', hatCol: 0x6a8a5a, hair: 0x8a5a2a, glasses: true, kid: true, boots: 0x222222, tool: 'bb', scarf: 0xc8102e })),
  C('randy-parker', 'Randy Parker', 'story', 'Ralphie\'s brother in the bulky snowsuit', humanoid({ fur: SKIN, top: 0xc84a3a, bottom: 0xc84a3a, coat: 0xc84a3a, hat: 'cap', hatCol: 0xc84a3a, hair: 0x8a5a2a, kid: true, fat: 1.7, scarf: 0x8a8a8a, boots: 0x222222 })),
  C('the-old-man', 'The Old Man (Mr. Parker)', 'story', 'Leg-lamp champion and furnace foe', humanoid({ fur: SKIN, top: 0xe8e8e0, bottom: 0x4a4a52, coat: 0x6a4a3a, hair: 0x2a1c14, hairStyle: 'part', tall: 1.05, fat: 1.1, boots: 0x222222, tool: 'lamp' })),
  C('mother-parker', 'Mother (Mrs. Parker)', 'story', 'Patient, loving, and hates the lamp', humanoid({ fur: SKIN, top: 0x4a8a6a, bottom: 0x4a8a6a, skirt: 0x4a8a6a, hair: 0xb87a3a, hairStyle: 'bun', apron: 0xf4ecd8, boots: 0x3a2a1a })),
  C('flick', 'Flick', 'story', 'Tongue stuck to the flagpole', humanoid({ fur: SKIN, top: 0x3a6aa8, bottom: 0x4a4a5a, coat: 0x6a4a2a, hat: 'cap', hatCol: 0x8a3a2a, hair: 0xb87a3a, kid: true, boots: 0x222222, scarf: 0x2a8a4a, tool: 'flag' })),
  C('schwartz', 'Schwartz', 'story', 'Ralphie\'s other best friend', humanoid({ fur: SKIN, top: 0x6a4a8a, bottom: 0x4a4a5a, coat: 0x4a5a6a, hat: 'cap', hatCol: 0x2a2a2a, hair: 0x2a1c14, kid: true, boots: 0x222222 })),
  C('scut-farkus', 'Scut Farkus', 'story', 'Yellow-eyed neighborhood bully', humanoid({ fur: SKIN, top: 0x6a4a2a, bottom: 0x4a3a2a, coat: 0x6a4a2a, hat: 'coon', hair: 0x6a4a2a, kid: true, eye: 0xe8d020, boots: 0x222222, tall: 1.15 })),
  C('grover-dill', 'Grover Dill', 'story', 'Farkus\'s toady', humanoid({ fur: SKIN, top: 0x8a8a4a, bottom: 0x4a4a4a, coat: 0x4a5a3a, hat: 'cap', hatCol: 0x3a3a3a, hair: 0x6a4a2a, kid: true, boots: 0x222222 })),
  C('miss-shields', 'Miss Shields', 'story', 'Ralphie\'s teacher', humanoid({ fur: SKIN, top: 0x8a8a9a, bottom: 0x8a8a9a, skirt: 0x6a6a7a, hair: 0x6a4a2a, hairStyle: 'bun', glasses: true, boots: 0x222222 })),
  C('kid-with-goggles', 'Kid with Goggles', 'story', 'Likes The Wizard of Oz', humanoid({ fur: SKIN, top: 0x6a8aa8, bottom: 0x4a4a5a, hat: 'cap', hatCol: 0x6a4a2a, glasses: true, hair: 0x4a3a2a, kid: true, boots: 0x222222 })),
  C('higbees-santa', "Higbee's Santa", 'story', 'The grumpy department store Santa', humanoid({ fur: SKIN, top: 0xc8102e, bottom: 0xc8102e, fat: 1.2, beard: 0xffffff, hat: 'santa', hair: 0xffffff, boots: 0x111111, belly: 0xc8102e, glasses: true })),
  C('higbees-head-elf', "Higbee's Head Elf", 'story', 'Manages the line to see Santa', humanoid({ fur: SKIN, top: 0x2f9a45, bottom: 0xc8102e, skirt: 0x2f9a45, hat: 'elf', hatCol: 0xc8102e, hair: 0xc88a3a, hairStyle: 'long', boots: 0x3a6a2a })),
  C('higbees-male-elf', "Higbee's Male Elf", 'story', 'The grumpy elf', humanoid({ fur: SKIN, top: 0xc8102e, bottom: 0x2f9a45, hat: 'elf', hatCol: 0x2f9a45, hair: 0x4a3a2a, boots: 0x2f6a2a, tall: 0.95 })),
  C('christmas-tree-man', 'Christmas Tree Man', 'story', 'Sells the Parkers their tree', humanoid({ fur: SKIN, top: 0x3a6a3a, bottom: 0x4a4a4a, coat: 0x3a4a3a, hat: 'cap', hatCol: 0x3a3a3a, hair: 0x2a2a2a, boots: 0x222222, fat: 1.15 })),
  C('freight-man', 'Freight Man', 'story', 'Delivers the leg lamp crate', humanoid({ fur: SKIN, top: 0x5a6a7a, bottom: 0x3a3a4a, hat: 'cap', hatCol: 0x3a4a5a, hair: 0x2a1c14, boots: 0x222222, tool: 'bag' })),
  C('black-bart', 'Black Bart', 'story', 'Daydream outlaw', humanoid({ fur: SKIN, top: 0x1a1a1a, bottom: 0x1a1a1a, coat: 0x2a2a2a, hat: 'cowboy', hatCol: 0x111111, hair: 0x111111, beard: 0x111111, boots: 0x3a2a1a, tool: 'sword' })),
  C('wicked-witch', 'Wicked Witch (Miss Shields)', 'story', 'Ralphie\'s nightmare daydream', humanoid({ fur: 0x8ac86a, top: 0x1a1a1a, bottom: 0x1a1a1a, skirt: 0x1a1a1a, hat: 'cowboy', hatCol: 0x111111, hair: 0x111111, boots: 0x111111, tool: 'cane', glasses: false })),
  C('bumpus-hound', 'A Bumpus Hound', 'story', 'One of the neighbor\'s smelly hounds', () => quad({ kind: 'dog', body: 0xc8a068, belly: 0xf0e0c0, hair: 0x6a4a2a, scale: 1.1 })),
  C('bo-ling-waiter', 'Bo Ling Waiter', 'story', 'Sings Deck the Halls', humanoid({ fur: SKIN, top: 0xf0f0f0, bottom: 0x1a1a1a, apron: 0xffffff, hair: 0x111111, hat: 'cap', hatCol: 0xf0f0f0, boots: 0x111111, tool: 'bag' }))
];
export const CHARACTER_MAP = new Map(CHARACTERS.map(c => [c.id, c]));
export const DEFAULT_AVATAR = 'kermit-tyree-santa';
export const buildCharacter = (id: string, detail = DETAIL): Rig => { const prev = DETAIL; setCharacterDetail(detail); try { return (CHARACTER_MAP.get(id) ?? CHARACTERS[0]).make(); } finally { setCharacterDetail(prev); } };

/** Walk, idle, jump and float animation. `speed` 0..1+, `air` true while jumping. */
export function animateRig(r: Rig, t: number, speed: number, air: boolean, phaseRef: { p: number }, dt: number) {
  phaseRef.p += dt * (4 + speed * 7) * Math.min(1, speed + 0.0); const p = phaseRef.p; const amp = air ? 0.2 : Math.min(1, speed) * 0.75; const base = r.group.children[0];
  r.legs.forEach((l, i) => { l.rotation.x = air ? (i % 2 ? 0.7 : -0.5) : (r.legs.length === 4 ? Math.sin(p + (i === 1 || i === 2 ? Math.PI : 0)) * amp * 0.8 : Math.sin(p + (i % 2) * Math.PI) * amp); });
  r.arms.forEach((a, i) => { a.rotation.x = air ? -2.2 : Math.sin(p + ((i + 1) % 2) * Math.PI) * amp * 0.8; a.rotation.z = (i % 2 ? -1 : 1) * (0.05 + (air ? 0.7 : 0)); });
  r.wheels.forEach(w => { w.rotation.x += dt * speed * 9; });
  if (r.head && !r.float) { r.head.rotation.y = Math.sin(t * 0.6) * 0.15 * (1 - Math.min(1, speed)); r.head.rotation.x = Math.sin(p * 2) * 0.05 * speed; }
  if (r.tail) r.tail.rotation.y = Math.sin(t * 3 + p) * (0.25 + 0.3 * speed);
  if (base) base.position.y = r.float ? 0.25 + Math.sin(t * 1.5) * 0.12 : (r.bounce ? Math.abs(Math.sin(t * 4)) * 0.15 : Math.abs(Math.sin(p)) * 0.05 * Math.min(1, speed) + Math.sin(t * 1.8) * 0.008);
}
