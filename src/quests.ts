import type * as THREE from 'three';
import { mulberry32 } from './rng';

export type QuestKind = 'find' | 'fetch' | 'photo';
export interface Quest {
  id: string; kind: QuestKind; giverId: string; giverName: string; x: number; z: number; title: string; ask: string;
  targetId?: string; targetName?: string; tx?: number; tz?: number; need?: number; lmLabel?: string; lx?: number; lz?: number;
  state: 'idle' | 'active' | 'done'; base: number;
}
export interface Roster { id: string; name: string }

/** Three small requests per display: find a lost friend, bring gifts, take a photo. Deterministic from the scene seed. */
export function makeQuests(sceneId: string, seed: number, points: THREE.Vector3[], landmarks: { label: string; kind: string; pos: THREE.Vector3 }[], roster: Roster[], spawn: THREE.Vector3, doneIds: string[]): Quest[] {
  const rand = mulberry32(seed + 31337); const used: { x: number; z: number }[] = []; const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const spot = (minSpawn: number, maxSpawn: number, avoid?: { x: number; z: number }, away = 0) => { for (let t = 0; t < 80; t++) { const p = pick(points); const d = Math.hypot(p.x - spawn.x, p.z - spawn.z); if (d < minSpawn || d > maxSpawn) continue; if (used.some(u => Math.hypot(u.x - p.x, u.z - p.z) < 25)) continue; if (avoid && Math.hypot(avoid.x - p.x, avoid.z - p.z) < away) continue; used.push({ x: p.x, z: p.z }); return { x: p.x, z: p.z }; } const p = pick(points); return { x: p.x, z: p.z }; };
  const chars = [...roster].sort(() => rand() - 0.5); const lms = landmarks.filter(l => l.kind !== 'intro' && l.kind !== 'edge');
  const out: Quest[] = []; const mk = (kind: QuestKind, i: number): Quest => {
    const giver = chars[i * 2], g = spot(18, 95); const id = `${sceneId}:${kind}`;
    const q: Quest = { id, kind, giverId: giver.id, giverName: giver.name, x: g.x, z: g.z, title: '', ask: '', state: doneIds.includes(id) ? 'done' : 'idle', base: 0 };
    if (kind === 'find') { const t = chars[i * 2 + 1], tp = spot(60, 150, g, 60); q.targetId = t.id; q.targetName = t.name; q.tx = tp.x; q.tz = tp.z; q.title = `Find ${t.name}`; q.ask = `${giver.name}: “I have lost track of ${t.name}! They wandered off somewhere far from here. Could you find them?”`; }
    else if (kind === 'fetch') { q.need = 3; q.title = `Bring ${q.need} gifts for ${giver.name}`; q.ask = `${giver.name}: “I would love to hand out some presents. Could you collect ${q.need} of the glowing gifts around the display?”`; }
    else { const lm = lms.length ? pick(lms) : { label: 'the lights', pos: { x: 0, z: 0 } }; q.lmLabel = lm.label; q.lx = lm.pos.x; q.lz = lm.pos.z; q.title = `Photograph ${lm.label}`; q.ask = `${giver.name}: “I would love a picture of “${lm.label}”. Stand near it, look at it and press F (or tap 📷).”`; }
    return q;
  };
  (['find', 'fetch', 'photo'] as QuestKind[]).forEach((k, i) => out.push(mk(k, i)));
  return out;
}
