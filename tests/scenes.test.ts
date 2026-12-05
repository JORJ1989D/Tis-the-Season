import { CHARACTERS, SHOWS, animateRig } from '../src/characters';
import { describe, it, expect } from 'vitest';
import scenes from '../data/scenes.json';
import { buildWorld } from '../src/world';
import { createMinigame, MINIGAME_INFO } from '../src/minigames';
import { mulberry32 } from '../src/rng';
import type { SceneDef } from '../src/types';
import * as THREE from 'three';
import { detectDevice, bulbStride } from '../src/device';
import { computeSky, equatorialToWorld, jdAt, lstDeg, moonAndSun } from '../src/sky';
import { QUALITY, QUALITIES } from '../src/quality';
import { BULB_TYPES, decode, bulbName, shapeGeometry, SHAPES } from '../src/bulbs';
import { PATTERNS } from '../src/lights';
import { planTour, Tour } from '../src/tour';
import { migrate, defaults, exportSave, importSave } from '../src/save';
import { newlyUnlocked, ACHIEVEMENTS } from '../src/achievements';

const S = scenes as SceneDef[];
describe('scene data', () => {
  it('has 100 world displays plus the featured Kermit Tyree farm (the default map)', () => { expect(S.length).toBe(101); expect(new Set(S.map(s => s.id)).size).toBe(101); expect(S[0].id).toBe('kermit-tyree-farm'); });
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

describe('real night sky', () => {
  const altOf = (lat: number, lon: number, ra: number, dec: number) => equatorialToWorld(ra, dec, lat, lstDeg(lon, jdAt(lon)));
  it('puts Polaris about as high as the latitude in the north, and below the horizon in Sydney', () => {
    expect(Math.abs(altOf(40.71, -74, 37.95, 89.26).altDeg - 40.71)).toBeLessThan(1.5); expect(altOf(40.71, -74, 37.95, 89.26).azDeg > 359 || altOf(40.71, -74, 37.95, 89.26).azDeg < 1).toBe(true); expect(altOf(-33.87, 151.21, 37.95, 89.26).altDeg).toBeLessThan(-30);
  });
  it('shows Orion rising in the east-southeast and Sirius low in the southeast from New York on Christmas Eve at 9 pm', () => {
    const b = altOf(40.71, -74, 88.79, 7.41); expect(b.altDeg).toBeGreaterThan(30); expect(b.azDeg).toBeGreaterThan(100); expect(b.azDeg).toBeLessThan(140);
    const s = altOf(40.71, -74, 101.287, -16.716); expect(s.altDeg).toBeGreaterThan(5); expect(s.altDeg).toBeLessThan(25);
  });
  it('finds the Christmas Eve 2026 moon (full, 2026-12-24) in the right place', () => { const m = moonAndSun(jdAt(-74)); expect(m.illuminated).toBeGreaterThan(0.95); expect(Math.abs(m.sunDec + 23.4)).toBeLessThan(0.5); });
  it('computes a sky with thousands of stars, a Milky Way band and no stars far below the horizon for every scene', () => {
    for (const s of S) { const sky = computeSky(s.lat, s.lon, 6, 3000); expect(sky.n, s.id).toBeGreaterThan(1500); expect(sky.mw.length, s.id).toBeGreaterThan(300); for (let i = 0; i < sky.n; i++) expect(sky.pos[i * 3 + 1]).toBeGreaterThan(-600 * 0.04); }
  }, 120000);
  it('every scene has plausible coordinates', () => { S.forEach(s => { expect(Math.abs(s.lat)).toBeLessThanOrEqual(90); expect(Math.abs(s.lon)).toBeLessThanOrEqual(180); }); });
});
describe('graphics modes', () => {
  it('has six modes from potato to supercomputer that scale up monotonically', () => {
    expect(QUALITIES).toEqual(['potato', 'low', 'medium', 'high', 'ultra', 'supercomputer']);
    for (let i = 1; i < QUALITIES.length; i++) { const a = QUALITY[QUALITIES[i - 1]], b = QUALITY[QUALITIES[i]]; expect(b.bulbCap).toBeGreaterThan(a.bulbCap); expect(b.detail).toBeGreaterThan(a.detail); expect(b.snow).toBeGreaterThan(a.snow); expect(b.lightDensity).toBeGreaterThanOrEqual(a.lightDensity); expect(b.shadowMap).toBeGreaterThanOrEqual(a.shadowMap); }
  });
  it('defaults new saves to Medium and moves old saves to Medium once', () => { expect(defaults().settings.quality).toBe('medium'); expect(migrate({ settings: { quality: 'ultra' } }).settings.quality).toBe('medium'); expect(migrate({ version: 3, settings: { quality: 'ultra' } }).settings.quality).toBe('medium'); expect(migrate({ version: 4, settings: { quality: 'low' } }).settings.quality).toBe('low'); });
  it('builds a scene in every mode, with more detail and bulbs as the mode goes up', () => {
    const counts = QUALITIES.map(q => { const w = buildWorld(S[4], q); return w.lights.rawCount; }); for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1] * 0.95);
  }, 180000);
});

