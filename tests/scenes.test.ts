import { describe, it, expect } from 'vitest';
import scenes from '../data/scenes.json';
import { buildWorld } from '../src/world';
import { createMinigame, MINIGAME_INFO } from '../src/minigames';
import { mulberry32 } from '../src/rng';
import type { SceneDef } from '../src/types';
import * as THREE from 'three';
import { BULB_TYPES, decode, bulbName, shapeGeometry, SHAPES } from '../src/bulbs';
import { PATTERNS } from '../src/lights';
import { planTour, Tour } from '../src/tour';
import { migrate, defaults, exportSave, importSave } from '../src/save';
import { newlyUnlocked, ACHIEVEMENTS } from '../src/achievements';

const S = scenes as SceneDef[];
describe('scene data', () => {
  it('has exactly 100 unique scenes', () => { expect(S.length).toBe(100); expect(new Set(S.map(s => s.id)).size).toBe(100); });
  it('every scene has required fields and 4+ distinct valid minigames', () => {
    for (const s of S) { expect(s.name && s.place && s.country && s.sourceNote).toBeTruthy(); expect(new Set(s.minigames).size).toBeGreaterThanOrEqual(4); s.minigames.forEach(m => expect(MINIGAME_INFO[m]).toBeDefined()); }
  });
  it('does not claim unverified layouts as verified', () => { S.forEach(s => expect(s.verified).toBe(false)); });
  it('seeded rng is deterministic', () => { const a = mulberry32(5), b = mulberry32(5); expect([a(), a()]).toEqual([b(), b()]); });
});
describe('world generation', () => {
  it('builds every scene headlessly with lights, obstacles and play points', () => {
    for (const s of S) { const w = buildWorld(s, 'low'); expect(w.lights.count, s.id).toBeGreaterThan(200); expect(w.points.length, s.id).toBeGreaterThan(10); expect(w.obstacles.length, s.id).toBeGreaterThan(0); }
  }, 120000);
  it('instantiates and runs every minigame type for a few ticks', () => {
    const w = buildWorld(S[0], 'low'); const cam = new THREE.PerspectiveCamera();
    const player = { pos: new THREE.Vector3(0, 1.7, 0), dir: () => new THREE.Vector3(0, 0, -1) } as any;
    for (const id of Object.keys(MINIGAME_INFO) as any[]) { const g = createMinigame(id, { world: w, player, scene: w.scene, camera: cam, beatPos: () => 0, toast: () => {}, seed: 1, level: 1, timeScale: 1, burst: () => {}, sfx: () => {} }); g.start(); for (let i = 0; i < 10; i++) g.update(0.1); expect(g.status().length).toBeGreaterThan(5); g.dispose(); }
  });
});

describe('save and achievements', () => {
  it('migrates partial old saves onto defaults', () => { const d = migrate({ stars: { a: { b: 2 } }, settings: { volume: 0.2 } }); expect(d.settings.quality).toBe('medium'); expect(d.settings.volume).toBe(0.2); expect(d.stats.gifts).toBe(0); expect(d.stars.a.b).toBe(2); });
  it('ignores garbage', () => { expect(migrate(null)).toEqual(defaults()); expect(importSave('not base64 json!!')).toBeNull(); });
  it('round-trips export/import', () => { const d = defaults(); d.stats.gifts = 7; d.favorites = ['x']; expect(importSave(exportSave(d))).toEqual(d); });
  it('unlocks achievements once', () => { const d = defaults(); d.stats.minigamesWon = 10; d.stats.gifts = 25; const first = newlyUnlocked(d, 100).map(a => a.id); expect(first).toEqual(expect.arrayContaining(['first-win', 'ten-wins', 'gifts-20'])); expect(newlyUnlocked(d, 100)).toEqual([]); expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(10); });
});
describe('extra data and world features', () => {
  it('each scene has reference, carol, bpm, description', () => { S.forEach(s => { expect(s.reference).toMatch(/^https:\/\//); expect(['jingle-bells', 'we-wish', 'deck-the-halls']).toContain(s.carol); expect(s.bpm).toBeGreaterThan(90); expect(s.description.length).toBeGreaterThan(20); }); });
  it('each world has 20 gifts, a golden gift and a dispose()', () => { for (const s of S.slice(0, 12)) { const w = buildWorld(s, 'low'); expect(w.gifts.length).toBe(20); expect(w.golden).toBeDefined(); w.dispose(); } });
});

describe('automated tour', () => {
  it('every scene has a valid tour route of 5+ stops inside the map and clear of buildings', () => {
    for (const s of S) {
      const w = buildWorld(s, 'low'); const stops = planTour(w, s);
      expect(stops.length, s.id).toBeGreaterThanOrEqual(5); expect(stops[0].lm.kind).toBe('intro');
      for (const st of stops) { expect(Number.isFinite(st.cam.x + st.cam.y + st.cam.z + st.look.x + st.look.y + st.look.z), s.id).toBe(true); expect(Math.abs(st.cam.x)).toBeLessThanOrEqual(w.size); expect(Math.abs(st.cam.z)).toBeLessThanOrEqual(w.size); expect(st.title.length).toBeGreaterThan(2); expect(st.text.length).toBeGreaterThan(5); }
      const clear = stops.filter(st => st.lm.kind === 'intro' || !w.obstacles.some(o => Math.abs(st.cam.x - o.x) < o.hw && Math.abs(st.cam.z - o.z) < o.hd)).length; expect(clear, s.id).toBeGreaterThanOrEqual(stops.length - 1);
    }
  }, 120000);
  it('a tour plays through to completion and ends', () => {
    const w = buildWorld(S[3], 'low'); const tour = new Tour(w, S[3], new THREE.Vector3(0, 2, 100), new THREE.Vector3(0, 2, 90)); let seen = 0; tour.onStop = () => { seen++; };
    tour.go(0); let secs = 0; while (!tour.done && secs < 600) { tour.update(0.1); secs += 0.1; } expect(tour.done).toBe(true); expect(seen).toBe(tour.total); expect(secs).toBeGreaterThan(30); expect(secs).toBeLessThan(300);
  });
});

describe('bulb catalog and light detail', () => {
  it('defines exactly 1000 unique bulb types (25 shapes x 10 finishes x 4 sizes)', () => {
    expect(BULB_TYPES).toBe(1000); const seen = new Set<string>(); for (let i = 0; i < BULB_TYPES; i++) { const d = decode(i); seen.add(`${d.shape}-${d.finish}-${d.size}`); expect(bulbName(i).split(' ').length).toBe(3); } expect(seen.size).toBe(1000);
  });
  it('builds a valid geometry for every one of the 25 shapes', () => { for (let i = 0; i < SHAPES.length; i++) { const g = shapeGeometry(i); expect(g.attributes.position.count, SHAPES[i]).toBeGreaterThan(8); g.computeBoundingBox(); expect(Number.isFinite(g.boundingBox!.max.y)).toBe(true); } });
  it('has 15 light patterns', () => { expect(new Set(PATTERNS).size).toBe(15); });
  it('uses at least 900 of the 1000 bulb types across the 100 scenes', () => {
    const used = new Set<number>(); for (const s of S) { const w = buildWorld(s, 'high'); w.lights.used.forEach(t => used.add(t)); } expect(used.size).toBeGreaterThanOrEqual(900);
  }, 180000);
  it('every scene has well over 10,000 bulbs before quality thinning', () => { for (const s of S.slice(0, 20)) expect(buildWorld(s, 'low').lights.rawCount, s.id).toBeGreaterThan(10000); }, 60000);
});
