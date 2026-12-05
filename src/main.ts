import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import scenesJson from '../data/scenes.json';
import type { SceneDef } from './types';
import { buildWorld, type World } from './world';
import { Player } from './player';
import { createMinigame, MINIGAME_INFO, type Minigame } from './minigames';
import { Music } from './music';
import { load, save, totalStars } from './save';

const scenes = scenesJson as SceneDef[];
const data = load();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('c'), menu = $('menu'), hud = $('hud'), topEl = $('top'), goalEl = $('goal'), toastEl = $('toast');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 900);
const player = new Player(camera, canvas); const music = new Music(); music.volume = data.settings.volume;
let world: World | null = null, def: SceneDef | null = null, composer: EffectComposer | null = null, bloom: UnrealBloomPass | null = null;
let active: Minigame | null = null; let finaleUntil = 0; let paused = true;

function resize() {
  const q = data.settings.quality; const pr = Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1);
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); composer?.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

let toastTimer = 0;
function toast(s: string) { toastEl.textContent = s; toastEl.style.opacity = '1'; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toastEl.style.opacity = '0'), 1800); }
const sceneStars = (id: string) => Object.values(data.stars[id] ?? {}).reduce((a, b) => a + b, 0);
const sceneDone = (s: SceneDef) => s.minigames.every(m => (data.stars[s.id]?.[m] ?? 0) > 0);

function startScene(s: SceneDef) {
  music.init(); music.setVolume(data.settings.volume); music.ctx?.resume();
  active?.dispose(); active = null; def = s; world = buildWorld(s, data.settings.quality);
  player.pos.copy(world.spawn); player.yaw = world.spawn.z > 0 ? 0 : Math.PI; player.pitch = -0.05;
  composer = null; bloom = null;
  if (data.settings.quality !== 'low') { composer = new EffectComposer(renderer); composer.addPass(new RenderPass(world.scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), data.settings.quality === 'high' ? 0.9 : 0.65, 0.6, 0.85); composer.addPass(bloom); composer.addPass(new OutputPass()); }
  resize(); menu.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock();
  toast(`${s.name} — ${s.place}`); location.hash = s.id;
}
function startMinigame(i: number) {
  if (!world || !def || !def.minigames[i]) return; active?.dispose();
  active = createMinigame(def.minigames[i], { world, player, scene: world.scene, camera, beatPos: () => music.position(performance.now() / 1000), toast, seed: def.seed, level: def.index });
  active.start(); toast(`${active.title}: ${MINIGAME_INFO[active.id].blurb}`);
}
function finishMinigame() {
  if (!active || !def) return; const s = def; const prev = data.stars[s.id]?.[active.id] ?? 0;
  (data.stars[s.id] ??= {})[active.id] = Math.max(prev, active.stars); save(data); const was = active.stars;
  active.dispose(); active = null; if (was > 0 && sceneDone(s)) { finaleUntil = performance.now() + 25000; toast(`${s.name} complete! Grand finale light show!`); }
}

addEventListener('mousedown', () => { if (paused || !world) return; if (!player.locked) { player.lock(); return; } active?.click?.(); });
addEventListener('keydown', e => {
  if (!world || paused) return;
  if (e.code === 'Space') { e.preventDefault(); active?.press?.('Space'); }
  if (e.code.startsWith('Digit')) { const n = Number(e.code.slice(5)); if (n === 0) { active?.dispose(); active = null; toast('Free exploration'); } else startMinigame(n - 1); }
  if (e.code === 'KeyP') showMenu(true);
});
document.addEventListener('pointerlockchange', () => { if (!player.locked && world && !paused) showMenu(true); });

