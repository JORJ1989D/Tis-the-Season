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
import { detectDevice, SILENT_WAV } from './device';
import { LightField } from './lights';
import { QUALITY, QUALITIES, stepDown } from './quality';
import { load, save, reset, totalStars, exportSave, importSave, type SaveData, type Quality } from './save';
import { Bursts } from './fx';
import { Tour } from './tour';
import { Cast, VIEW_LABEL } from './cast';
import { CHARACTERS, SHOWS, type Show } from './characters';
import { mulberry32 } from './rng';
import { ACHIEVEMENTS, newlyUnlocked } from './achievements';

const scenes = scenesJson as unknown as SceneDef[];
let data: SaveData = load();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const canvas = $<HTMLCanvasElement>('c'), menu = $('menu'), hud = $('hud'), topEl = $('top'), goalEl = $('goal'), hintEl = $('hint'), toastEl = $('toast'), overlay = $('overlay'), overlayBox = $('overlayBox');
const tbar = $('tbar'), arrow = $('arrow'), distEl = $('dist'), beatEl = $('beat'), fpsEl = $('fps'), chargeEl = $('charge'), mini = $<HTMLCanvasElement>('minimap'), mctx = mini.getContext('2d')!;
const device = detectDevice(navigator as unknown as { userAgent: string; platform?: string; maxTouchPoints?: number; standalone?: boolean }, matchMedia('(pointer: coarse)').matches, Math.min(innerWidth, innerHeight) * 1.8, matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches);
let mobile = device.isMobile;
try { (navigator as unknown as { audioSession?: { type: string } }).audioSession && ((navigator as unknown as { audioSession: { type: string } }).audioSession.type = 'playback'); } catch { /* optional API */ }

// ---- fatal error and WebGL support overlay ----
function fatal(msg: string) { overlay.classList.remove('hidden'); overlayBox.innerHTML = `<h2>Something went wrong</h2><p>${esc(msg)}</p><button onclick="location.reload()">Reload</button>`; }
addEventListener('error', e => fatal(String(e.message || 'Unknown error')));
addEventListener('unhandledrejection', e => fatal(String((e.reason && e.reason.message) || e.reason)));
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); }
catch { renderer = null as unknown as THREE.WebGLRenderer; overlay.classList.remove('hidden'); overlayBox.innerHTML = '<h2>WebGL is not available</h2><p>This game needs WebGL2. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration enabled.</p>'; }

if (renderer) { canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); paused = true; overlay.classList.remove('hidden'); overlayBox.innerHTML = '<h2>Graphics paused</h2><p>Your device paused the graphics. They will come back in a moment.</p>'; }); canvas.addEventListener('webglcontextrestored', () => { overlay.classList.add('hidden'); if (def) startScene(def); else showMenu(false); }); }
const camera = new THREE.PerspectiveCamera(data.settings.fov, 1, 0.1, 900);
const player = new Player(camera, canvas); const music = new Music(); music.volume = data.settings.volume;
let world: World | null = null, def: SceneDef | null = null, composer: EffectComposer | null = null, bloom: UnrealBloomPass | null = null;
let chShow: Show = 'rudolph'; const cast = new Cast(); let castRand = mulberry32(7); let bursts: Bursts | null = null; let tour: Tour | null = null; const tourUi = $('tourui'); let active: Minigame | null = null, finaleUntil = 0, paused = true, quality: Quality = data.settings.quality, giftsRound: Set<number> = new Set(), wantShot = false;

function applySettings() {
  const s = data.settings; mobile = s.mobile === 'on' || (s.mobile === 'auto' && device.isMobile); document.body.classList.toggle('mobile', mobile); document.body.classList.toggle('touch', mobile); LightField.perFrame = mobile ? 12000 : 30000; player.sensitivity = s.sensitivity; player.invertY = s.invertY; player.reducedMotion = s.reducedMotion; camera.fov = s.fov; camera.updateProjectionMatrix();
  music.setVolume(s.volume); document.body.classList.toggle('big', s.bigText); fpsEl.style.display = s.showFps ? 'block' : 'none'; quality = s.quality; resize();
}
function resize() {
  if (!renderer) return; const cfgQ = QUALITY[quality]; const base = Math.min(devicePixelRatio, cfgQ.pixelRatio); const pr = quality === 'ultra' ? Math.max(1.25, base) : quality === 'supercomputer' ? Math.min(3, Math.max(2, devicePixelRatio) * 1.25) : base;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); composer?.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
renderer && (renderer.toneMapping = THREE.ACESFilmicToneMapping, renderer.toneMappingExposure = 1.05);

let toastTimer = 0;
function toast(s: string, ms = 1900) { toastEl.textContent = s; toastEl.style.opacity = '1'; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toastEl.style.opacity = '0'; toastEl.classList.remove('on'); }, ms); }
const sceneStars = (id: string) => Object.values(data.stars[id] ?? {}).reduce((a, b) => a + b, 0);
const sceneDone = (s: SceneDef) => s.minigames.every(m => (data.stars[s.id]?.[m] ?? 0) > 0);
const doneCount = () => scenes.filter(sceneDone).length;
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const timeScale = () => ({ easy: 1.5, normal: 1, hard: 0.75 }[data.settings.difficulty]);
function checkAchievements() { newlyUnlocked(data, scenes.length).forEach(a => toast(`🏆 ${a.name}: ${a.desc}`, 3500)); save(data); }

player.onStep = () => music.sfx('step');