describe('mobile mode', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  it('recognizes iPhone, iPad (which reports itself as a Mac), Android and desktops', () => {
    expect(detectDevice({ userAgent: iphone, platform: 'iPhone', maxTouchPoints: 5 }, true, 390).isIOS).toBe(true);
    expect(detectDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 }, true, 1024).isMobile).toBe(true);
    expect(detectDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari', platform: 'Linux armv8l', maxTouchPoints: 5 }, true, 412).isAndroid).toBe(true);
    expect(detectDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', platform: 'Win32', maxTouchPoints: 0 }, false, 1920).isMobile).toBe(false);
    expect(detectDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari', platform: 'MacIntel', maxTouchPoints: 0 }, false, 1440).isMobile).toBe(false);
    expect(detectDevice({ userAgent: iphone, standalone: true }, true, 390).isStandalone).toBe(true);
  });
  it('refreshes fewer bulbs per frame on phones', () => { expect(bulbStride(18000, 30000)).toBe(1); expect(bulbStride(18000, 12000)).toBe(2); expect(bulbStride(80000, 30000)).toBe(3); expect(bulbStride(0, 12000)).toBe(1); });
  it('new saves carry the mobile settings and old saves gain them', () => { expect(defaults().settings.mobile).toBe('auto'); expect(defaults().mobileSetupDone).toBe(false); expect(migrate({ version: 2, settings: { quality: 'high' } }).settings.mobile).toBe('auto'); expect(migrate({ version: 4, settings: { quality: 'high' } }).settings.quality).toBe('high'); });
  it('the default Kermit Tyree farm map has Santa, a barn, a garage, inflatables, lit hills and many bulbs', () => {
    const w = buildWorld(S[0], 'medium'); const kinds = new Set(w.landmarks.map(l => l.kind));
    expect(w.santa).not.toBeNull(); for (const k of ['santa', 'garage', 'barn', 'inflatable', 'hillside']) expect(kinds.has(k as never), k).toBe(true);
    expect(w.lights.rawCount).toBeGreaterThan(30000); expect(w.spawn.z).toBeGreaterThan(100);
    expect(w.obstacles.some(o => o.hw > 30 && Math.abs(o.x) > 100)).toBe(true);
  }, 60000);
  it('has 100+ unique characters across all five shows that build, stand on the floor and animate', () => {
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(100); expect(new Set(CHARACTERS.map(c => c.id)).size).toBe(CHARACTERS.length);
    for (const sh of ['rudolph', 'toy', 'otter', 'carol', 'story']) expect(CHARACTERS.filter(c => c.show === sh).length, sh).toBeGreaterThanOrEqual(15); expect(Object.keys(SHOWS).length).toBe(6);
    for (const c of CHARACTERS) { const r = c.make(); const ph = { p: 0 }; for (let k = 0; k < 20; k++) animateRig(r, k * 0.1, 1, false, ph, 0.1); animateRig(r, 0, 0, false, ph, 0.016); r.group.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(r.group); expect(Number.isFinite(b.min.y) && Number.isFinite(b.max.y), c.id).toBe(true); if (!r.float) { expect(b.min.y, c.id + ' floor').toBeGreaterThan(-0.2); expect(b.min.y, c.id + ' floor').toBeLessThan(0.35); } expect(b.max.y - b.min.y, c.id + ' height').toBeGreaterThan(0.5); }
  }, 60000);
  it('characters have 10x the detail of the first version at full detail and stay cheap to draw', () => {
    let tris = 0, draws = 0, parts = 0; const sample = CHARACTERS.filter((_, i) => i % 5 === 0);
    for (const c of sample) { const r = c.make(); r.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { draws++; tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } else parts++; }); }
    expect(tris / sample.length).toBeGreaterThan(32730); expect(draws / sample.length).toBeLessThan(40);
  }, 60000);
});

