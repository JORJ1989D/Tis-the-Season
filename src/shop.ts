import * as THREE from 'three';
import { CHARACTERS } from './characters';
import type { SaveData } from './save';
import { glowTexture } from './textures';

export const CHAR_PRICE = 10;
/** The first three characters of every show, plus the default avatar, are free. */
const STARTERS = (() => { const seen: Record<string, number> = {}; const out = new Set<string>(['kermit-tyree-santa']); for (const c of CHARACTERS) { seen[c.show] = (seen[c.show] ?? 0) + 1; if (seen[c.show] <= 3) out.add(c.id); } return out; })();
export const isStarter = (id: string) => STARTERS.has(id);
/** In Unlocked mode everything is available; in Game mode items must be bought with candy canes. */
export const owns = (d: SaveData, id: string) => d.settings.mode === 'unlocked' || d.settings.unlockAll || d.owned.includes(id);
export const ownsChar = (d: SaveData, id: string) => d.settings.mode === 'unlocked' || d.settings.unlockAll || isStarter(id) || d.owned.includes(id);

export interface ShopItem { id: string; name: string; desc: string; price: number; icon: string; kind: 'fx' | 'decor' }
export const ITEMS: ShopItem[] = [
  { id: 'fx-trail', name: 'Sparkle Trail', desc: 'Glittering stars follow your footsteps.', price: 20, icon: '✨', kind: 'fx' },
  { id: 'fx-aura', name: 'Golden Aura', desc: 'A warm golden glow around your character (third person and drone views).', price: 30, icon: '🌟', kind: 'fx' },
  { id: 'fx-fireworks', name: 'Finale Fireworks', desc: 'Fireworks burst over the display during the grand finale.', price: 40, icon: '🎆', kind: 'fx' },
  { id: 'decor-tree', name: 'Light Tree Kit', desc: 'Place your own light trees in any display. Press B or tap 🎄. Saved per display.', price: 25, icon: '🎄', kind: 'decor' },
  { id: 'decor-cane', name: 'Candy Cane Posts', desc: 'Glowing candy-cane posts to line your paths.', price: 10, icon: '🍭', kind: 'decor' },
  { id: 'decor-star', name: 'Star Lanterns', desc: 'Floating star lanterns that hover over the snow.', price: 12, icon: '⭐', kind: 'decor' },
  { id: 'decor-snowman', name: 'Glow Snowman', desc: 'A snowman lit from inside.', price: 15, icon: '⛄', kind: 'decor' }
];
export const DECOR_TYPES = ['tree', 'cane', 'star', 'snowman'] as const;
export type DecorType = (typeof DECOR_TYPES)[number];
export const DECOR_NAME: Record<DecorType, string> = { tree: 'Light tree', cane: 'Candy cane post', star: 'Star lantern', snowman: 'Glow snowman' };
export const ownsDecor = (d: SaveData, t: DecorType) => owns(d, 'decor-' + t);
export const MAX_PLACED = 40;

export type BuyResult = 'ok' | 'poor' | 'owned';
export function buy(d: SaveData, id: string, price: number): BuyResult { if (d.owned.includes(id)) return 'owned'; if (d.stats.candy < price) return 'poor'; d.stats.candy -= price; d.owned.push(id); return 'ok'; }

const glow = (c: number) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const lit = (c: number, e = 0.7) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.4 });
const halo = (c: number, s: number) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(s); return sp; };
/** Builds one placeable decoration. Geometry is tiny, so 40 of them cost almost nothing. */
export function makeDecor(t: DecorType): THREE.Group {
  const g = new THREE.Group();
  if (t === 'tree') { for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.5 - i * 0.32, 1.5, 14), lit(0x1f9d4a, 0.35)); c.position.y = 1 + i * 0.95; g.add(c); } const cols = [0xff4455, 0x4aa8ff, 0xffd34a, 0xff8cff, 0x66ffcc]; for (let k = 0; k < 28; k++) { const y = 0.7 + (k / 28) * 3.4, r = 1.45 * (1 - (y - 0.4) / 4.2) + 0.1, a = k * 2.4; const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), glow(cols[k % 5])); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); g.add(b); } const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), glow(0xffe066)); st.position.y = 4.8; g.add(st); const h = halo(0xffe066, 4); h.position.y = 4.8; g.add(h); }
  else if (t === 'cane') { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 10), lit(0xffffff, 0.4)); post.position.y = 1.1; g.add(post); for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.16, 10), lit(0xff2a3c, 0.9)); s.position.y = 0.25 + i * 0.36; g.add(s); } const hook = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.1, 8, 16, Math.PI), lit(0xff2a3c, 0.9)); hook.position.set(0.4, 2.2, 0); g.add(hook); const h = halo(0xff5566, 3); h.position.y = 1.4; g.add(h); }
  else if (t === 'star') { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), glow(0xfff1a8)); s.position.y = 2.6; s.name = 'float'; g.add(s); const h = halo(0xffe27a, 5); h.position.y = 2.6; g.add(h); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), lit(0xb08a4a, 0.2)); post.position.y = 1.1; g.add(post); }
  else { const mat = lit(0xf4f8ff, 0.5); const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), mat); b1.position.y = 0.8; g.add(b1); const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), mat); b2.position.y = 1.9; g.add(b2); const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), mat); b3.position.y = 2.7; g.add(b3); const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.4, 8), lit(0xff8a2a, 0.6)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.7, 0.45); g.add(nose); for (const x of [-0.14, 0.14]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), glow(0x111111)); e.position.set(x, 2.8, 0.36); g.add(e); } const h = halo(0xbfe0ff, 4.5); h.position.y = 1.6; g.add(h); }
  return g;
}