// ---- scene lifecycle ----
function disposeWorld() { active?.dispose(); active = null; composer?.dispose(); composer = null; bloom = null; if (world) { world.dispose(); world.lights.dispose(); } world = null; }
function startScene(s: SceneDef, opts: { tour?: boolean } = {}) {
  if (!renderer) return; music.init(); music.ctx?.resume();
  overlay.classList.remove('hidden'); overlayBox.innerHTML = `<h2>Loading ${esc(s.name)}…</h2><p>${esc(s.place)}</p>`; menu.classList.add('hidden');
  setTimeout(() => {
    try {
      disposeWorld(); def = s; renderer.shadowMap.enabled = QUALITY[quality].shadowMap > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap; world = buildWorld(s, quality); bursts = new Bursts(world.scene); music.setTrack(s.carol, s.bpm);
      player.pos.copy(world.spawn); player.yaw = world.spawn.z > 0 ? 0 : Math.PI; player.pitch = -0.05;
      if (QUALITY[quality].bloom > 0) { composer = new EffectComposer(renderer); composer.addPass(new RenderPass(world.scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), QUALITY[quality].bloom, 0.6, 0.85); composer.addPass(bloom); composer.addPass(new OutputPass()); }
      giftsRound = new Set(data.giftsFound[s.id] ?? []); world.gifts.forEach((g, i) => { g.visible = !giftsRound.has(i); }); world.golden.visible = !data.goldenFound.includes(s.id);
      cast.npcs = []; cast.attach(world.scene, data.settings.avatar); castRand = mulberry32(s.seed + 5); cast.populate(world.scene, world.obstacles, world.size, Math.min(QUALITY[quality].npcs, mobile ? 6 : 99), castRand);
      resize(); overlay.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); void wakeLock();
      data.last = s.id; data.stats.visits[s.id] = (data.stats.visits[s.id] ?? 0) + 1; save(data); history.replaceState(null, '', '#' + s.id); document.title = `${s.name} – OneShotD`;
      if (opts.tour) beginTour(); else { toast(`${s.name} — ${s.place}`); if (!data.tutorialDone) tutorial(); }
      checkAchievements();
    } catch (e) { fatal(String((e as Error).message)); }
  }, 30);
}
function tutorial() {
  data.tutorialDone = true; save(data); const steps = mobile ? ['Left stick to move, drag the right side to look', 'Collect the floating gifts. Tap 🎮 to start a minigame', 'The arrow and minimap point to your objective. 🎥 starts an automated tour'] : ['WASD to walk, mouse to look, Shift to run, Space to jump', 'Collect the floating gifts. Press 1–' + (def?.minigames.length ?? 4) + ' to start a minigame', 'The arrow and minimap point to your objective. H shows all controls'];
  steps.forEach((t, i) => setTimeout(() => toast(t, 3500), 2500 + i * 4200));
}
function cycleView() { const v = cast.cycle(); toast(`📷 ${VIEW_LABEL[v]}${v === 'first' ? '' : ' · ' + (CHARACTERS.find(c => c.id === cast.avatarId)?.name ?? '')}`, 2200); }
function startMinigame(i: number) {
  if (!world || !def || !def.minigames[i]) return; active?.dispose(); const id = def.minigames[i];
  active = createMinigame(id, { world, player, scene: world.scene, camera, beatPos: () => music.position(performance.now() / 1000), toast, seed: def.seed, level: def.index, timeScale: timeScale(), burst: (p, c) => bursts?.burst(p, c), sfx: k => music.sfx(k) });
  active.best = data.best[`${def.id}:${id}`]; active.start(); toast(`${active.title}: ${MINIGAME_INFO[id].blurb}`, 3200);
}
function finishMinigame() {
  if (!active || !def) return; const s = def, m = active; const key = `${s.id}:${m.id}`; const prev = data.stars[s.id]?.[m.id] ?? 0; (data.stars[s.id] ??= {})[m.id] = Math.max(prev, m.stars);
  if (m.stars > 0) { data.stats.minigamesWon++; if (!m.failed && (data.best[key] === undefined || m.elapsed < data.best[key])) { if (data.best[key] !== undefined) toast(`New best time ${fmt(m.elapsed)}!`); data.best[key] = m.elapsed; } }
  m.dispose(); active = null; const was = m.stars;
  if (was > 0 && sceneDone(s)) { finaleUntil = performance.now() + 25000; toast(`${s.name} complete! Grand finale light show!`, 4000); music.sfx('win'); }
  checkAchievements();
}
function beginTour() {
  if (!world || !def) return; active?.dispose(); active = null; const look = camera.position.clone().add(player.dir().multiplyScalar(10));
  tour = new Tour(world, def, camera.position.clone(), look); hud.classList.add('hidden'); tourUi.classList.remove('hidden'); chargeEl.style.display = 'none'; downAt = 0;
  tour.onStop = (s, i, n) => { $('tourProg').textContent = `Stop ${i + 1} of ${n}`; $('tourTitle').textContent = s.title; $('tourText').textContent = s.text; const cap = tourUi.querySelector('.cap') as HTMLElement; cap.style.animation = 'none'; void cap.offsetWidth; cap.style.animation = ''; };
  tour.go(0);
}
function endTour(finished: boolean) { if (!tour) return; tour = null; tourUi.classList.add('hidden'); hud.classList.remove('hidden'); if (finished) toast('Tour complete! Explore freely, or press 1-' + (def?.minigames.length ?? 4) + ' for minigames.', 3500); }
$('tourExit').onclick = () => endTour(false); $('tourNext').onclick = () => tour?.next(); $('tourPrev').onclick = () => tour?.prev(); $('tTour').addEventListener('pointerdown', () => (tour ? endTour(false) : beginTour()));
function takePhoto() { wantShot = true; }