function showMenu(resume: boolean) {
  paused = true; hud.classList.add('hidden'); menu.classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock();
  const regions = ['All', ...Array.from(new Set(scenes.map(s => s.region)))]; let region = 'All', q = '';
  const render = () => {
    const list = scenes.filter(s => (region === 'All' || s.region === region) && (s.name + s.place).toLowerCase().includes(q.toLowerCase()));
    menu.innerHTML = `<h1>🎄 OneShotD</h1><div class="sub">Christmas light tours · ${scenes.length} displays · ★ ${totalStars(data)} · ${scenes.filter(sceneDone).length}/${scenes.length} complete</div>
    <div class="bar">${resume && def ? '<button id="resume">▶ Resume</button>' : ''}<input id="q" placeholder="Search displays…" value="${q}"/><select id="reg">${regions.map(r => `<option ${r === region ? 'selected' : ''}>${r}</option>`).join('')}</select>
    <select id="qual">${(['low', 'medium', 'high'] as const).map(r => `<option ${r === data.settings.quality ? 'selected' : ''}>${r}</option>`).join('')}</select>
    <label>🔊 <input id="vol" type="range" min="0" max="1" step="0.05" value="${data.settings.volume}"/></label></div>
    <div class="sub">WASD move · Shift run · Space jump · Mouse look · 1-5 start minigames · 0 free roam · P menu · Click to throw/photograph</div>
    <div class="grid">${list.map(s => `<div class="card" data-id="${s.id}"><b>${s.index}. ${s.name}</b><small>${s.place}, ${s.country} · ${s.archetype}</small><br/><small>${'★'.repeat(Math.min(5, Math.ceil(sceneStars(s.id) / 3)))} ${sceneDone(s) ? '✔ complete' : ''}</small></div>`).join('')}</div>`;
    ($('q') as HTMLInputElement).oninput = e => { q = (e.target as HTMLInputElement).value; const pos = q.length; render(); const el = $('q') as HTMLInputElement; el.focus(); el.setSelectionRange(pos, pos); };
    ($('reg') as HTMLSelectElement).onchange = e => { region = (e.target as HTMLSelectElement).value; render(); };
    ($('qual') as HTMLSelectElement).onchange = e => { data.settings.quality = (e.target as HTMLSelectElement).value as 'low'; save(data); };
    ($('vol') as HTMLInputElement).oninput = e => { data.settings.volume = Number((e.target as HTMLInputElement).value); music.setVolume(data.settings.volume); save(data); };
    document.getElementById('resume')?.addEventListener('click', () => { menu.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); });
    menu.querySelectorAll<HTMLElement>('.card').forEach(c => (c.onclick = () => startScene(scenes.find(s => s.id === c.dataset.id)!)));
  };
  render();
}

let last = performance.now(), time = 0;
function frame(now: number) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!world || !def) return; time += dt;
  if (!paused) {
    player.update(dt, world.obstacles, world.size); music.tick(); world.update(time);
    if (active) { active.update(dt); if (active.done) finishMinigame(); }
  }
  const finale = now < finaleUntil; world.lights.update(time, music.position(time), finale ? 1.5 + Math.sin(time * 8) * 0.3 : 1);
  if (bloom) bloom.strength = finale ? 1.4 : data.settings.quality === 'high' ? 0.9 : 0.65;
  topEl.textContent = `${def.name} · ★ ${sceneStars(def.id)}/${def.minigames.length * 3} · [${def.minigames.map((m, i) => `${i + 1}:${MINIGAME_INFO[m].title}${(data.stars[def!.id]?.[m] ?? 0) ? ' ✔' : ''}`).join('  ')}]`;
  goalEl.textContent = active ? active.status() : 'Free exploration — press 1-' + def.minigames.length + ' to play a minigame';
  (composer ?? { render: () => renderer.render(world!.scene, camera) }).render();
}
requestAnimationFrame(frame);
showMenu(false);
const hash = location.hash.slice(1); const pre = scenes.find(s => s.id === hash); if (pre) { const c = document.querySelector<HTMLElement>(`.card[data-id="${pre.id}"]`); c?.scrollIntoView(); }
(window as any).__oneshotd = { scenes, startScene: (id: string) => startScene(scenes.find(s => s.id === id)!), startMinigame, state: () => ({ def, world, active }) };