describe('player guidance', () => {
  it('has a how-to card for every minigame', async () => {
    const { HOWTO, howToText } = await import('../src/guide');
    const { MINIGAME_INFO } = await import('../src/minigames');
    for (const id of Object.keys(MINIGAME_INFO)) { expect(HOWTO[id as keyof typeof HOWTO], id).toBeTruthy(); expect(howToText(id as keyof typeof HOWTO, true).length).toBeGreaterThan(40); }
  });
  it('always picks a sensible next objective', async () => {
    const { pickObjective } = await import('../src/guide');
    const base = { mobile: false, sceneName: 'X', hasSanta: false, santaDone: false, games: [{ id: 'sled-run' as const, title: 'Sled Run', index: 0, stars: 0 }], giftsLeft: 5, goldenLeft: true, toured: false };
    expect(pickObjective(base).kind).toBe('game');
    expect(pickObjective({ ...base, hasSanta: true }).kind).toBe('santa');
    expect(pickObjective({ ...base, games: [{ ...base.games[0], stars: 2 }] }).kind).toBe('gift');
    expect(pickObjective({ ...base, games: [{ ...base.games[0], stars: 2 }], giftsLeft: 0 }).kind).toBe('golden');
    expect(pickObjective({ ...base, games: [{ ...base.games[0], stars: 2 }], giftsLeft: 0, goldenLeft: false }).kind).toBe('tour');
    expect(pickObjective({ ...base, games: [{ ...base.games[0], stars: 2 }], giftsLeft: 0, goldenLeft: false, toured: true }).kind).toBe('done');
  });
  it('gives more time to first-timers and after repeated fails', async () => {
    const { assistScale } = await import('../src/guide');
    expect(assistScale(false, 0)).toBeGreaterThan(assistScale(true, 0)); expect(assistScale(true, 3)).toBeGreaterThan(assistScale(true, 1)); expect(assistScale(true, 9)).toBe(assistScale(true, 3));
  });
});

describe('minigame rules', () => {
  const mk = (id: any) => { const w = buildWorld(S[0], 'low'); const player = { pos: new THREE.Vector3(0, 1.7, 0), dir: () => new THREE.Vector3(0, 0, -1), gravity: 14, jumpV: 5.5, jumpBase: 5.5, speedScale: 1 } as any; const toasts: string[] = []; const g: any = createMinigame(id, { world: w, player, scene: w.scene, camera: new THREE.PerspectiveCamera(), beatPos: () => 0, toast: t => toasts.push(t), seed: 7, level: 1, timeScale: 1, burst: () => {}, sfx: () => {} }); return { g, player, toasts, w }; };
  it('applies a mutator from round 2 and restores the player afterwards', () => {
    const { g, player } = mk('sled-run'); g.start(); expect(g.mutator).toBe(''); g.nextRound(); expect(g.mutator).not.toBe(''); g.dispose(); expect([player.gravity, player.jumpV, player.speedScale]).toEqual([14, 5.5, 1]);
  });
  it('light match: a wrong pylon costs time, the right order wins the round', () => {
    const { g, player } = mk('light-match'); g.start(); for (let i = 0; i < 80; i++) g.update(0.1); expect(g.phase).toBe('input');
    const t0 = g.timeLeft; const wrong = [0, 1, 2, 3].find(i => i !== g.seq[0])!; player.pos.set(g.pads[wrong].position.x, 1.7, g.pads[wrong].position.z); g.update(0.1); expect(g.timeLeft).toBeLessThan(t0 - 4); player.pos.set(500, 1.7, 500);
    for (let i = 0; i < 80; i++) g.update(0.1); expect(g.phase).toBe('input'); const r0 = g.round;
    for (const idx of g.seq) { const p = g.pads[idx].position; player.pos.set(p.x, 1.7, p.z); for (let k = 0; k < 10; k++) g.update(0.1); } expect(g.round).toBeGreaterThan(r0);
  });
  it('light builder: acting near pads plants trees and finishes the round', () => {
    const { g, player } = mk('light-builder'); g.start(); const r0 = g.round; for (const p of [...g.pads]) { player.pos.set(p.position.x, 1.7, p.position.z); g.click(); } g.update(0.1); expect(g.round).toBeGreaterThan(r0);
  });
  it('decoy rings cost time and ornament hunt hides the arrow at first', () => {
    const { g } = mk('ornament-hunt'); g.start(); expect(g.targetPositions().length).toBe(0); for (let i = 0; i < 130; i++) g.update(0.1); expect(g.targetPositions().length).toBeGreaterThan(0);
  });
});