// ---- input ----
let downAt = 0;
function chargeStart() { downAt = performance.now(); chargeEl.style.display = 'block'; }
function chargeRelease() { if (!downAt) return; const power = Math.min(1.6, (performance.now() - downAt) / 700 + 0.4); downAt = 0; chargeEl.style.display = 'none'; if (active?.id === 'snowball-targets') data.stats.throws++; active?.click?.(power); }
addEventListener('mousedown', e => { if (mobile || paused || !world || e.target !== canvas) return; if (!player.locked) { player.lock(); return; } chargeStart(); });
addEventListener('mouseup', () => { if (mobile || paused || !world) return; chargeRelease(); });
addEventListener('keydown', e => {
  if (e.code === 'KeyM') { toast(music.toggleMute() ? '🔇 Muted' : '🔊 Sound on'); return; }
  if (e.code === 'F3') { e.preventDefault(); data.settings.showFps = !data.settings.showFps; applySettings(); save(data); return; }
  if (!world || paused) return;
  if (tour) { if (e.code === 'KeyT' || e.code === 'KeyQ') endTour(false); else if (e.code === 'ArrowRight' || e.code === 'KeyN') tour.next(); else if (e.code === 'ArrowLeft' || e.code === 'KeyB') tour.prev(); return; }
  if (e.code === 'KeyV') { cycleView(); return; }
  if (e.code === 'KeyT') { beginTour(); return; }
  if (e.code === 'Space') { e.preventDefault(); active?.press?.('Space'); }
  if (e.code.startsWith('Digit')) { const n = Number(e.code.slice(5)); if (n === 0) { active?.dispose(); active = null; toast('Free exploration'); } else startMinigame(n - 1); }
  if (e.code === 'KeyR' && active) { const idx = def!.minigames.indexOf(active.id); startMinigame(idx); }
  if (e.code === 'KeyF') takePhoto();
  if (e.code === 'KeyH') help();
  if (e.code === 'KeyP') showMenu(true);
});
function help() { overlay.classList.remove('hidden'); overlayBox.innerHTML = mobile ? `<h2>Touch controls</h2><div class="sheet"><p>Left stick: move (push to the edge to run)<br/>Drag the right side of the screen: look around<br/>Act: throw (hold to charge), photograph, or hit the beat<br/>Jump and Run buttons · 👁 first person, third person or drone view · 🎮 pick a minigame · 🎥 automated tour · 📷 photo · ↻ retry · ☰ menu<br/>Tip: add this page to your Home Screen for full screen</p></div><button id="closeHelp">Done</button>` : `<h2>Controls</h2><div class="sheet"><p>WASD / arrows move · Shift run · Space jump · Mouse look<br/>1–5 start minigame · 0 free roam · R restart minigame · T automated landmark tour (←/→ skip, T exits)<br/>Hold click to charge a snowball · F photo (saved as PNG) · M mute · F3 fps · P menu<br/>Gamepad: sticks move/look · A jump · B run · RT act<br/>Touch: left stick, drag right side to look, Jump/Act buttons</p></div><button id="closeHelp">Done</button>`; $('closeHelp').onclick = () => overlay.classList.add('hidden'); }
document.addEventListener('pointerlockchange', () => { if (!player.locked && world && !paused && !mobile) { endTour(false); showMenu(true); } });
addEventListener('blur', () => { if (world && !paused && !mobile) showMenu(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (world && !paused) { showMenu(true); } save(data); } else { wakeLock(); } });
addEventListener('pagehide', () => save(data));
// touch controls (installed always; they only fire on touch input, and the buttons only show in mobile mode)
{
  const stick = $('stick'), knob = stick.querySelector('i') as HTMLElement; let sid = -1, lid = -1, lx = 0, ly = 0, sx = 0, sy = 0, st = 0, moved = 0;
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; try { stick.setPointerCapture(sid); } catch { /* synthetic or inactive pointer */ } move(e); });
  const move = (e: PointerEvent) => { const r = stick.getBoundingClientRect(); const cx = r.width / 2; const x = (e.clientX - r.left - cx) / cx, y = (e.clientY - r.top - cx) / cx; const l = Math.hypot(x, y) || 1; const k = Math.min(1, l); player.touchMove = { x: x / l * k, y: y / l * k }; knob.style.transform = `translate(${x / l * k * 38}px,${y / l * k * 38}px)`; if (k > 0.85) player.keys.add('ShiftLeft'); else if (!runOn) player.keys.delete('ShiftLeft'); };
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
  const endStick = (e: PointerEvent) => { if (e.pointerId !== sid) return; sid = -1; player.touchMove = { x: 0, y: 0 }; knob.style.transform = ''; if (!runOn) player.keys.delete('ShiftLeft'); }; stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
  let runOn = false; const tRun = $('tRun'); tRun.addEventListener('pointerdown', () => { runOn = !runOn; tRun.classList.toggle('on', runOn); if (runOn) player.keys.add('ShiftLeft'); else player.keys.delete('ShiftLeft'); });
  // drag anywhere on the view to look; a short tap acts (throw, photograph, beat)
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || lid >= 0 || paused) return; lid = e.pointerId; lx = sx = e.clientX; ly = sy = e.clientY; st = performance.now(); moved = 0; });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); player.look((e.clientX - lx) * 1.5, (e.clientY - ly) * 1.5); lx = e.clientX; ly = e.clientY; });
  const endLook = (e: PointerEvent) => { if (e.pointerId !== lid) return; lid = -1; if (e.type === 'pointerup' && !tour && world && performance.now() - st < 220 && moved < 12) { active?.press?.('Space'); if (active?.id === 'snowball-targets') data.stats.throws++; active?.click?.(1); } };
  canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);
  const hold = (id: string, down: () => void, up: () => void) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ } b.classList.add('on'); down(); }); const end = () => { b.classList.remove('on'); up(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); };
  hold('tJump', () => player.keys.add('Space'), () => player.keys.delete('Space'));
  hold('tAct', () => { active?.press?.('Space'); chargeStart(); }, () => chargeRelease());
  const tap = (id: string, f: () => void) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); f(); });
  tap('tView', () => cycleView()); tap('tMenu', () => showMenu(true)); tap('tPhoto', () => takePhoto()); tap('tRetry', () => { if (active && def) startMinigame(def.minigames.indexOf(active.id)); }); tap('tGames', () => openSheet());
  document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('gesturechange', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', e => { if (mobile) e.preventDefault(); });
}
/** iOS-style action sheet for picking a minigame without a keyboard. */
function openSheet() {
  if (!def || !world) return; const sheet = $('sheet'), scrim = $('scrim');
  const bn = document.getElementById('banner'); if (bn) bn.style.display = 'none'; const close = () => { sheet.classList.add('hidden'); scrim.classList.add('hidden'); };
  sheet.innerHTML = `<div class="grp"><div class="ttl">Minigames in ${esc(def.name)}</div>${def.minigames.map((g, i) => `<button data-i="${i}">${MINIGAME_INFO[g].title}${(data.stars[def!.id]?.[g] ?? 0) ? ' ✔' : ''}</button>`).join('')}<button data-i="-1">Free exploration</button></div><div class="grp cancel"><button data-i="x">Cancel</button></div>`;
  sheet.classList.remove('hidden'); scrim.classList.remove('hidden'); scrim.onclick = close;
  sheet.querySelectorAll<HTMLElement>('button').forEach(b => (b.onclick = () => { const v = b.dataset.i!; close(); if (v === 'x') return; if (v === '-1') { active?.dispose(); active = null; toast('Free exploration'); } else startMinigame(Number(v)); }));
}
function banner(text: string, id: string) { if (sessionStorage.getItem(id)) return; const b = $('banner'); $('bannerText').textContent = text; b.style.display = 'flex'; $('bannerX').onclick = () => { b.style.display = 'none'; sessionStorage.setItem(id, '1'); }; }
let wl: { release(): Promise<void> } | null = null;
async function wakeLock() { try { const nv = navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }; if (nv.wakeLock && !wl) { wl = await nv.wakeLock.request('screen'); (wl as unknown as EventTarget).addEventListener?.('release', () => { wl = null; }); } } catch { wl = null; } }
function unlockIOSAudio() { try { const a = new Audio(SILENT_WAV); a.loop = true; a.setAttribute('playsinline', ''); void a.play().catch(() => {}); } catch { /* optional */ } } // lets WebAudio play with the iPhone silent switch on
for (const ev of ['orientationchange']) addEventListener(ev, () => setTimeout(resize, 250)); window.visualViewport?.addEventListener('resize', () => resize());

