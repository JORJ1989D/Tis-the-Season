import { describe, it, expect } from 'vitest';
import scenes from '../data/scenes.json';
import { buildWorld } from '../src/world';
import { createMinigame, MINIGAME_INFO } from '../src/minigames';
import { mulberry32 } from '../src/rng';
import type { SceneDef } from '../src/types';
import * as THREE from 'three';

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
    for (const s of S) { const w = buildWorld(s, 'low'); expect(w.lights.positions.length, s.id).toBeGreaterThan(200); expect(w.points.length, s.id).toBeGreaterThan(10); expect(w.obstacles.length, s.id).toBeGreaterThan(0); }
  }, 120000);
  it('instantiates and runs every minigame type for a few ticks', () => {
    const w = buildWorld(S[0], 'low'); const cam = new THREE.PerspectiveCamera();
    const player = { pos: new THREE.Vector3(0, 1.7, 0), dir: () => new THREE.Vector3(0, 0, -1) } as any;
    for (const id of Object.keys(MINIGAME_INFO) as any[]) { const g = createMinigame(id, { world: w, player, scene: w.scene, camera: cam, beatPos: () => 0, toast: () => {}, seed: 1, level: 1 }); g.start(); for (let i = 0; i < 10; i++) g.update(0.1); expect(g.status().length).toBeGreaterThan(5); g.dispose(); }
  });
});
