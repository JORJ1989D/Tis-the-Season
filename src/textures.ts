import * as THREE from 'three';
import { mulberry32 } from './rng';

// All textures are generated numerically (DataTexture), so they also work in headless tests.
function make(size: number, fill: (x: number, y: number, set: (r: number, g: number, b: number, a?: number) => void) => void, srgb = true, repeat = true) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; fill(x, y, (r, g, b, a = 255) => { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; }); }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Smooth value noise in [0,1]. */
function noiser(seed: number, cells: number) {
  const r = mulberry32(seed); const g = Array.from({ length: cells * cells }, () => r());
  return (u: number, v: number) => { const x = u * cells, y = v * cells; const x0 = Math.floor(x), y0 = Math.floor(y); const fx = x - x0, fy = y - y0; const at = (a: number, b: number) => g[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy; };
}
const cache = new Map<string, THREE.Texture>();
const memo = (k: string, f: () => THREE.Texture) => { let t = cache.get(k); if (!t) { t = f(); cache.set(k, t); } return t; };

export const snowTexture = () => memo('snow', () => { const n = noiser(11, 8), n2 = noiser(12, 32); return make(256, (x, y, s) => { const u = x / 256, v = y / 256; const k = 0.88 + n(u, v) * 0.1 + n2(u, v) * 0.05 + (Math.random() < 0.004 ? 0.25 : 0); s(Math.min(255, 225 * k), Math.min(255, 235 * k), Math.min(255, 250 * k)); }); });
export const asphaltTexture = () => memo('asph', () => { const n = noiser(21, 24); return make(128, (x, y, s) => { const k = 0.7 + n(x / 128, y / 128) * 0.5; s(60 * k, 64 * k, 78 * k); }); });
export const woodTexture = () => memo('wood', () => { const n = noiser(31, 6); return make(64, (x, y, s) => { const k = 0.75 + n(x / 64 * 0.4, y / 64) * 0.5 + Math.sin(y * 0.9) * 0.05; s(110 * k, 78 * k, 52 * k); }); });
export const needleTexture = () => memo('needle', () => { const n = noiser(41, 16), n2 = noiser(42, 4); return make(128, (x, y, s) => { const k = 0.6 + n(x / 128, y / 128) * 0.6 + n2(x / 128, y / 128) * 0.2; s(30 * k, 98 * k, 62 * k); }); });
/** Fuzzy felt/wool grain used as a bump map so surfaces read as handmade instead of smooth plastic. */
export const feltTexture = () => memo('felt', () => { const n = noiser(51, 32), n2 = noiser(52, 96); const r = mulberry32(53); return make(128, (x, y, s) => { const k = 0.5 + (n(x / 128, y / 128) - 0.5) * 0.5 + (n2(x / 128, y / 128) - 0.5) * 0.35 + (r() - 0.5) * 0.35; const v = Math.max(0, Math.min(255, k * 255)); s(v, v, v); }, false); });
/** Plasticine surface: soft lumps plus swirling thumbprint ridges, used as a bump map for the claymation look. */
export const clayTexture = () => memo('clay', () => { const n = noiser(61, 10), n2 = noiser(62, 40); const r = mulberry32(63); const C = Array.from({ length: 6 }, () => ({ x: r() * 128, y: r() * 128, f: 0.7 + r() * 0.5 })); return make(128, (x, y, s) => { let ridge = 0; for (const c of C) { const d = Math.hypot(x - c.x, y - c.y); ridge += Math.sin(d * c.f) * Math.max(0, 1 - d / 40); } const k = 0.5 + (n(x / 128, y / 128) - 0.5) * 0.7 + (n2(x / 128, y / 128) - 0.5) * 0.2 + ridge * 0.07; const v = Math.max(0, Math.min(255, k * 255)); s(v, v, v); }, false); });
export const glowTexture = () => memo('glow', () => make(64, (x, y, s) => { const dx = (x - 31.5) / 32, dy = (y - 31.5) / 32; const d = Math.sqrt(dx * dx + dy * dy); const a = Math.max(0, 1 - d); const v = Math.pow(a, 2.2); s(255, 255, 255, 255 * v); }, true, false));
export const starTexture = () => memo('star', () => make(64, (x, y, s) => { const dx = Math.abs(x - 31.5) / 32, dy = Math.abs(y - 31.5) / 32; const a = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)); const cross = Math.max(0, 1 - Math.min(dx, dy) * 8) * Math.max(0, 1 - Math.max(dx, dy)); s(255, 255, 255, 255 * Math.min(1, a * a + cross * 0.8)); }, true, false));

/** Building facade with a window grid. Returns color map and a matching emissive map (lit windows only). */
export function facade(seed: number, wall: number, litChance = 0.75) {
  const key = `facade${seed}-${wall}`; const c = cache.get(key + 'c'), e = cache.get(key + 'e'); if (c && e) return { map: c as THREE.DataTexture, emissive: e as THREE.DataTexture };
  const r = mulberry32(seed); const cols = 4, rows = 3, S = 128; const lit: boolean[] = Array.from({ length: cols * rows }, () => r() < litChance);
  const wr = (wall >> 16) & 255, wg = (wall >> 8) & 255, wb = wall & 255; const n = noiser(seed + 3, 16);
  const cell = (x: number, y: number) => { const cx = x / S * cols, cy = y / S * rows; const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy); const inWin = fx > 0.28 && fx < 0.72 && fy > 0.3 && fy < 0.78; const frame = !inWin && fx > 0.22 && fx < 0.78 && fy > 0.24 && fy < 0.84; return { inWin, frame, lit: lit[Math.floor(cy) * cols + Math.floor(cx)], fy }; };
  const map = make(S, (x, y, s) => { const k = 0.85 + n(x / S, y / S) * 0.3; const q = cell(x, y); if (q.inWin) q.lit ? s(255, 214, 140) : s(24, 32, 52); else if (q.frame) s(235, 235, 240); else { const brick = ((x >> 3) + ((y >> 3) & 1) * 4) % 8 === 0 || (y & 7) === 0 ? 0.88 : 1; s(wr * k * brick, wg * k * brick, wb * k * brick); } });
  const em = make(S, (x, y, s) => { const q = cell(x, y); if (q.inWin && q.lit) s(255 * (0.7 + q.fy * 0.3), 190 * (0.7 + q.fy * 0.3), 100); else s(0, 0, 0); });
  cache.set(key + 'c', map); cache.set(key + 'e', em); return { map, emissive: em };
}