// ---- menu ----
const EMOJI: Record<string, string> = { farm: '🚜', tree: '🎄', street: '🏘️', market: '🛍️', garden: '🌲', zoo: '🦌', drive: '🚗', tower: '🗼', village: '🏡', square: '⛲', water: '⛵', castle: '🏰' };
function showMenu(resume: boolean) {
  endTour(false); paused = true; downAt = 0; chargeEl.style.display = 'none'; hud.classList.add('hidden'); overlay.classList.add('hidden'); menu.classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock();
  const regions = ['All', ...Array.from(new Set(scenes.map(s => s.region)))]; let region = 'All', q = '', status = 'all', sort = 'tour';
  const S = data.settings; const hue = { warm: '#ff9f0a', cool: '#0a84ff', multi: '#bf5af2' };
  const sel = (opts: string[], cur: string) => opts.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('');
  const sw = (id: string, label: string, on: boolean) => `<div class="row"><span class="lab">${label}</span><input class="ios" id="${id}" type="checkbox" ${on ? 'checked' : ''} aria-label="${label}"/></div>`;
  const rowSel = (id: string, label: string, opts: string[], cur: string) => `<div class="row"><span class="lab">${label}</span><select id="${id}" aria-label="${label}">${sel(opts, cur)}</select></div>`;
  const rowRange = (id: string, label: string, min: number, max: number, step: number, v: number) => `<div class="row"><span class="lab">${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"/></div>`;
  menu.innerHTML = `<div class="nav"><div class="status"><span>OneShotD</span><span id="clock"></span></div><h1>Light Tours</h1><div class="sub" id="summary"></div><div class="prog"><i id="progBar"></i></div></div>
  <div class="wrap">
  <div class="btnrow">${resume && def ? '<button id="resume">Resume</button><button class="sec" id="tourHere">Tour this display</button>' : ''}${data.last && scenes.find(s => s.id === data.last) ? '<button class="sec" id="cont">Continue last tour</button>' : ''}<button class="sec" id="rand">Random display</button></div>
  <div class="search"><span style="color:var(--t3)">⌕</span><input id="q" placeholder="Search" aria-label="Search displays"/></div>
  <div class="seg" id="seg">${['all', 'incomplete', 'complete', 'favorites'].map(s => `<button data-st="${s}" class="${s === 'all' ? 'on' : ''}">${s === 'incomplete' ? 'To do' : s === 'complete' ? 'Done' : s === 'favorites' ? 'Favorites' : 'All'}</button>`).join('')}</div>
  <div class="group"><div class="row"><span class="lab">Region</span><select id="reg" aria-label="Region">${sel(regions, region)}</select></div><div class="row"><span class="lab">Sort by</span><select id="so" aria-label="Sort">${sel(['tour', 'name', 'stars', 'country'], sort)}</select></div></div>
  <div class="hdr">Displays</div><div class="group" id="grid" role="list"></div>
  <div class="hdr">Your character</div><div class="group"><div class="row"><span class="lab">Show</span><select id="chshow" aria-label="Character show">${(Object.keys(SHOWS) as Show[]).map(k => `<option value="${k}" ${k === chShow ? 'selected' : ''}>${SHOWS[k]}</option>`).join('')}</select></div></div><div class="group" id="chars" role="list"></div><div class="rs" style="padding:6px 16px">Press V (or the 👁 button) to switch between first person, third person and drone view.</div>
  <div class="hdr">Settings</div><div class="group">
   <div class="row"><span class="lab">Graphics mode</span><select id="qual" aria-label="Graphics mode">${QUALITIES.map(q => `<option value="${q}" ${q === S.quality ? 'selected' : ''}>${QUALITY[q].label}</option>`).join('')}</select></div>${rowSel('dif', 'Difficulty', ['easy', 'normal', 'hard'], S.difficulty)}
   ${rowRange('vol', 'Volume', 0, 1, 0.05, S.volume)}${rowRange('sens', 'Look sensitivity', 0.3, 2.5, 0.1, S.sensitivity)}${rowRange('fov', 'Field of view', 55, 100, 1, S.fov)}
   ${rowSel('mob', 'Mobile mode (touch controls)', ['auto', 'on', 'off'], S.mobile)}${sw('inv', 'Invert Y', S.invertY)}${sw('rm', 'Reduce motion', S.reducedMotion)}${sw('big', 'Larger text', S.bigText)}${sw('fps', 'Show FPS', S.showFps)}${sw('ada', 'Auto-lower quality if slow', S.adaptive)}</div>
  <div class="hdr">Controls</div><div class="group"><div class="row"><span class="rs" style="white-space:normal">WASD move · Shift run · Space jump · Mouse look · V camera view · 1-5 minigames · 0 free roam · R retry · F photo · T automated tour · H help · M mute · P menu</span></div></div>
  <div class="hdr">Achievements</div><div class="group" id="ach"></div>
  <div class="hdr">Stats</div><div class="group" id="stats"></div>
  <div class="hdr">Save data</div><div class="btnrow"><button class="sec" id="exp">Copy save code</button><button class="sec" id="imp">Import save code</button><button class="danger" id="rst">Reset progress</button></div><textarea id="code" class="hidden" rows="3"></textarea></div>`;
  const clock = () => { const d = new Date(); $('clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }; clock();
  const grid = $('grid');
  const renderGrid = () => {
    let list = scenes.filter(s => (region === 'All' || s.region === region) && (s.name + ' ' + s.place + ' ' + s.country).toLowerCase().includes(q.toLowerCase()) && (status === 'all' || (status === 'complete' ? sceneDone(s) : status === 'incomplete' ? !sceneDone(s) : data.favorites.includes(s.id))));
    if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name)); else if (sort === 'stars') list = [...list].sort((a, b) => sceneStars(b.id) - sceneStars(a.id)); else if (sort === 'country') list = [...list].sort((a, b) => a.country.localeCompare(b.country));
    grid.innerHTML = list.map(s => `<div class="row" role="listitem" tabindex="0" data-id="${s.id}" title="${esc(s.description)}"><div class="ico" style="background:${hue[s.palette]}">${EMOJI[s.archetype] ?? '🎄'}</div><div class="rt"><div class="rn">${s.index}. ${esc(s.name)}</div><div class="rs">${esc(s.place)}, ${esc(s.country)} · lvl ${s.difficulty}</div><div class="rs">${sceneDone(s) ? '✔ Complete · ' : ''}★ ${sceneStars(s.id)}/${s.minigames.length * 3} · 🎁 ${(data.giftsFound[s.id] ?? []).length}/20${data.goldenFound.includes(s.id) ? ' 🌟' : ''} · ${s.minigames.length} minigames</div></div><button class="tourbtn" data-tour="${s.id}">Tour</button><button class="fav" data-fav="${s.id}" aria-label="Favorite">${data.favorites.includes(s.id) ? '★' : '☆'}</button><span class="chev">›</span></div>`).join('') || '<div class="row"><span class="rs">No displays match.</span></div>';
    grid.querySelectorAll<HTMLElement>('.row').forEach(c => { const go = () => startScene(scenes.find(s => s.id === c.dataset.id)!); c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter') go(); }; });
    grid.querySelectorAll<HTMLElement>('.tourbtn').forEach(b => (b.onclick = e => { e.stopPropagation(); startScene(scenes.find(s => s.id === b.dataset.tour)!, { tour: true }); }));
    grid.querySelectorAll<HTMLElement>('.fav').forEach(b => (b.onclick = e => { e.stopPropagation(); const id = b.dataset.fav!; data.favorites = data.favorites.includes(id) ? data.favorites.filter(x => x !== id) : [...data.favorites, id]; save(data); renderGrid(); }));
    const regs = regions.slice(1).map(r => `${r} ${scenes.filter(s => s.region === r && sceneDone(s)).length}/${scenes.filter(s => s.region === r).length}`).join(' · ');
    $('summary').textContent = `${scenes.length} displays · ★ ${totalStars(data)} · ${doneCount()} complete · ${regs}`; ($('progBar') as HTMLElement).style.width = `${doneCount() / scenes.length * 100}%`;
    $('ach').innerHTML = ACHIEVEMENTS.map(a => `<div class="row" style="cursor:default"><span class="ico" style="width:32px;height:32px;font-size:20px">${data.achievements.includes(a.id) ? '🏆' : '🔒'}</span><div class="rt"><div class="rn" style="font-size:16px">${a.name}</div><div class="rs">${a.desc}</div></div></div>`).join('');
    $('stats').innerHTML = [['Play time', fmt(data.stats.playSeconds)], ['Minigames won', data.stats.minigamesWon], ['Gifts found', data.stats.gifts], ['Golden gifts', data.stats.golden], ['Displays visited', Object.keys(data.stats.visits).length]].map(([k, v]) => `<div class="row" style="cursor:default"><span class="lab">${k}</span><span class="val">${v}</span></div>`).join('');
  };
  renderGrid();
  const chars = $('chars'); const renderChars = () => {
    chars.innerHTML = CHARACTERS.filter(c => c.show === chShow).map(c => `<div class="row" role="listitem" tabindex="0" data-ch="${c.id}"><div class="ico" style="background:#2c2c2e">${c.id === data.settings.avatar ? '✅' : '🎭'}</div><div class="rt"><div class="rn">${esc(c.name)}</div><div class="rs">${esc(c.about)}</div></div></div>`).join('');
    chars.querySelectorAll<HTMLElement>('[data-ch]').forEach(r => { const pick = () => { data.settings.avatar = r.dataset.ch!; save(data); if (world) cast.setAvatar(data.settings.avatar); toast(`You are now ${CHARACTERS.find(c => c.id === data.settings.avatar)!.name}`, 2500); renderChars(); }; r.onclick = pick; r.onkeydown = e => { if ((e as KeyboardEvent).key === 'Enter') pick(); }; });
  }; renderChars(); $('chshow').addEventListener('change', e => { chShow = (e.target as HTMLSelectElement).value as Show; renderChars(); });
  const on = (id: string, ev: string, f: (e: Event) => void) => ($(id) as HTMLElement).addEventListener(ev, f);
  const v = (e: Event) => (e.target as HTMLInputElement).value; const ck = (e: Event) => (e.target as HTMLInputElement).checked; const sv = () => { save(data); applySettings(); };
  on('q', 'input', e => { q = v(e); renderGrid(); }); on('reg', 'change', e => { region = v(e); renderGrid(); }); on('so', 'change', e => { sort = v(e); renderGrid(); });
  menu.querySelectorAll<HTMLElement>('#seg button').forEach(b => (b.onclick = () => { status = b.dataset.st!; menu.querySelectorAll('#seg button').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); }));
  on('qual', 'change', e => { S.quality = v(e) as Quality; sv(); }); on('dif', 'change', e => { S.difficulty = v(e) as 'easy'; sv(); }); on('vol', 'input', e => { S.volume = Number(v(e)); sv(); }); on('sens', 'input', e => { S.sensitivity = Number(v(e)); sv(); }); on('fov', 'input', e => { S.fov = Number(v(e)); sv(); });
  on('mob', 'change', e => { S.mobile = v(e) as 'auto'; sv(); }); on('inv', 'change', e => { S.invertY = ck(e); sv(); }); on('rm', 'change', e => { S.reducedMotion = ck(e); sv(); }); on('big', 'change', e => { S.bigText = ck(e); sv(); }); on('fps', 'change', e => { S.showFps = ck(e); sv(); }); on('ada', 'change', e => { S.adaptive = ck(e); sv(); });
  document.getElementById('resume')?.addEventListener('click', () => { menu.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); });
  document.getElementById('tourHere')?.addEventListener('click', () => { menu.classList.add('hidden'); paused = false; player.lock(); beginTour(); });
  document.getElementById('cont')?.addEventListener('click', () => startScene(scenes.find(s => s.id === data.last)!));
  on('rand', 'click', () => startScene(scenes[Math.floor(Math.random() * scenes.length)]));
  const code = $<HTMLTextAreaElement>('code');
  on('exp', 'click', () => { code.classList.remove('hidden'); code.value = exportSave(data); code.select(); navigator.clipboard?.writeText(code.value).catch(() => {}); });
  on('imp', 'click', () => { if (code.classList.contains('hidden') || !code.value.trim()) { code.classList.remove('hidden'); code.value = ''; code.placeholder = 'Paste a save code here, then tap Import again'; return; } const d = importSave(code.value); if (d) { data = d; save(data); applySettings(); showMenu(resume); } else code.placeholder = 'That code is not valid.'; });
  on('rst', 'click', () => { if (confirm('Reset ALL progress? This cannot be undone.')) { data = reset(); applySettings(); showMenu(false); } });
}