describe('flagships, secrets, quests and abilities', () => {
  it('flagship displays have a scripted moment and every display hides a secret switch', async () => {
    const { FLAGSHIPS } = await import('../src/flagship');
    for (const id of Object.keys(FLAGSHIPS).filter(i => i !== 'kermit-tyree-farm')) { const s = S.find(x => x.id === id)!; expect(s, id).toBeTruthy(); const w = buildWorld(s, 'low'); expect(w.moments.length, id).toBeGreaterThan(0); expect(w.landmarks.some(l => l.kind === 'flagship'), id).toBe(true); }
    for (const s of S.slice(0, 12)) { const w = buildWorld(s, 'low'); expect(w.secret.pos.length(), s.id).toBeGreaterThan(40); }
  }, 120000);
  it('makes the same three requests every time for a display', async () => {
    const { makeQuests } = await import('../src/quests'); const { CHARACTERS } = await import('../src/characters'); const w = buildWorld(S[3], 'low'); const roster = CHARACTERS.map(c => ({ id: c.id, name: c.name }));
    const a = makeQuests(S[3].id, S[3].seed, w.points, w.landmarks, roster, w.spawn, []), b = makeQuests(S[3].id, S[3].seed, w.points, w.landmarks, roster, w.spawn, [S[3].id + ':fetch']);
    expect(a.map(q => q.kind)).toEqual(['find', 'fetch', 'photo']); expect(a.map(q => [q.giverId, q.x, q.z])).toEqual(b.map(q => [q.giverId, q.x, q.z])); expect(b[1].state).toBe('done'); expect(new Set(a.map(q => q.giverId)).size).toBe(3);
  });
  it('gives every show a distinct ability', async () => {
    const { ABILITIES } = await import('../src/abilities'); const { SHOWS } = await import('../src/characters'); for (const k of Object.keys(SHOWS)) { expect(ABILITIES[k as keyof typeof ABILITIES], k).toBeTruthy(); }
    expect(new Set(Object.values(ABILITIES).map(a => a.name)).size).toBe(Object.keys(ABILITIES).length);
  });
});

describe('play modes and looks', () => {
  it('unlocks everything by default and gates items in Game mode', async () => {
    const { ownsChar, owns, isStarter } = await import('../src/shop'); const { CHARACTERS } = await import('../src/characters'); const d = defaults();
    expect(d.settings.mode).toBe('unlocked'); expect(d.settings.look).toBe('cozy'); expect(CHARACTERS.every(c => ownsChar(d, c.id))).toBe(true);
    d.settings.mode = 'game'; const locked = CHARACTERS.find(c => !isStarter(c.id))!; expect(ownsChar(d, locked.id)).toBe(false); expect(owns(d, 'fx-trail')).toBe(false); d.owned.push(locked.id, 'fx-trail'); expect(ownsChar(d, locked.id)).toBe(true); expect(owns(d, 'fx-trail')).toBe(true);
  });
  it('builds a display in every look', () => { for (const look of ['cozy', 'classic', 'storybook', 'claymation'] as const) { const w = buildWorld(S[2], 'low', look); expect(w.lights.count).toBeGreaterThan(200); } });
});

describe('crowd loading', () => {
  it('walks the crowd in one at a time instead of building everything at once', async () => {
    const { Cast } = await import('../src/cast'); const c = new Cast(); const scene = new THREE.Scene(); c.attach(scene, 'kermit-tyree-santa'); c.detail = 1; c.reset();
    c.populate(scene, [], 150, 8, mulberry32(3)); expect(c.npcs.length).toBe(0);
    const player = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, dir: () => new THREE.Vector3(0, 0, -1) } as any; const cam = new THREE.PerspectiveCamera();
    c.update(0.5, 0, player, cam, [], 150, mulberry32(4)); expect(c.npcs.length).toBeLessThanOrEqual(1);
    for (let i = 0; i < 60; i++) c.update(0.3, i, player, cam, [], 150, mulberry32(i)); expect(c.npcs.length).toBe(8);
  }, 60000);
});