// ---- HUD helpers ----
function drawMinimap(targets: THREE.Vector3[]) {
  const W = 300, C = 150, scale = C / 60; mctx.clearRect(0, 0, W, W); mctx.save(); mctx.beginPath(); mctx.rect(2, 2, W - 4, W - 4); mctx.clip(); mctx.fillStyle = '#0b1a30'; mctx.fillRect(0, 0, W, W);
  const px = player.pos.x, pz = player.pos.z; const proj = (x: number, z: number) => { const dx = x - px, dz = z - pz; const d = Math.hypot(dx, dz); const rel = Math.atan2(dx, -dz) + player.yaw; return [C + Math.sin(rel) * d * scale, C - Math.cos(rel) * d * scale]; };
  mctx.fillStyle = '#4a5a7a'; for (const o of world!.obstacles) { const [x, y] = proj(o.x, o.z); if (Math.abs(x - C) > 180 || Math.abs(y - C) > 180) continue; const rr = Math.max(3, Math.max(o.hw, o.hd) * scale); mctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  mctx.fillStyle = '#ff7eb6'; world!.gifts.forEach(g => { if (!g.visible) return; const [x, y] = proj(g.position.x, g.position.z); mctx.fillRect(x - 3, y - 3, 6, 6); });
  if (world!.golden.visible) { const [x, y] = proj(world!.golden.position.x, world!.golden.position.z); mctx.fillStyle = '#ffd700'; mctx.fillRect(x - 5, y - 5, 10, 10); }
  mctx.fillStyle = '#0a84ff'; targets.forEach(t => { let [x, y] = proj(t.x, t.z); const dx = x - C, dy = y - C, d = Math.hypot(dx, dy); if (d > C - 12) { const k = (C - 12) / Math.max(Math.abs(dx), Math.abs(dy)); x = C + dx * k; y = C + dy * k; } mctx.fillRect(x - 7, y - 7, 14, 14); });
  mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(C, C - 10); mctx.lineTo(C + 7, C + 8); mctx.lineTo(C - 7, C + 8); mctx.closePath(); mctx.fill(); mctx.restore();
}

// ---- main loop ----
let santaCool = 0; let last = performance.now(), time = 0, fpsAcc = 0, fpsN = 0, slowFor = 0, saveTimer = 0;
function frame(now: number) {
  requestAnimationFrame(frame); const rawDt = (now - last) / 1000; const dt = Math.min(0.05, rawDt); last = now;
  if (!renderer || !world || !def) return; time += dt; fpsAcc += rawDt; fpsN++;
  if (fpsAcc > 0.5) { const fps = fpsN / fpsAcc; if (data.settings.showFps) fpsEl.textContent = `${fps.toFixed(0)} fps · ${world.lights.count} lights · ${quality}`;
    if (!paused && data.settings.adaptive && fps < 28) slowFor += fpsAcc; else slowFor = 0;
    if (slowFor > 4 && quality !== 'potato') { quality = stepDown(quality); data.settings.quality = quality; save(data); slowFor = 0; const qc = QUALITY[quality]; if (qc.bloom === 0) { composer?.dispose(); composer = null; bloom = null; } if (qc.shadowMap === 0 && world) world.sun.castShadow = false; resize(); toast(`Performance: lowered to ${qc.label}. Re-enter the display for the full change.`, 3500); }
    fpsAcc = 0; fpsN = 0; }
  if (!paused) {
    const fp = tour ? tour.look : player.pos; if (world.sun.castShadow) { world.sun.position.set(fp.x - 50, 110, fp.z + 40); world.sun.target.position.set(fp.x, 0, fp.z); }
    if (tour) { tour.update(dt); tour.apply(camera); if (tour.done) endTour(true); } else player.update(dt, world.obstacles, world.size);
    cast.suppress = !!tour; cast.update(dt, time, player, camera, world.obstacles, world.size, castRand); music.tick(); world.update(time); if (world.santa && !tour) { santaCool -= dt; if (santaCool <= 0 && Math.hypot(player.pos.x - world.santa.x, player.pos.z - world.santa.z) < 4.5) { santaCool = 25; toast('🎅 Santa Kermit: “Merry Christmas! Have a candy cane!” 🍬', 3500); music.sfx('pickup'); } } bursts?.update(dt); data.stats.playSeconds += dt; saveTimer += dt; if (saveTimer > 20) { saveTimer = 0; save(data); }
    if (!tour) {
    const fov = data.settings.fov + (player.sprinting && player.speed > 0 && !data.settings.reducedMotion ? 6 : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix();
    const pad = player.gamepad(); if (pad.a && !(window as any).__padA) { active?.press?.('Space'); active?.click?.(1); } (window as any).__padA = pad.a;
    // passive gifts
    world.gifts.forEach((g, i) => { if (g.visible && Math.hypot(g.position.x - player.pos.x, g.position.z - player.pos.z) < 1.7) { g.visible = false; bursts?.burst(g.position, 0xff7eb6); giftsRound.add(i); data.giftsFound[def!.id] = [...giftsRound]; data.stats.gifts++; music.sfx('pickup'); toast(`🎁 Gift ${giftsRound.size}/20`); if (giftsRound.size === 20) toast('All gifts found here! Look for the golden one 🌟', 3500); checkAchievements(); } });
    if (world.golden.visible && Math.hypot(world.golden.position.x - player.pos.x, world.golden.position.z - player.pos.z) < 2.2) { world.golden.visible = false; bursts?.burst(world.golden.position, 0xffd700, 60); data.goldenFound.push(def.id); data.stats.golden++; music.sfx('win'); toast('🌟 Golden gift found!', 3000); checkAchievements(); }
    if (active) { active.update(dt); if (active.done) finishMinigame(); }
    }
    chargeEl.firstElementChild && ((chargeEl.firstElementChild as HTMLElement).style.width = downAt ? `${Math.min(100, (performance.now() - downAt) / 7)}%` : '0');
  }
  if (wantShot) { wantShot = false; (composer ?? { render: () => renderer.render(world!.scene, camera) }).render(); canvas.toBlob(b => { if (!b) return; const file = new File([b], `oneshotd-${def!.id}.png`, { type: 'image/png' }); const nv = navigator as unknown as { canShare?: (d: unknown) => boolean; share?: (d: unknown) => Promise<void> }; if (mobile && nv.canShare?.({ files: [file] })) { void nv.share!({ files: [file], title: 'OneShotD' }).catch(() => {}); data.stats.photos++; checkAchievements(); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `oneshotd-${def!.id}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); data.stats.photos++; toast('📸 Photo saved'); checkAchievements(); }); }
  const finale = now < finaleUntil; const flash = data.settings.reducedMotion ? 0 : Math.sin(time * 8) * 0.3;
  world.lights.update(time, music.position(time), finale ? 1.5 + flash : 1); if (bloom) bloom.strength = finale ? QUALITY[quality].bloom * 1.5 : QUALITY[quality].bloom;
  const targets = active?.targetPositions() ?? [];
  topEl.textContent = mobile ? `${def.name} · ★ ${sceneStars(def.id)}/${def.minigames.length * 3} · 🎁 ${giftsRound.size}/20` : `${def.name} · ★ ${sceneStars(def.id)}/${def.minigames.length * 3} · 🎁 ${giftsRound.size}/20 · [${def.minigames.map((m, i) => `${i + 1}:${MINIGAME_INFO[m].title}${(data.stars[def!.id]?.[m] ?? 0) ? ' ✔' : ''}`).join('  ')}]`;
  { const full = active ? active.status() + (active.best !== undefined ? ` · best ${fmt(active.best)}` : '') : 'Free exploration — press 1-' + def.minigames.length + ' to play a minigame · find gifts 🎁'; goalEl.textContent = mobile && active ? (() => { const p = full.split(' · '); return [p[0], p[1], p[p.length - 1]].filter((v, i, a) => v && a.indexOf(v) === i).join(' · '); })() : mobile ? 'Free roam · 🎮 picks a minigame' : full; }
  $('tRetry').classList.toggle('show', !!active); $('tAct').textContent = active?.id === 'light-sync' ? 'Beat' : active?.id === 'snowball-targets' ? 'Throw' : active?.id === 'photo-quest' ? 'Shoot' : 'Act';
  tbar.style.width = active && !active.done ? `${Math.max(0, active.timeLeft / active.totalTime) * 30}vw` : '0'; goalEl.style.color = active && active.timeLeft < 10 && !active.done ? '#ff8c8c' : '#fff'; hintEl.textContent = active ? active.hint : '';
  beatEl.style.display = active?.id === 'light-sync' ? 'block' : 'none'; if (active?.id === 'light-sync') { const p = (music.position(time) / 2) % 1; beatEl.style.transform = `scale(${1.8 - p * 0.8})`; beatEl.style.opacity = String(0.3 + p * 0.7); }
  if (targets.length && !paused) { let best = targets[0], bd = 1e9; for (const t of targets) { const d = Math.hypot(t.x - player.pos.x, t.z - player.pos.z); if (d < bd) { bd = d; best = t; } } const rel = (Math.atan2(best.x - player.pos.x, -(best.z - player.pos.z)) + player.yaw) * 180 / Math.PI; arrow.style.opacity = '1'; arrow.style.transform = `rotate(${rel}deg)`; distEl.textContent = `${bd.toFixed(0)} m`; } else { arrow.style.opacity = '0'; distEl.textContent = ''; }
  if (!paused && !tour) drawMinimap(targets);
  (composer ?? { render: () => renderer.render(world!.scene, camera) }).render();
}
if (renderer) requestAnimationFrame(frame);

// ---- title screen (gates audio on a user gesture) ----
if (device.isMobile && !data.mobileSetupDone) { data.settings.quality = 'medium'; data.mobileSetupDone = true; save(data); } // phones start on Medium; Ultra can crash a phone browser
applySettings();
let snowRun = false;
function titleSnow(on: boolean) {
  const c = $<HTMLCanvasElement>('snow'); c.classList.toggle('hidden', !on); if (!on) { snowRun = false; return; } if (snowRun) return; snowRun = true; c.width = innerWidth; c.height = innerHeight; const x = c.getContext('2d')!;
  const fl = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 3, s: 0.3 + Math.random() * 1.2, d: Math.random() * 6 }));
  const step = () => { if (!snowRun) return; x.clearRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; for (const f of fl) { f.y += f.s; f.x += Math.sin(f.d + f.y * 0.01) * 0.5; if (f.y > c.height) { f.y = -5; f.x = Math.random() * c.width; } x.globalAlpha = 0.4 + f.r / 6; x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283); x.fill(); } requestAnimationFrame(step); }; step();
}
function title() {
  titleSnow(true);
  overlay.classList.remove('hidden'); menu.classList.add('hidden'); const hash = location.hash.slice(1); const pre = scenes.find(s => s.id === hash) ?? (data.last ? undefined : scenes[0]);
  overlayBox.innerHTML = `<h1>🎄 OneShotD</h1><p>Christmas light tours · ${scenes.length} displays inspired by the real world</p><p style="font-size:14px">Best with headphones. Stylized recreations, not surveyed replicas.</p><button id="play">${pre ? 'Play: ' + esc(pre.name) : 'Continue'}</button>`;
  $('play').onclick = () => { titleSnow(false); music.init(); music.ctx?.resume(); if (device.isIOS) unlockIOSAudio(); if (mobile && !device.isIOS) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions).catch(() => {}); if (mobile && innerHeight > innerWidth) banner('Landscape gives the best view. Rotate your phone and turn off rotation lock.', 'rot'); if (device.isIOS && !device.isStandalone) setTimeout(() => banner('For full screen: tap Share, then Add to Home Screen.', 'a2hs'), 4000); overlay.classList.add('hidden'); if (pre) startScene(pre); else showMenu(false); };
}
if (renderer) title();
(window as any).__oneshotd = { scenes, startScene: (id: string, tourMode = false) => startScene(scenes.find(s => s.id === id)!, { tour: tourMode }), startMinigame, state: () => ({ def, world, active, player, paused }), cast };
