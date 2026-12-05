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
import { load, save, reset, defaults, totalStars, exportSave, importSave, type SaveData, type Quality } from './save';
import { Bursts } from './fx';
import { glowTexture } from './textures';
import { Tour, BLURB } from './tour';
import { DroneAuto, DroneFly } from './drone';
import { Cast, VIEW_LABEL } from './cast';
import { CHARACTERS, SHOWS, buildCharacter, type Show } from './characters';
import { mulberry32 } from './rng';
import { LOOKS, LOOK_DESC, GRADE, GradeShader, clayScene, type Look } from './cozy';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { ITEMS, CHAR_PRICE, DECOR_TYPES, DECOR_NAME, MAX_PLACED, owns, ownsChar, ownsDecor, buy, makeDecor, type DecorType } from './shop';
import { ABILITIES } from './abilities';
import { thumbOf, requestThumbs } from './thumbs';
import { makeQuests, type Quest } from './quests';
import { isFlagship, momentTriggered, type Moment } from './flagship';
import { HOWTO, howToText, TUTORIAL, pickObjective, CANDY, assistScale, type Objective } from './guide';
import { ACHIEVEMENTS, newlyUnlocked } from './achievements';

const scenes = scenesJson as unknown as SceneDef[];
let data: SaveData = load(); if (!ownsChar(data, data.settings.avatar)) data.owned.push(data.settings.avatar);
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
let gradePass: ShaderPass | null = null; let droneAuto: DroneAuto | null = null; const droneFly = new DroneFly(); let droneStarted = false;
let world: World | null = null, def: SceneDef | null = null, composer: EffectComposer | null = null, bloom: UnrealBloomPass | null = null;
let chShow: Show = 'rudolph'; const cast = new Cast(); let castRand = mulberry32(7); let bursts: Bursts | null = null; let tour: Tour | null = null; const tourUi = $('tourui'); let active: Minigame | null = null, finaleUntil = 0, paused = true, quality: Quality = data.settings.quality, giftsRound: Set<number> = new Set(), wantShot = false;

function applySettings() {
  const s = data.settings; mobile = s.mobile === 'on' || (s.mobile === 'auto' && device.isMobile); document.body.classList.toggle('mobile', mobile); document.body.classList.toggle('touch', mobile); LightField.perFrame = mobile ? 12000 : 30000; player.sensitivity = s.sensitivity; player.invertY = s.invertY; player.reducedMotion = s.reducedMotion; camera.fov = s.fov; camera.updateProjectionMatrix();
  music.setVolume(s.volume); document.body.classList.toggle('big', s.bigText); document.body.classList.toggle('bold', s.boldText); document.body.classList.toggle('notrans', s.reduceTransparency); document.body.classList.toggle('nomap', !s.showMinimap); document.body.classList.toggle('nocompass', !s.showCompass); document.body.classList.toggle('nocross', !s.crosshair); document.body.classList.toggle('calm', s.reducedMotion); document.documentElement.style.setProperty('--hud', String(s.hudScale)); fpsEl.style.display = s.showFps ? 'block' : 'none'; quality = s.quality; resize();
}
function applyLook() {
  const g = GRADE[data.settings.look]; document.body.classList.toggle('look-cozy', data.settings.look !== 'classic');
  if (gradePass) { const u = gradePass.uniforms; u.warm.value = g.warm; u.vig.value = g.vig; u.grain.value = data.settings.reducedMotion ? 0 : g.grain; u.poster.value = g.poster; u.sat.value = g.sat; }
}
function resize() {
  if (!renderer) return; const cfgQ = QUALITY[quality]; const base = Math.min(devicePixelRatio, cfgQ.pixelRatio); const pr = quality === 'ultra' ? Math.max(1.25, base) : quality === 'supercomputer' ? Math.min(3, Math.max(2, devicePixelRatio) * 1.25) : base;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); composer?.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
renderer && (renderer.toneMapping = THREE.ACESFilmicToneMapping, renderer.toneMappingExposure = 1.05);

let toastTimer = 0;
function toast(s: string, ms = 1900) { toastEl.innerHTML = `<span class="tn"><i>🎄</i> Tis the Season · now</span><span class="tm">${esc(s)}</span>`; toastEl.style.opacity = '1'; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toastEl.style.opacity = '0'; toastEl.classList.remove('on'); }, ms); }
const sceneStars = (id: string) => Object.values(data.stars[id] ?? {}).reduce((a, b) => a + b, 0);
const sceneDone = (s: SceneDef) => s.minigames.every(m => (data.stars[s.id]?.[m] ?? 0) > 0);
const doneCount = () => scenes.filter(sceneDone).length;
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const timeScale = () => ({ easy: 1.5, normal: 1, hard: 0.75 }[data.settings.difficulty]);
function checkAchievements() { newlyUnlocked(data, scenes.length).forEach(a => toast(`🏆 ${a.name}: ${a.desc}`, 3500)); save(data); }

player.onStep = () => music.sfx('step');

// ---- guidance: tutorial, objectives, how-to cards, rewards ----
let practice = false, santaDone = false, toured = false, viewChanges = 0, gamesStarted = 0, helpOpen = false, resumeOnAlert = false;
const failCount: Record<string, number> = {};
let tut: { step: number; x0: number; z0: number; yaw: number; yawAcc: number; gifts0: number; views0: number; games0: number } | null = null;
let objHtml = '', objTimer = 0, objTargets: THREE.Vector3[] = [], idleT = 0, nudgeCool = 30; const lastPos = new THREE.Vector3(); const objEl = () => $('obj');
const addCandy = (n: number) => { data.stats.candy += n; };
/** A dialog that pauses play and resumes it whichever button is pressed. */
function modal(title: string, msg: string, actions: { label: string; style?: 'destructive'; cb?: () => void }[]) {
  paused = true; resumeOnAlert = true; document.exitPointerLock?.();
  alertBox(title, msg, actions.map(a => ({ ...a, cb: () => { resumeOnAlert = false; paused = false; player.lock(); a.cb?.(); } })));
}
function startTutorial() {
  if (!def) return; data.tutorialDone = true; save(data);
  tut = { step: 0, x0: player.pos.x, z0: player.pos.z, yaw: player.yaw, yawAcc: 0, gifts0: data.stats.gifts, views0: viewChanges, games0: gamesStarted }; lastYawT = player.yaw;
}
let lastYawT = 0;
function tutorialTick() {
  if (!tut) return; const k = TUTORIAL[tut.step].key; tut.yawAcc += Math.abs(player.yaw - lastYawT); lastYawT = player.yaw; let ok = false;
  if (k === 'move') ok = Math.hypot(player.pos.x - tut.x0, player.pos.z - tut.z0) > 5; else if (k === 'look') ok = tut.yawAcc > 0.9; else if (k === 'gift') ok = data.stats.gifts > tut.gifts0; else if (k === 'view') ok = viewChanges > tut.views0; else ok = gamesStarted > tut.games0;
  if (!ok) return; music.sfx('pickup'); haptic(10); tut.step++; tut.yawAcc = 0;
  if (tut.step >= TUTORIAL.length) { tut = null; addCandy(CANDY.tutorial); save(data); toast(`🎓 Tutorial complete! +${CANDY.tutorial} 🍬`, 3500); }
}
function skipTutorial() { if (tut) { tut = null; toast('Tutorial skipped. Press H any time for help.', 2500); } }
function currentObjective(): Objective {
  const d = def!, w = world!; return pickObjective({ mobile, sceneName: d.name, hasSanta: !!w.santa, santaDone, games: d.minigames.map((id, index) => ({ id, title: MINIGAME_INFO[id].title, index, stars: data.stars[d.id]?.[id] ?? 0 })), giftsLeft: w.gifts.filter(g => g.visible).length, goldenLeft: w.golden.visible, toured, ...objExtras() });
}
/** Refreshes the objective card, its contextual sub-line, and the arrow targets. Runs a few times a second. */
function updateObjective() {
  const el = objEl(); const d = def!, w = world!; let label = 'OBJECTIVE', text = '', sub = '', pct = -1; objTargets = [];
  if (tour || paused) { el.style.display = 'none'; return; }
  const giftsVis = w.gifts.filter(g => g.visible).map(g => g.position);
  if (active) { if (!mobile) { el.style.display = 'none'; return; } label = (practice ? 'PRACTICE · ' : '') + active.title.toUpperCase(); text = active.hint; }
  else if (tut) { const st = TUTORIAL[tut.step]; label = `TUTORIAL ${tut.step + 1}/${TUTORIAL.length}`; text = st.text(mobile); pct = tut.step / TUTORIAL.length; sub = mobile ? '' : 'Press Enter to skip'; if (st.key === 'gift') objTargets = giftsVis; }
  else { const o = currentObjective(); text = o.text; objTargets = objectiveTargets(o.kind, giftsVis); if (o.kind === 'santa' && w.santa) objTargets = [new THREE.Vector3(w.santa.x, 0, w.santa.z)]; else if (o.kind === 'gift') objTargets = giftsVis; else if (o.kind === 'golden') objTargets = [w.golden.position];
    const sd = w.secret ? Math.hypot(w.secret.pos.x - player.pos.x, w.secret.pos.z - player.pos.z) : 1e9; const ab = ability();
    const P = player.pos; const near = (v: { x: number; z: number }) => Math.hypot(v.x - P.x, v.z - P.z);
    if (!data.secrets.includes(d.id) && !secretUsed && sd < 45) { sub = '🔔 You hear a faint hum nearby…'; if ((ab.light || ab.sight) && sd < 85) { objTargets = [w.secret.pos]; sub = '🔴 Your senses pick up a glowing switch nearby'; } } else if (w.santa && !santaDone && near(w.santa) < 16) sub = '🎅 Walk up to Santa to get a candy cane'; else if (w.golden.visible && near(w.golden.position) < 28) sub = '✨ The golden gift is very close'; else if (giftsVis.some(g => near(g) < 12)) sub = '🎁 A gift is just nearby';
    else { const lm = w.landmarks.find(l => l.kind !== 'intro' && near(l.pos) < 11); if (lm) sub = `📍 ${lm.label}`; } }
  const html = `<b>${esc(label)}</b><span>${esc(text)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}${pct >= 0 ? `<u style="width:${Math.round(pct * 100)}%"></u>` : ''}`;
  el.style.display = text ? 'block' : 'none'; if (html !== objHtml) { objHtml = html; el.innerHTML = html; }
  void d;
}
function showHowTo(i: number) {
  if (!def) return; const id = def.minigames[i]; gamesStarted++;
  modal(MINIGAME_INFO[id].title, howToText(id, mobile), [{ label: 'Practice (no stars)', cb: () => { markHow(id); startMinigame(i, { skipHow: true, practice: true }); } }, { label: 'Not now' }, { label: 'Start', cb: () => { markHow(id); startMinigame(i, { skipHow: true }); } }]);
}
const markHow = (id: string) => { if (!data.seenHow.includes(id)) { data.seenHow.push(id); save(data); } };

// ---- quests, secrets, moments, events and abilities ----
const ability = () => ABILITIES[(CHARACTERS.find(c => c.id === data.settings.avatar) ?? CHARACTERS[0]).show];
let noseLight: THREE.PointLight | null = null, quests: Quest[] = [], questCool = 0, secretUsed = false, bonus: { pos: THREE.Vector3; mesh: THREE.Group; until: number } | null = null, evT = 75, wishUntil = 0;
const qModels = new Map<string, { gm: THREE.Group; lost?: THREE.Group; lm?: THREE.Group }>(); const momentCool = new Map<Moment, number>();
function applyAbility() {
  const a = ability(); player.abilitySpeed = a.speed; player.jumpBase = 5.5 * a.jump; player.jumpV = player.jumpBase;
  if (!world) return; if (a.light && !noseLight) { noseLight = new THREE.PointLight(0xff3a3a, 70, 30, 1.6); world.scene.add(noseLight); } else if (!a.light && noseLight) { world.scene.remove(noseLight); noseLight = null; }
}
function gem(col: number, s = 1) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.35 * s), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }))); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); h.scale.setScalar(2.6 * s); g.add(h); return g; }
function setupQuests() {
  quests = []; qModels.clear(); if (!world || !def) return; const w = world;
  quests = makeQuests(def.id, def.seed, w.points, w.landmarks.map(l => ({ label: l.label, kind: l.kind, pos: l.pos })), CHARACTERS.map(c => ({ id: c.id, name: c.name })), w.spawn, data.quests[def.id] ?? []);
  for (const q of quests) { const rig = buildCharacter(q.giverId, 0.3); rig.group.position.set(q.x, 0, q.z); rig.group.rotation.y = Math.atan2(w.spawn.x - q.x, w.spawn.z - q.z); w.scene.add(rig.group); const gm = gem(0xffd34a); gm.position.set(q.x, rig.height + 1.1, q.z); gm.visible = q.state !== 'done'; w.scene.add(gm); w.obstacles.push({ x: q.x, z: q.z, hw: 0.6, hd: 0.6 }); qModels.set(q.id, { gm }); }
}
function activateQuest(q: Quest) {
  if (!world) return; q.state = 'active'; q.base = data.stats.gifts; const m = qModels.get(q.id); if (m) m.gm.visible = false;
  if (q.kind === 'find' && q.targetId && m) { const rig = buildCharacter(q.targetId, 0.3); rig.group.position.set(q.tx!, 0, q.tz!); rig.group.rotation.y = Math.random() * 6.28; world.scene.add(rig.group); const lm = gem(0x66ccff); lm.position.set(q.tx!, rig.height + 1.1, q.tz!); world.scene.add(lm); world.obstacles.push({ x: q.tx!, z: q.tz!, hw: 0.6, hd: 0.6 }); m.lost = rig.group; m.lm = lm; }
  toast(`📋 Request: ${q.title}`, 3500); music.sfx('pickup'); haptic(10);
}
function completeQuest(q: Quest) {
  if (!def || q.state === 'done') return; q.state = 'done'; (data.quests[def.id] ??= []).push(q.id); addCandy(CANDY.quest); const m = qModels.get(q.id); if (m) { m.gm.visible = false; if (m.lm) m.lm.visible = false; }
  bursts?.burst(new THREE.Vector3(q.x, 2, q.z), 0xffd34a, 50); music.sfx('win'); haptic(20); toast(`✅ ${q.title}: done! +${CANDY.quest} 🍬`, 3500); checkAchievements();
}
function photoQuestCheck() {
  const q = quests.find(x => x.state === 'active' && x.kind === 'photo'); if (!q || !world) return; const dx = q.lx! - player.pos.x, dz = q.lz! - player.pos.z, d = Math.hypot(dx, dz); const f = player.dir(); const h = Math.hypot(f.x, f.z) || 1;
  if (d < 55 && (dx / d) * (f.x / h) + (dz / d) * (f.z / h) > 0.8) completeQuest(q); else toast('Not quite: get closer and face the landmark', 2500);
}
function questTick(now: number, time: number) {
  for (const q of quests) { const m = qModels.get(q.id); if (m) { m.gm.position.y += Math.sin(time * 2.4 + q.x) * 0.004; m.gm.rotation.y = time; if (m.lm) m.lm.rotation.y = time; }
    if (q.state === 'idle' && !paused && !tour && !active && now > questCool && Math.hypot(player.pos.x - q.x, player.pos.z - q.z) < 3.6) { questCool = now + 25000; modal(q.giverName, q.ask, [{ label: 'Not now' }, { label: 'Accept', cb: () => activateQuest(q) }]); }
    else if (q.state === 'active') { if (q.kind === 'find' && Math.hypot(player.pos.x - q.tx!, player.pos.z - q.tz!) < 3.8) completeQuest(q); else if (q.kind === 'fetch' && data.stats.gifts - q.base >= q.need!) completeQuest(q); } }
}
function objExtras() {
  const w = world!, d = def!; const aq = quests.find(q => q.state === 'active'); const idle = quests.filter(q => q.state === 'idle').length; const mo = w.moments.find(m => (momentCool.get(m) ?? 0) < performance.now());
  return { bonus: bonus ? `✨ A sparkling gift appeared! ${Math.max(0, Math.ceil((bonus.until - performance.now()) / 1000))}s left` : undefined,
    quest: aq ? aq.title + (aq.kind === 'fetch' ? ` (${Math.min(aq.need!, data.stats.gifts - aq.base)}/${aq.need})` : '') : undefined,
    momentText: mo && !data.moments.includes(d.id) ? `Step into the glowing ring: ${mo.title}` : undefined,
    helper: idle ? `Help a character: walk up to the golden gem ◆ (${idle} waiting)` : undefined, secretLeft: !data.secrets.includes(d.id) };
}
function objectiveTargets(kind: string, giftsVis: THREE.Vector3[]): THREE.Vector3[] {
  const w = world!; if (kind === 'bonus' && bonus) return [bonus.pos]; if (kind === 'moment') return w.moments.map(m => new THREE.Vector3(m.x, 0, m.z)); if (kind === 'helper') return quests.filter(q => q.state === 'idle').map(q => new THREE.Vector3(q.x, 0, q.z));
  if (kind === 'quest') { const q = quests.find(x => x.state === 'active'); if (!q) return []; return q.kind === 'find' ? [new THREE.Vector3(q.tx!, 0, q.tz!)] : q.kind === 'fetch' ? giftsVis : [new THREE.Vector3(q.lx!, 0, q.lz!)]; } return [];
}
function momentsTick(now: number, time: number) {
  if (!world || !def) return; for (const m of world.moments) { const cool = momentCool.get(m) ?? 0; m.ring.visible = now > cool; if (now <= cool || Math.hypot(player.pos.x - m.x, player.pos.z - m.z) > m.r) continue;
    momentCool.set(m, now + m.seconds * 1000 + 15000); toast(`🎆 ${m.title}: ${m.text}`, 5500); finaleUntil = Math.max(finaleUntil, now + m.seconds * 1000); music.sfx('win'); haptic(20); momentTriggered(m, time);
    for (let i = 0; i < 6; i++) setTimeout(() => { if (world && bursts) bursts.burst(new THREE.Vector3(m.x + (Math.random() - 0.5) * 36, 18 + Math.random() * 18, m.z + (Math.random() - 0.5) * 36), [0xff4455, 0xffd34a, 0x66ccff, 0xff8cff][i % 4], 80); }, i * 450);
    if (!data.moments.includes(def.id)) { data.moments.push(def.id); addCandy(CANDY.moment); setTimeout(() => toast(`+${CANDY.moment} 🍬 for your first ${m.title}`, 2500), 3000); checkAchievements(); } }
}
function secretTick(now: number) {
  if (!world || !def || secretUsed || tour) return; const s = world.secret; if (Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z) > 2.6) return; secretUsed = true;
  finaleUntil = Math.max(finaleUntil, now + 20000); music.sfx('win'); haptic(30); bursts?.burst(s.pos, 0xff3344, 70); toast('💡 You found the hidden light switch! The whole display lights up!', 4500);
  if (!data.secrets.includes(def.id)) { data.secrets.push(def.id); addCandy(CANDY.secret); setTimeout(() => toast(`+${CANDY.secret} 🍬 secret found`, 2500), 3500); checkAchievements(); }
}
function eventsTick(dt: number, now: number) {
  if (!world || !def) return; const P = player.pos;
  if (wishUntil > now && player.pitch > 0.45) { wishUntil = 0; addCandy(CANDY.wish); music.sfx('pickup'); toast(`🌠 Your wish comes true! +${CANDY.wish} 🍬`, 3000); }
  if (bonus) { bonus.mesh.rotation.y += dt; if (Math.hypot(bonus.pos.x - P.x, bonus.pos.z - P.z) < 2.4) { addCandy(CANDY.bonus); bursts?.burst(bonus.pos, 0xffd34a, 60); music.sfx('win'); toast(`✨ Sparkling gift! +${CANDY.bonus} 🍬`, 2500); world.scene.remove(bonus.mesh); bonus = null; } else if (now > bonus.until) { toast('The sparkling gift faded away…', 2500); world.scene.remove(bonus.mesh); bonus = null; } }
  if (tut || active || tour || paused) return; evT -= dt; if (evT > 0) return; evT = 110 + Math.random() * 90;
  const k = ['bonus', 'show', 'star', 'snow', 'carol'][Math.floor(Math.random() * 5)];
  if (k === 'bonus' && !bonus) { const pts = world.points.filter(p => Math.hypot(p.x - P.x, p.z - P.z) > 25); const p = pts[Math.floor(Math.random() * pts.length)] ?? world.points[0]; const g = gem(0xffd34a, 2); g.position.set(p.x, 1.6, p.z); world.scene.add(g); bonus = { pos: new THREE.Vector3(p.x, 1.6, p.z), mesh: g, until: now + 45000 }; toast('✨ A sparkling gift just appeared! Find it before it fades.', 4000); music.sfx('pickup'); }
  else if (k === 'show') { finaleUntil = Math.max(finaleUntil, now + 14000); toast('✨ The lights break into a surprise synchronized show!', 3500); music.sfx('win'); }
  else if (k === 'star') { wishUntil = now + 8000; toast('🌠 A shooting star! Look up to the sky and make a wish.', 4500); const a = Math.random() * 6.28; for (let i = 0; i < 10; i++) setTimeout(() => bursts?.burst(new THREE.Vector3(P.x + Math.cos(a) * (60 - i * 8), 70 - i * 3, P.z + Math.sin(a) * (60 - i * 8)), 0xfff1a8, 10), i * 140); }
  else if (k === 'snow') { const m = world.snow.material as THREE.PointsMaterial; const sz = m.size; m.size = sz * 2.2; toast('❄ A snow flurry rolls in…', 3000); const w0 = world; setTimeout(() => { if (world === w0) m.size = sz; }, 25000); }
  else { toast('🎶 Carolers nearby begin to sing. Listen closely!', 3500); music.sfx('beat'); }
}

// ---- decorations and effects bought with candy canes ----
let placedObjs: THREE.Object3D[] = [], trailT = 0, fwT = 0, aura: THREE.Sprite | null = null;
function addPlaced(p: { t: string; x: number; z: number; r: number }) { if (!world) return; const o = makeDecor(p.t as DecorType); o.position.set(p.x, 0, p.z); o.rotation.y = p.r; o.userData.star = p.t === 'star'; world.scene.add(o); placedObjs.push(o); }
function buildPlaced() { placedObjs = []; aura = null; for (const p of data.placed[def!.id] ?? []) addPlaced(p); }
function placeDecor() {
  if (!world || !def || tour) return; const t = data.decorSel as DecorType; if (!ownsDecor(data, t)) { toast('Unlock decorations in the 🍬 Shop first'); return; }
  const list = (data.placed[def.id] ??= []); if (list.length >= MAX_PLACED) { toast(`Limit reached: ${MAX_PLACED} decorations per display. Press Z to undo one.`); return; }
  const d = player.dir(); const h = Math.hypot(d.x, d.z) || 1; const x = player.pos.x + (d.x / h) * 3, z = player.pos.z + (d.z / h) * 3;
  if (Math.abs(x) > world.size - 3 || Math.abs(z) > world.size - 3 || world.obstacles.some(o => Math.abs(x - o.x) < o.hw + 1 && Math.abs(z - o.z) < o.hd + 1)) { toast('No room to place that here'); music.sfx('miss'); return; }
  const p = { t, x, z, r: Math.random() * 6.28 }; list.push(p); addPlaced(p); bursts?.burst(new THREE.Vector3(x, 1.5, z), 0xffe066); music.sfx('pickup'); save(data); toast(`${DECOR_NAME[t]} placed (${list.length}/${MAX_PLACED})`, 1600);
}
function undoDecor() { const list = data.placed[def?.id ?? '']; if (!world || !list?.length) { toast('Nothing to undo'); return; } list.pop(); const o = placedObjs.pop(); if (o) { world.scene.remove(o); } save(data); toast('Removed the last decoration', 1500); }
function cycleDecor() { const own = DECOR_TYPES.filter(t => ownsDecor(data, t)); if (!own.length) { toast('Unlock decorations in the 🍬 Shop first'); return; } const i = own.indexOf(data.decorSel as DecorType); data.decorSel = own[(i + 1) % own.length]; save(data); toast(`Decoration: ${DECOR_NAME[data.decorSel as DecorType]}`, 1500); }
function decorSheet() {
  if (!def) return; const sheet = $('sheet'), scrim = $('scrim'); const close = () => { sheet.classList.add('hidden'); scrim.classList.add('hidden'); }; const own = DECOR_TYPES.filter(t => ownsDecor(data, t));
  if (!own.length) { toast('Unlock decorations in the 🍬 Shop (☰ menu) first', 2800); return; }
  sheet.innerHTML = `<div class="grp"><div class="ttl">Decorations in ${esc(def.name)}</div><button data-a="place">Place ${DECOR_NAME[data.decorSel as DecorType]}</button>${own.map(t => `<button data-a="sel:${t}">${t === data.decorSel ? '✔ ' : ''}Use ${DECOR_NAME[t]}</button>`).join('')}<button data-a="undo">Undo last</button></div><div class="grp cancel"><button data-a="x">Cancel</button></div>`;
  sheet.classList.remove('hidden'); scrim.classList.remove('hidden'); scrim.onclick = close;
  sheet.querySelectorAll<HTMLElement>('button').forEach(b => (b.onclick = () => { const a = b.dataset.a!; close(); if (a === 'place') placeDecor(); else if (a === 'undo') undoDecor(); else if (a.startsWith('sel:')) { data.decorSel = a.slice(4); save(data); toast(`Decoration: ${DECOR_NAME[data.decorSel as DecorType]}`, 1500); } }));
}
function effectsTick(dt: number, now: number) {
  if (!world || !bursts) return; const fx = data.fx; const P = player.pos;
  for (const o of placedObjs) if (o.userData.star) { const f = o.getObjectByName('float'); if (f) { f.position.y = 2.6 + Math.sin(now / 600 + o.position.x) * 0.25; f.rotation.y += dt; } }
  if (fx.includes('fx-trail') && player.speed > 0 && P.y < 1.9) { trailT -= dt; if (trailT <= 0) { trailT = 0.12; bursts.burst(new THREE.Vector3(P.x, 0.3, P.z), [0xfff1a8, 0xff9ad5, 0x9ad5ff][Math.floor(Math.random() * 3)], 5); } }
  if (fx.includes('fx-fireworks') && now < finaleUntil) { fwT -= dt; if (fwT <= 0) { fwT = 0.55; const a = Math.random() * 6.28; bursts.burst(new THREE.Vector3(P.x + Math.cos(a) * 32, 26 + Math.random() * 16, P.z + Math.sin(a) * 32), [0xff4455, 0xffd34a, 0x66ccff, 0xff8cff, 0x7dff9a][Math.floor(Math.random() * 5)], 90); } }
  if (fx.includes('fx-aura')) { if (!aura) { aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd36b, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })); aura.scale.setScalar(3.4); world.scene.add(aura); } aura.visible = cast.view !== 'first'; aura.position.set(P.x, 0.9, P.z); } else if (aura) { world.scene.remove(aura); aura = null; }
}

// ---- scene lifecycle ----
const TIPS = ['Tip: press V (or the 👁 button) for third person and drone view.', 'Tip: press T for an automated tour of the landmarks.', 'Tip: open the Characters tab to walk around as your favorite character.', 'Tip: collect gifts for stars, and find the golden gift in every display.', 'Tip: lower the graphics mode in Settings if the game feels slow.', 'Tip: tap the 🎮 button for minigames on a phone.'];
function disposeWorld() { active?.dispose(); active = null; composer?.dispose(); composer = null; bloom = null; if (world) { world.dispose(); world.lights.dispose(); } world = null; }
function startScene(s: SceneDef, opts: { tour?: boolean } = {}) {
  if (!renderer) return; music.init(); music.ctx?.resume();
  overlay.classList.remove('hidden'); overlayBox.innerHTML = `<div class="spin" role="progressbar" aria-label="Loading">${'<i></i>'.repeat(12)}</div><h2>${esc(s.name)}</h2><p>${esc(s.place)}</p><div class="lbar"><i></i></div><p class="tip">${TIPS[Math.floor(Math.random() * TIPS.length)]}</p>`; menu.classList.add('hidden');
  setTimeout(() => {
    try {
      disposeWorld(); def = s; renderer.shadowMap.enabled = QUALITY[quality].shadowMap > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap; world = buildWorld(s, quality, data.settings.look); bursts = new Bursts(world.scene); music.setTrack(s.carol, s.bpm); santaDone = false; toured = false; tut = null; objHtml = ''; idleT = 0; nudgeCool = 30; practice = false;
      player.pos.copy(world.spawn); player.yaw = world.spawn.z > 0 ? 0 : Math.PI; player.pitch = -0.05;
      if (QUALITY[quality].bloom > 0) { composer = new EffectComposer(renderer); composer.addPass(new RenderPass(world.scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), QUALITY[quality].bloom, 0.6, 0.85); composer.addPass(bloom); composer.addPass(new OutputPass()); gradePass = new ShaderPass(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(GradeShader.uniforms), vertexShader: GradeShader.vertexShader, fragmentShader: GradeShader.fragmentShader })); composer.addPass(gradePass); } else gradePass = null; applyLook();
      giftsRound = new Set(data.giftsFound[s.id] ?? []); world.gifts.forEach((g, i) => { g.visible = !giftsRound.has(i); }); world.golden.visible = !data.goldenFound.includes(s.id);
      cast.reset(); { const dq: Record<Quality, number> = { potato: 0.15, low: 0.3, medium: 0.55, high: 0.8, ultra: 1, supercomputer: 1 }; cast.detail = Math.min(dq[quality], mobile ? 0.55 : 1); cast.avatarDetail = Math.max(cast.detail, mobile ? 0.55 : quality === 'potato' || quality === 'low' ? 0.55 : 1); } cast.view = data.settings.defaultView; cast.attach(world.scene, data.settings.avatar); document.body.classList.toggle('view-other', cast.view !== 'first'); castRand = mulberry32(s.seed + 5); cast.populate(world.scene, world.obstacles, world.size, Math.min(QUALITY[quality].npcs, mobile ? 6 : 99), castRand); clayScene(world.scene, data.settings.look === 'claymation');
      resize(); overlay.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); void wakeLock();
      droneAuto = new DroneAuto(world.landmarks.filter(l => l.kind !== 'edge')); droneAuto.onStop = lm => { if (cast.view === 'drone') toast(`🚁 ${lm.kind === 'intro' ? def!.name : lm.label}: ${BLURB[lm.kind] || def!.note}`, 5500); }; droneStarted = false; player.frozen = false; setDroneUi(); buildPlaced(); noseLight = null; secretUsed = false; bonus = null; evT = 75; wishUntil = 0; momentCool.clear(); questCool = performance.now() + 4000; setupQuests(); applyAbility(); data.last = s.id; data.stats.visits[s.id] = (data.stats.visits[s.id] ?? 0) + 1; save(data); history.replaceState(null, '', '#' + s.id); document.title = `${s.name} – OneShotD`;
      if (opts.tour) beginTour(); else { toast(`${s.name} — ${s.place}`); if (!data.tutorialDone) startTutorial(); }
      checkAchievements();
    } catch (e) { fatal(String((e as Error).message)); }
  }, 30);
}
function setDroneUi() {
  const v = cast.view; document.body.classList.toggle('drone-auto', v === 'drone'); document.body.classList.toggle('view-other', v !== 'first'); player.frozen = v === 'drone' || v === 'fly'; const h = document.getElementById('droneHint');
  if (h) { h.style.display = v === 'drone' || v === 'fly' ? 'block' : 'none'; h.textContent = v === 'drone' ? (mobile ? 'Drone flyover · tap ✋ to take control' : 'Drone flyover · click or press E to take control') : (mobile ? 'Free drone · stick moves, drag looks, Jump goes up · 👁 exits' : 'Free drone · WASD move · Space up · C down · Shift boost · V exits'); }
}
function takeOverDrone() { if (cast.view !== 'drone') return; cast.view = 'fly'; droneFly.begin(camera, player); setDroneUi(); if (!mobile) player.lock(); toast('🎮 You have the controls', 2200); haptic(12); }
function cycleView() {
  viewChanges++; const v = cast.cycle(); if (v === 'drone') { droneStarted = false; } setDroneUi();
  toast(v === 'drone' ? '🚁 Drone flyover: sit back and enjoy the display. Click, press E or tap ✋ to take control.' : `📷 ${VIEW_LABEL[v]}${v === 'first' ? '' : ' · ' + (CHARACTERS.find(c => c.id === cast.avatarId)?.name ?? '')}`, v === 'drone' ? 4200 : 2200);
}
function startMinigame(i: number, opts: { skipHow?: boolean; practice?: boolean } = {}) {
  if (!world || !def || !def.minigames[i]) return; const id = def.minigames[i];
  if (!opts.skipHow && !data.seenHow.includes(id)) { showHowTo(i); return; }
  active?.dispose(); practice = !!opts.practice; gamesStarted++; const fails = failCount[`${def.id}:${id}`] ?? 0;
  active = createMinigame(id, { world, player, scene: world.scene, camera, beatPos: () => music.position(performance.now() / 1000), toast, seed: def.seed, level: def.index, timeScale: timeScale() * assistScale(totalStars(data) > 0, fails) * (practice ? 3 : 1) * ability().time, ab: { rhythm: ability().rhythm, sight: ability().sight }, burst: (p, c) => bursts?.burst(p, c), sfx: k => music.sfx(k) });
  active.best = data.best[`${def.id}:${id}`]; active.start(); toast(practice ? `Practice: ${active.title}. No stars, extra time.` : fails >= 2 ? `${active.title}: extra time on this try` : `${active.title}: ${MINIGAME_INFO[id].blurb}`, 3200);
}
function finishMinigame() {
  if (!active || !def) return; const s = def, m = active; const key = `${s.id}:${m.id}`; const idx = s.minigames.indexOf(m.id);
  if (practice) { practice = false; m.dispose(); active = null; setTimeout(() => modal('Practice complete', m.failed ? 'Time ran out, but that is what practice is for. Ready to go for stars?' : 'Nice run! Ready to go for stars?', [{ label: 'Not now' }, { label: 'Play for stars', cb: () => startMinigame(idx, { skipHow: true }) }]), 600); return; }
  const prev = data.stars[s.id]?.[m.id] ?? 0; (data.stars[s.id] ??= {})[m.id] = Math.max(prev, m.stars);
  if (m.stars > 0) { data.stats.minigamesWon++; if (!m.failed && (data.best[key] === undefined || m.elapsed < data.best[key])) { if (data.best[key] !== undefined) toast(`New best time ${fmt(m.elapsed)}!`); data.best[key] = m.elapsed; } }
  failCount[key] = m.failed ? (failCount[key] ?? 0) + 1 : 0; const gain = Math.max(0, m.stars - prev) * CANDY.star; addCandy(gain);
  m.dispose(); active = null; const was = m.stars, failed = m.failed, elapsed = m.elapsed, id = m.id, title = m.title;
  const complete = was > 0 && sceneDone(s); if (complete) { finaleUntil = performance.now() + 25000; music.sfx('win'); }
  checkAchievements();
  const next = s.minigames.findIndex((g, k) => k !== idx && (data.stars[s.id]?.[g] ?? 0) === 0); const nextIdx = next >= 0 ? next : s.minigames.length > 1 ? (idx + 1) % s.minigames.length : -1;
  const stars = was > 0 ? '★'.repeat(was) + '☆'.repeat(3 - was) : '☆☆☆'; const fails = failCount[key] ?? 0;
  const body = failed ? `${was > 0 ? stars + '\nPartial credit for the rounds you finished.\n\n' : 'Time ran out.\n\n'}Tip: ${mobile ? HOWTO[id].touch : HOWTO[id].pc}${fails >= 2 ? '\n\nExtra time is on for your next try.' : ''}` : `${stars}\nTime ${fmt(elapsed)}${gain ? `\n+${gain} 🍬` : ''}${complete ? '\n\nEvery minigame here is done. Grand finale!' : was < 3 ? '\n\nTip: finish with more than half your time left for 3 stars.' : ''}`;
  const acts = [{ label: 'Retry', cb: () => startMinigame(idx, { skipHow: true }) }, ...(nextIdx >= 0 ? [{ label: `Next: ${MINIGAME_INFO[s.minigames[nextIdx]].title}`, cb: () => startMinigame(nextIdx) }] : []), { label: 'Keep exploring' }];
  setTimeout(() => { if (world && def === s && !active) modal(complete ? `${s.name} complete!` : failed ? `${title}: time up` : `${title} complete!`, body, acts); }, 700);
}
function beginTour() {
  if (!world || !def) return; active?.dispose(); active = null; const look = camera.position.clone().add(player.dir().multiplyScalar(10));
  tour = new Tour(world, def, camera.position.clone(), look); hud.classList.add('hidden'); tourUi.classList.remove('hidden'); chargeEl.style.display = 'none'; downAt = 0;
  tour.onStop = (s, i, n) => { $('tourProg').textContent = `Stop ${i + 1} of ${n}`; $('tourTitle').textContent = s.title; $('tourText').textContent = s.text; const cap = tourUi.querySelector('.cap') as HTMLElement; cap.style.animation = 'none'; void cap.offsetWidth; cap.style.animation = ''; };
  tour.go(0);
}
function endTour(finished: boolean) { if (!tour) return; toured = true; droneStarted = false; tour = null; tourUi.classList.add('hidden'); hud.classList.remove('hidden'); if (finished) toast('Tour complete! Explore freely, or press 1-' + (def?.minigames.length ?? 4) + ' for minigames.', 3500); }
$('helpBtn').onclick = () => help(); $('obj').addEventListener('pointerdown', () => { if (tut) skipTutorial(); });
$('tourExit').onclick = () => endTour(false); $('tourNext').onclick = () => tour?.next(); $('tourPrev').onclick = () => tour?.prev(); $('tTour').addEventListener('pointerdown', () => (tour ? endTour(false) : beginTour()));
function takePhoto() { wantShot = true; }

// ---- input ----
let downAt = 0;
function chargeStart() { downAt = performance.now(); chargeEl.style.display = 'block'; }
function chargeRelease() { if (!downAt) return; const power = Math.min(1.6, (performance.now() - downAt) / 700 + 0.4); downAt = 0; chargeEl.style.display = 'none'; if (active?.id === 'snowball-targets') data.stats.throws++; active?.click?.(power); }
addEventListener('mousedown', e => { if (mobile || paused || !world || e.target !== canvas) return; if (cast.view === 'drone') { takeOverDrone(); return; } if (!player.locked) { player.lock(); return; } chargeStart(); });
addEventListener('mouseup', () => { if (mobile || paused || !world) return; chargeRelease(); });
addEventListener('keydown', e => {
  if (e.key === '/' && !menu.classList.contains('hidden') && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') { e.preventDefault(); (document.getElementById(currentTab === 'people' ? 'cq' : 'q') as HTMLInputElement | null)?.focus(); return; }
  if (e.code === 'Escape' && !menu.classList.contains('hidden') && def && world) { menu.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); return; }
  if (e.code === 'Escape' && !$('alert').classList.contains('hidden')) { $('alert').classList.add('hidden'); if (resumeOnAlert) { resumeOnAlert = false; paused = false; player.lock(); } return; }
  if (e.code === 'Escape' && helpOpen) { $('closeHelp')?.click(); return; }
  if (e.code === 'Enter' && tut && world && !paused) { skipTutorial(); return; }
  if (e.code === 'KeyM') { toast(music.toggleMute() ? '🔇 Muted' : '🔊 Sound on'); return; }
  if (e.code === 'F3') { e.preventDefault(); data.settings.showFps = !data.settings.showFps; applySettings(); save(data); return; }
  if (!world || paused) return;
  if (tour) { if (e.code === 'KeyT' || e.code === 'KeyQ') endTour(false); else if (e.code === 'ArrowRight' || e.code === 'KeyN') tour.next(); else if (e.code === 'ArrowLeft' || e.code === 'KeyB') tour.prev(); return; }
  if (e.code === 'KeyV') { cycleView(); return; }
  if (e.code === 'KeyE' && cast.view === 'drone') { takeOverDrone(); return; }
  if (cast.view === 'drone' && /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space)$/.test(e.code)) takeOverDrone();
  if (e.code === 'KeyB') { placeDecor(); return; }
  if (e.code === 'KeyN') { cycleDecor(); return; }
  if (e.code === 'KeyZ') { undoDecor(); return; }
  if (e.code === 'KeyT') { beginTour(); return; }
  if (e.code === 'Space') { e.preventDefault(); active?.press?.('Space'); }
  if (e.code.startsWith('Digit')) { const n = Number(e.code.slice(5)); if (n === 0) { active?.dispose(); active = null; toast('Free exploration'); } else startMinigame(n - 1); }
  if (e.code === 'KeyR' && active) { const idx = def!.minigames.indexOf(active.id); startMinigame(idx); }
  if (e.code === 'KeyF') takePhoto();
  if (e.code === 'KeyH') help();
  if (e.code === 'KeyP' || e.code === 'Escape') showMenu(true);
});
function help() {
  if (!def || helpOpen) return; helpOpen = true; paused = true; document.exitPointerLock?.(); overlay.classList.remove('hidden');
  const obj = world ? currentObjective().text : ''; const games = def.minigames.map(id => `<p><b>${esc(MINIGAME_INFO[id].title)}</b><br/>${esc(HOWTO[id].goal)}<br/>${esc(mobile ? HOWTO[id].touch : HOWTO[id].pc)}</p>`).join('');
  const ctl = mobile ? 'Left stick: move (push to the edge to run)<br/>Drag the right side of the screen: look around<br/>Act: throw (hold to charge), photograph, or hit the beat<br/>Jump and Run buttons · 👁 first person, third person or drone flyover (tap ✋ to take control) · 🎮 pick a minigame · 🎥 automated tour · 📷 photo · ↻ retry · ☰ menu<br/>Tip: add this page to your Home Screen for full screen' : 'WASD / arrows move · Shift run · Space jump · Mouse look<br/>V camera view (first person, third person, drone flyover; click or E takes over the drone) · 1–5 start minigame · 0 free roam · R restart minigame<br/>T automated landmark tour (←/→ skip, T exits) · Hold click to charge a snowball<br/>F photo (saved as PNG) · M mute · F3 fps · P or Esc menu · H this help<br/>Gamepad: sticks move/look · A jump · B run · RT act';
  const ab = ability(); overlayBox.innerHTML = `<h2>How to play</h2><div class="sheet"><p><b>Your goal right now</b><br/>${esc(obj)}</p><p><b>Your ability: ${esc(ab.name)}</b><br/>${esc(ab.desc)}</p><p>Walk around the display, collect gifts 🎁 for candy canes 🍬, and play minigames for stars ★. The blue arrow and minimap point at your current target.</p><p><b>Controls</b><br/>${ctl}</p><p><b>Minigames</b></p>${games}</div><button class="sec" id="replayTut">Replay tutorial</button><button id="closeHelp">Done</button>`;
  const close = () => { helpOpen = false; overlay.classList.add('hidden'); paused = false; player.lock(); };
  $('closeHelp').onclick = close; $('replayTut').onclick = () => { close(); data.tutorialDone = false; startTutorial(); };
}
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
  const endLook = (e: PointerEvent) => { if (e.pointerId !== lid) return; lid = -1; if (e.type === 'pointerup' && !tour && world && performance.now() - st < 220 && moved < 12) { if (cast.view === 'drone') { takeOverDrone(); return; } active?.press?.('Space'); if (active?.id === 'snowball-targets') data.stats.throws++; active?.click?.(1); } };
  canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);
  const hold = (id: string, down: () => void, up: () => void) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ } b.classList.add('on'); down(); }); const end = () => { b.classList.remove('on'); up(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); };
  hold('tJump', () => player.keys.add('Space'), () => player.keys.delete('Space'));
  hold('tAct', () => { active?.press?.('Space'); chargeStart(); }, () => chargeRelease());
  const tap = (id: string, f: () => void) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); f(); });
  $('stick').addEventListener('pointerdown', () => { if (cast.view === 'drone') takeOverDrone(); }); tap('tView', () => cycleView()); tap('tTake', () => takeOverDrone()); tap('tMenu', () => showMenu(true)); tap('tPhoto', () => takePhoto()); tap('tRetry', () => { if (active && def) startMinigame(def.minigames.indexOf(active.id)); }); tap('tGames', () => openSheet()); tap('tHelp', () => help()); tap('tDecor', () => decorSheet());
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
/** Turns every <select> into an iPhone-style row: grey value and chevron, tapping opens a bottom sheet with a checkmark list. */
function enhanceSelects(root: HTMLElement) {
  root.querySelectorAll<HTMLSelectElement>('select').forEach(sel => {
    if (sel.dataset.ios) return; sel.dataset.ios = '1'; const row = sel.closest('.row') as HTMLElement | null; if (!row) return; sel.style.display = 'none';
    const val = document.createElement('span'); val.className = 'val selv'; const chev = document.createElement('span'); chev.className = 'chev'; chev.textContent = '›'; row.append(val, chev);
    const sync = () => { val.textContent = sel.selectedOptions[0]?.textContent ?? ''; }; sync(); sel.addEventListener('change', sync); row.tabIndex = 0; row.setAttribute('role', 'button');
    const open = () => {
      const sheet = $('sheet'), scrim = $('scrim'); const bn = document.getElementById('banner'); if (bn) bn.style.display = 'none'; const close = () => { sheet.classList.add('hidden'); scrim.classList.add('hidden'); }; const title = row.querySelector('.lab')?.textContent ?? '';
      sheet.innerHTML = `<div class="grp"><div class="ttl">${esc(title)}</div>${Array.from(sel.options).map((o, i) => `<button class="opt" data-i="${i}">${i === sel.selectedIndex ? '✓ ' : ''}${esc(o.textContent ?? '')}</button>`).join('')}</div><div class="grp cancel"><button data-i="x">Cancel</button></div>`;
      sheet.classList.remove('hidden'); scrim.classList.remove('hidden'); scrim.onclick = close; haptic(6);
      sheet.querySelectorAll<HTMLElement>('button').forEach(b => (b.onclick = () => { const v = b.dataset.i!; close(); if (v === 'x') return; sel.selectedIndex = Number(v); sel.dispatchEvent(new Event('change', { bubbles: true })); haptic(8); }));
    };
    row.onclick = open; row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });
}
function banner(text: string, id: string) { if (sessionStorage.getItem(id)) return; const b = $('banner'); $('bannerText').textContent = text; b.style.display = 'flex'; $('bannerX').onclick = () => { b.style.display = 'none'; sessionStorage.setItem(id, '1'); }; }
let wl: { release(): Promise<void> } | null = null;
async function wakeLock() { try { const nv = navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }; if (nv.wakeLock && !wl) { wl = await nv.wakeLock.request('screen'); (wl as unknown as EventTarget).addEventListener?.('release', () => { wl = null; }); } } catch { wl = null; } }
function unlockIOSAudio() { try { const a = new Audio(SILENT_WAV); a.loop = true; a.setAttribute('playsinline', ''); void a.play().catch(() => {}); } catch { /* optional */ } } // lets WebAudio play with the iPhone silent switch on
for (const ev of ['orientationchange']) addEventListener(ev, () => setTimeout(resize, 250)); window.visualViewport?.addEventListener('resize', () => resize());

// ---- menu ----
const EMOJI: Record<string, string> = { farm: '🚜', tree: '🎄', street: '🏘️', market: '🛍️', garden: '🌲', zoo: '🦌', drive: '🚗', tower: '🗼', village: '🏡', square: '⛲', water: '⛵', castle: '🏰' };
const APP_VERSION = '0.15.3';
type TabId = 'tours' | 'people' | 'shop' | 'awards' | 'settings';
const tabScroll: Record<string, number> = {}; let currentTab: TabId = 'tours';
const QDESC = (q: Quality) => { const c = QUALITY[q]; return `${c.label}: up to ${c.bulbCap.toLocaleString()} bulbs drawn, ${c.shadowMap ? 'shadows ' + c.shadowMap + 'px' : 'no shadows'}, ${c.bloom ? 'glow bloom' : 'no bloom'}, ${c.npcs} wandering characters, ${Math.round(c.pixelRatio * 100)}% resolution.`; };
function showMenu(resume: boolean) {
  endTour(false); paused = true; downAt = 0; chargeEl.style.display = 'none'; hud.classList.add('hidden'); overlay.classList.add('hidden'); menu.classList.remove('hidden'); menu.classList.remove('enter'); void menu.offsetWidth; menu.classList.add('enter'); if (document.pointerLockElement) document.exitPointerLock();
  const regions = ['All', ...Array.from(new Set(scenes.map(s => s.region)))]; let region = 'All', q = '', status = 'all', sort = 'tour', cq = '';
  const S = data.settings; const hue = { warm: '#ff9f0a', cool: '#0a84ff', multi: '#bf5af2' };
  const showHue: Record<Show, string> = { farm: '#30d158', rudolph: '#ff453a', toy: '#ff9f0a', otter: '#64d2ff', carol: '#bf5af2', story: '#ffd60a' };
  const sel = (opts: string[], cur: string) => opts.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('');
  const sw = (id: string, label: string, on: boolean) => `<div class="row"><span class="lab">${label}</span><input class="ios" id="${id}" type="checkbox" role="switch" ${on ? 'checked' : ''} aria-label="${label}"/></div>`;
  const rowSel = (id: string, label: string, opts: string[], cur: string) => `<div class="row"><span class="lab">${label}</span><select id="${id}" aria-label="${label}">${sel(opts, cur)}</select></div>`;
  const rowRange = (id: string, label: string, min: number, max: number, step: number, v: number, unit = '') => `<div class="row"><span class="lab">${label}</span><span class="val" id="${id}-v">${v}${unit}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"/></div>`;
  const foot = (t: string, id = '') => `<div class="foot" ${id ? `id="${id}"` : ''}>${t}</div>`;
  const tabs: { id: TabId; label: string; icon: string }[] = [{ id: 'tours', label: 'Tours', icon: '🎄' }, { id: 'people', label: 'Characters', icon: '🎭' }, { id: 'shop', label: 'Shop', icon: '🍬' }, { id: 'awards', label: 'Awards', icon: '🏆' }, { id: 'settings', label: 'Settings', icon: '⚙️' }];
  const TITLE: Record<TabId, string> = { tours: 'Light Tours', people: 'Characters', shop: 'Candy Shop', awards: 'Awards', settings: 'Settings' };
  const lastScene = scenes.find(s => s.id === data.last); const curChar = CHARACTERS.find(c => c.id === S.avatar) ?? CHARACTERS[0];
  menu.innerHTML = `<div class="nav" id="nav"><div class="status"><span>Tis the Season</span><span class="grab"></span><span id="clock"></span></div><div class="inline" id="inlineTitle">${TITLE[currentTab]}</div><h1 id="bigTitle">${TITLE[currentTab]}</h1><div class="sub" id="summary"></div><div class="prog"><i id="progBar"></i></div></div>
  <div class="wrap">
  <section class="tab" id="tab-tours" role="tabpanel">
   <div class="btnrow">${resume && def ? '<button id="resume">Resume</button><button class="sec" id="tourHere">Tour this display</button>' : ''}<button class="sec" id="rand">🎲 Random display</button></div>
   ${lastScene ? `<div class="card" id="cont" tabindex="0" role="button"><div class="ico" style="background:${hue[lastScene.palette]}">${EMOJI[lastScene.archetype] ?? '🎄'}</div><div class="rt"><div class="rs cap">Continue</div><div class="rn">${esc(lastScene.name)}</div><div class="rs">${esc(lastScene.place)} · ★ ${sceneStars(lastScene.id)}/${lastScene.minigames.length * 3}</div></div><span class="chev">›</span></div>` : ''}
   <div class="searchrow"><div class="search"><span class="mag">⌕</span><input id="q" type="search" placeholder="Search displays" aria-label="Search displays" autocomplete="off"/><button class="clr hidden" id="qclr" aria-label="Clear search">✕</button></div><button class="txt hidden" id="qcancel">Cancel</button></div>
   <div class="seg" id="seg" role="tablist">${['all', 'incomplete', 'complete', 'favorites'].map(x => `<button role="tab" data-st="${x}" class="${x === 'all' ? 'on' : ''}">${x === 'incomplete' ? 'To do' : x === 'complete' ? 'Done' : x === 'favorites' ? 'Favorites' : 'All'}</button>`).join('')}</div>
   <div class="chips" id="regChips">${regions.map(r => `<button class="chip ${r === 'All' ? 'on' : ''}" data-reg="${r}">${r}</button>`).join('')}</div>
   <div class="group"><div class="row"><span class="lab">Sort by</span><select id="so" aria-label="Sort">${sel(['tour', 'name', 'stars', 'country', 'difficulty'], sort)}</select></div></div>
   <div class="hdr" id="gridHdr">Displays</div><div class="group" id="grid" role="list"></div>
  </section>
  <section class="tab hidden" id="tab-people" role="tabpanel">
   <div class="btnrow">${resume && def ? '<button id="resumeP">Resume</button>' : `<button id="contP">${lastScene ? 'Continue: ' + esc(lastScene.name) : 'Play: ' + esc(scenes[0].name)}</button>`}</div>
   <div class="card static"><div class="ico big" id="curIco" style="background:${showHue[curChar.show]}">${thumbOf(curChar.id) ? `<img class="th" alt="" src="${thumbOf(curChar.id)}"/>` : '🎭'}</div><div class="rt"><div class="rs cap">You are playing as</div><div class="rn" id="curName">${esc(curChar.name)}</div><div class="rs" id="curAbout">${esc(SHOWS[curChar.show])} · ${ABILITIES[curChar.show].name}: ${ABILITIES[curChar.show].desc}</div></div></div>
   <div class="btnrow"><button class="sec" id="randChar">🎲 Random character</button></div>
   <div class="searchrow"><div class="search"><span class="mag">⌕</span><input id="cq" type="search" placeholder="Search ${CHARACTERS.length} characters" aria-label="Search characters" autocomplete="off"/><button class="clr hidden" id="cqclr" aria-label="Clear search">✕</button></div></div>
   <div class="chips" id="showChips">${(Object.keys(SHOWS) as Show[]).map(k => `<button class="chip ${k === chShow ? 'on' : ''}" data-show="${k}">${SHOWS[k].replace(/ \(1964\)/, '')} · ${CHARACTERS.filter(c => c.show === k).length}</button>`).join('')}</div>
   <div class="hdr" id="chHdr">Characters</div><div class="group" id="chars" role="list"></div>
   ${foot('Press V (or the 👁 button on a phone) to cycle first person, third person and drone view. These are stylized low-poly tributes built from public descriptions.')}
  </section>
  <section class="tab hidden" id="tab-shop" role="tabpanel">
   <div class="hdr">Your candy canes</div><div class="group"><div class="row static"><span class="lab">🍬 Balance</span><span class="val" id="candyBal"></span></div></div>${foot('', 'shopNote')}
   <div class="hdr">Light-show effects</div><div class="group" id="shopFx"></div>
   <div class="hdr">Decorations</div><div class="group" id="shopDecor"></div>${foot('Press B to place the selected decoration in a display, N to switch type, Z to undo. On a phone, tap 🎄. Decorations are saved per display.')}
  </section>
  <section class="tab hidden" id="tab-awards" role="tabpanel">
   <div class="statgrid" id="stats"></div>
   <div class="hdr" id="achHdr">Achievements</div><div class="group" id="ach"></div>
  </section>
  <section class="tab hidden" id="tab-settings" role="tabpanel">
   <div class="hdr">Game</div><div class="group"><div class="row"><span class="lab">Play mode</span><select id="mode" aria-label="Play mode"><option value="unlocked" ${S.mode === 'unlocked' ? 'selected' : ''}>Unlocked</option><option value="game" ${S.mode === 'game' ? 'selected' : ''}>Game</option></select></div>${sw('unall', 'Unlock all', S.unlockAll)}</div>${foot('Unlocked: every character, effect and decoration is available from the start. Game: earn candy canes and spend them in the Candy Shop to unlock things.', 'modeFoot')}
   <div class="hdr">Graphics</div><div class="group">
    <div class="row"><span class="lab">Graphics mode</span><select id="qual" aria-label="Graphics mode">${QUALITIES.map(x => `<option value="${x}" ${x === S.quality ? 'selected' : ''}>${QUALITY[x].label}</option>`).join('')}</select></div>
    ${rowRange('fov', 'Field of view', 55, 100, 1, S.fov, '°')}${sw('ada', 'Auto-lower quality if slow', S.adaptive)}${sw('fps', 'Show FPS', S.showFps)}</div>${foot(QDESC(S.quality), 'qfoot')}
   <div class="hdr">Audio</div><div class="group">${rowRange('vol', 'Volume', 0, 1, 0.05, S.volume)}</div>${foot('Press M in game to mute.')}
   <div class="hdr">Controls</div><div class="group">${rowRange('sens', 'Look sensitivity', 0.3, 2.5, 0.1, S.sensitivity, '×')}${sw('inv', 'Invert Y', S.invertY)}${rowSel('mob', 'Mobile mode (touch controls)', ['auto', 'on', 'off'], S.mobile)}${rowSel('dview', 'Starting camera', ['first', 'third', 'drone'], S.defaultView)}${sw('hap', 'Haptics (on devices that support it)', S.haptics)}${rowSel('dif', 'Difficulty', ['easy', 'normal', 'hard'], S.difficulty)}</div>${foot('Auto turns on touch controls for phones and tablets. iPhone Safari does not allow web pages to vibrate, so haptics only work on Android.')}
   <div class="hdr">Look</div><div class="group">${rowSel('look', 'Visual style', LOOKS, S.look)}</div>${foot(LOOK_DESC[S.look], 'lookFoot')}
   <div class="hdr">Interface</div><div class="group">${sw('map', 'Show minimap', S.showMinimap)}${sw('cmp', 'Show compass', S.showCompass)}${sw('crs', 'Show crosshair', S.crosshair)}${rowRange('hs', 'HUD size', 0.8, 1.4, 0.05, S.hudScale, '×')}</div>
   <div class="hdr">Accessibility</div><div class="group">${sw('rm', 'Reduce motion', S.reducedMotion)}${sw('rt', 'Reduce transparency', S.reduceTransparency)}${sw('big', 'Larger text', S.bigText)}${sw('bold', 'Bold text', S.boldText)}</div>${foot('Reduce transparency swaps frosted glass for solid panels. Reduce motion shortens screen transitions and camera bob.')}
   <div class="hdr">Keyboard</div><div class="group">${[['WASD / arrows', 'Move'], ['Shift', 'Run'], ['Space', 'Jump'], ['V', 'Camera view'], ['E', 'Take over the drone'], ['1–5 / 0', 'Minigames / free roam'], ['R', 'Retry minigame'], ['F', 'Photo'], ['T', 'Automated tour'], ['H', 'Help'], ['M', 'Mute'], ['P or Esc', 'Menu']].map(([k, t]) => `<div class="row static"><span class="lab">${t}</span><span class="val kbd">${k}</span></div>`).join('')}</div>
   <div class="hdr">Save data</div><div class="group"><div class="row" id="exp"><span class="lab" style="color:var(--blue)">Copy save code</span></div><div class="row" id="imp"><span class="lab" style="color:var(--blue)">Import save code</span></div><div class="row" id="defs"><span class="lab" style="color:var(--blue)">Restore default settings</span></div><div class="row" id="rst"><span class="lab" style="color:var(--red)">Reset all progress</span></div></div><textarea id="code" class="hidden" rows="3"></textarea>${foot(`Stored on this device: ${(exportSave(data).length / 1024).toFixed(1)} KB.`)}
   <div class="hdr">About</div><div class="group"><div class="row static"><span class="lab">Version</span><span class="val">${APP_VERSION}</span></div><div class="row" id="whatsnew"><span class="lab">What’s new</span><span class="chev">›</span></div><div class="row static"><span class="lab">Displays · Characters</span><span class="val">${scenes.length} · ${CHARACTERS.length}</span></div></div>${foot('Stylized fan recreations, not surveyed replicas. Character models are tributes built from public descriptions. Star data: d3-celestial.')}
  </section>
  </div>
  <nav class="tabbar" id="tabbar" role="tablist">${tabs.map(t => `<button role="tab" data-tab="${t.id}" aria-selected="${t.id === currentTab}" class="${t.id === currentTab ? 'on' : ''}"><span class="ti">${t.icon}</span><span class="tl">${t.label}</span>${t.id === 'awards' && data.achievements.length ? `<i class="bdg">${data.achievements.length}</i>` : ''}</button>`).join('')}</nav>`;
  enhanceSelects(menu);
  const clock = () => { const d = new Date(); $('clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }; clock();
  const grid = $('grid');
  const row = (s: SceneDef) => { const st = sceneStars(s.id), mx = s.minigames.length * 3; return `<div class="row" role="listitem" tabindex="0" data-id="${s.id}" title="${esc(s.description)}"><div class="ico" style="background:${hue[s.palette]}">${EMOJI[s.archetype] ?? '🎄'}</div><div class="rt"><div class="rn">${s.index}. ${esc(s.name)}${s.id === 'kermit-tyree-farm' ? '<i class="new">NEW</i>' : ''}${isFlagship(s.id) ? '<i class="new gold">FLAGSHIP</i>' : ''}${s.id === data.last ? '<i class="new gray">LAST</i>' : ''}</div><div class="rs">${esc(s.place)}, ${esc(s.country)} · level ${s.difficulty}${isFlagship(s.id) ? '' : ' · quick visit'}</div><div class="rs">${sceneDone(s) ? '<b class="ok">✔ Complete</b> · ' : ''}★ ${st}/${mx} · 🎁 ${(data.giftsFound[s.id] ?? []).length}/20${data.goldenFound.includes(s.id) ? ' 🌟' : ''}</div><div class="pbar"><i style="width:${Math.round(st / mx * 100)}%"></i></div></div><button class="tourbtn" data-tour="${s.id}" aria-label="Automated tour of ${esc(s.name)}">Tour</button><button class="fav" data-fav="${s.id}" aria-label="Favorite">${data.favorites.includes(s.id) ? '★' : '☆'}</button><span class="chev">›</span></div>`; };
  const renderGrid = () => {
    let list = scenes.filter(s => (region === 'All' || s.region === region) && (s.name + ' ' + s.place + ' ' + s.country).toLowerCase().includes(q.toLowerCase()) && (status === 'all' || (status === 'complete' ? sceneDone(s) : status === 'incomplete' ? !sceneDone(s) : data.favorites.includes(s.id))));
    if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name)); else if (sort === 'stars') list = [...list].sort((a, b) => sceneStars(b.id) - sceneStars(a.id)); else if (sort === 'country') list = [...list].sort((a, b) => a.country.localeCompare(b.country)); else if (sort === 'difficulty') list = [...list].sort((a, b) => a.difficulty - b.difficulty);
    $('gridHdr').textContent = `Displays · ${list.length}${q ? ` matching “${q}”` : ''}`;
    grid.innerHTML = list.map(row).join('') || `<div class="empty"><div class="eico">🔍</div><div class="rn">No displays match</div><div class="rs">Try a different search or filter.</div><button class="sec" id="resetFilters">Clear filters</button></div>`;
    grid.querySelectorAll<HTMLElement>('.row').forEach(c => { const go = () => { haptic(); startScene(scenes.find(s => s.id === c.dataset.id)!); }; c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter') go(); }; });
    grid.querySelectorAll<HTMLElement>('.tourbtn').forEach(b => (b.onclick = e => { e.stopPropagation(); haptic(); startScene(scenes.find(s => s.id === b.dataset.tour)!, { tour: true }); }));
    grid.querySelectorAll<HTMLElement>('.fav').forEach(b => (b.onclick = e => { e.stopPropagation(); haptic(6); const id = b.dataset.fav!; data.favorites = data.favorites.includes(id) ? data.favorites.filter(x => x !== id) : [...data.favorites, id]; save(data); renderGrid(); }));
    document.getElementById('resetFilters')?.addEventListener('click', () => { q = ''; region = 'All'; status = 'all'; ($('q') as HTMLInputElement).value = ''; menu.querySelectorAll('#regChips .chip').forEach(x => x.classList.toggle('on', (x as HTMLElement).dataset.reg === 'All')); menu.querySelectorAll('#seg button').forEach(x => x.classList.toggle('on', (x as HTMLElement).dataset.st === 'all')); renderGrid(); });
    const regs = regions.slice(1).map(r => `${r} ${scenes.filter(s => s.region === r && sceneDone(s)).length}/${scenes.filter(s => s.region === r).length}`).join(' · ');
    $('summary').textContent = currentTab === 'tours' ? `${scenes.length} displays · ★ ${totalStars(data)} · ${doneCount()} complete · ${regs}` : currentTab === 'people' ? `${CHARACTERS.filter(c => ownsChar(data, c.id)).length}/${CHARACTERS.length} unlocked · 🍬 ${data.stats.candy}` : currentTab === 'shop' ? `🍬 ${data.stats.candy} candy canes`  : currentTab === 'awards' ? `${data.achievements.length}/${ACHIEVEMENTS.length} achievements · ★ ${totalStars(data)}` : `Version ${APP_VERSION}`; ($('progBar') as HTMLElement).style.width = `${doneCount() / scenes.length * 100}%`;
    $('ach').innerHTML = ACHIEVEMENTS.map(a => { const got = data.achievements.includes(a.id); return `<div class="row static ${got ? '' : 'locked'}"><span class="ico sm">${got ? '🏆' : '🔒'}</span><div class="rt"><div class="rn">${a.name}</div><div class="rs">${a.desc}</div></div>${got ? '<b class="ok">Unlocked</b>' : ''}</div>`; }).join('');
    $('achHdr').textContent = `Achievements · ${data.achievements.length}/${ACHIEVEMENTS.length}`;
    $('stats').innerHTML = [['⏱', 'Play time', fmt(data.stats.playSeconds)], ['🏁', 'Minigames won', data.stats.minigamesWon], ['🎁', 'Gifts found', data.stats.gifts], ['🌟', 'Golden gifts', data.stats.golden], ['🗺️', 'Displays visited', Object.keys(data.stats.visits).length], ['📷', 'Photos', data.stats.photos]].map(([i, k, vv]) => `<div class="stat"><div class="si">${i}</div><div class="sv">${vv}</div><div class="sk">${k}</div></div>`).join('');
  };
  renderGrid();
  const purchase = (key: string, name: string, price: number, after: () => void) => {
    if (data.stats.candy < price) { alertBox('Not enough candy canes', `${name} costs ${price} 🍬 and you have ${data.stats.candy}. Earn more from gifts, minigame stars, Santa and golden gifts.`, [{ label: 'OK' }]); return; }
    alertBox(`Unlock ${name}?`, `This costs ${price} 🍬. You have ${data.stats.candy}.`, [{ label: 'Cancel' }, { label: `Buy for ${price} 🍬`, cb: () => { if (key.startsWith('character:')) { data.stats.candy -= price; data.owned.push(key.slice(10)); } else buy(data, key, price); save(data); haptic(20); music.sfx('win'); toast(`🍬 Unlocked ${name}!`, 2500); after(); renderShop(); $('summary').textContent = currentTab === 'shop' ? `🍬 ${data.stats.candy} candy canes` : $('summary').textContent; } }]);
  };
  const renderShop = () => {
    const bal = document.getElementById('candyBal'); if (!bal) return; bal.textContent = String(data.stats.candy); $('shopNote').textContent = (data.settings.mode === 'unlocked' || data.settings.unlockAll) ? 'You are in Unlocked mode, so everything is already available. Switch to Game mode in Settings to earn and spend candy canes.' : `Earn candy canes from the tutorial, gifts, stars, Santa and golden gifts. Characters unlock in the Characters tab for ${CHAR_PRICE} 🍬 each.`;
    const row = (it: (typeof ITEMS)[number]) => { const own = owns(data, it.id); const state = it.kind === 'fx' ? (data.fx.includes(it.id) ? '<b class="ok">On</b>' : '<span class="val">Off</span>') : data.decorSel === it.id.slice(6) ? '<b class="ok">Selected</b>' : '<span class="val">Owned</span>'; return `<div class="row ${own ? '' : 'locked'}" tabindex="0" data-item="${it.id}"><div class="ico sm">${it.icon}</div><div class="rt"><div class="rn">${it.name}</div><div class="rs wrap2">${it.desc}</div></div>${own ? state : `<b class="price">${it.price} 🍬</b>`}</div>`; };
    $('shopFx').innerHTML = ITEMS.filter(i => i.kind === 'fx').map(row).join(''); $('shopDecor').innerHTML = ITEMS.filter(i => i.kind === 'decor').map(row).join('');
    menu.querySelectorAll<HTMLElement>('[data-item]').forEach(r => { const it = ITEMS.find(x => x.id === r.dataset.item)!; const act = () => { haptic(8); if (!owns(data, it.id)) { purchase(it.id, it.name, it.price, () => { if (it.kind === 'fx') data.fx.push(it.id); else data.decorSel = it.id.slice(6); save(data); }); return; } if (it.kind === 'fx') { data.fx = data.fx.includes(it.id) ? data.fx.filter(x => x !== it.id) : [...data.fx, it.id]; } else data.decorSel = it.id.slice(6); save(data); renderShop(); }; r.onclick = act; r.onkeydown = e => { if ((e as KeyboardEvent).key === 'Enter') act(); }; });
  };
  const chars = $('chars'); const renderChars = () => {
    const list = CHARACTERS.filter(c => (cq ? (c.name + ' ' + c.about + ' ' + SHOWS[c.show]).toLowerCase().includes(cq.toLowerCase()) : c.show === chShow));
    $('chHdr').textContent = cq ? `${list.length} results` : `${SHOWS[chShow]} · ${list.length}`;
    chars.innerHTML = list.map(c => { const own = ownsChar(data, c.id); return `<div class="row ${own ? '' : 'locked'}" role="listitem" tabindex="0" data-ch="${c.id}" aria-selected="${c.id === data.settings.avatar}"><div class="ico ${own ? '' : 'lockd'}" style="background:${showHue[c.show]}">${thumbOf(c.id) ? `<img class="th" alt="" src="${thumbOf(c.id)}"/>` : c.id === data.settings.avatar ? '✓' : own ? '🎭' : '🔒'}${own ? '' : '<i class="lk">🔒</i>'}</div><div class="rt"><div class="rn">${esc(c.name)}</div><div class="rs wrap2">${esc(c.about)}</div></div>${c.id === data.settings.avatar ? '<b class="ok">Selected</b>' : own ? '<span class="chev">›</span>' : `<b class="price">${CHAR_PRICE} 🍬</b>`}</div>`; }).join('') || `<div class="empty"><div class="eico">🎭</div><div class="rn">No characters found</div></div>`;
    requestThumbs(renderer, [...list.map(c => c.id), data.settings.avatar, ...CHARACTERS.map(c => c.id)], (id, url) => { chars.querySelectorAll<HTMLElement>(`[data-ch="${id}"] .ico`).forEach(e => { if (!e.querySelector('img.th')) { e.insertAdjacentHTML('afterbegin', `<img class="th" alt="" src="${url}"/>`); e.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = ''; }); } }); if (id === data.settings.avatar) { const ci = document.getElementById('curIco'); if (ci && !ci.querySelector('img.th')) ci.innerHTML = `<img class="th" alt="" src="${url}"/>`; } });
    chars.querySelectorAll<HTMLElement>('[data-ch]').forEach(r => { const pick = () => { haptic(); const cid = r.dataset.ch!; const ch = CHARACTERS.find(x => x.id === cid)!; if (!ownsChar(data, cid)) { purchase(`character:${cid}`, ch.name, CHAR_PRICE, () => { setAvatar(cid); renderChars(); }); return; } setAvatar(cid); renderChars(); }; r.onclick = pick; r.onkeydown = e => { if ((e as KeyboardEvent).key === 'Enter') pick(); }; });
  };
  const setAvatar = (id: string) => { data.settings.avatar = id; save(data); if (world) cast.setAvatar(id); const c = CHARACTERS.find(x => x.id === id)!; { const u = thumbOf(id), ci = document.getElementById('curIco'); if (u && ci) ci.innerHTML = `<img class="th" alt="" src="${u}"/>`; } $('curName').textContent = c.name; $('curAbout').textContent = `${SHOWS[c.show]} · ${ABILITIES[c.show].name}: ${ABILITIES[c.show].desc}`; applyAbility(); };
  renderChars();
  const on = (id: string, ev: string, f: (e: Event) => void) => ($(id) as HTMLElement).addEventListener(ev, f);
  const v = (e: Event) => (e.target as HTMLInputElement).value; const ck = (e: Event) => (e.target as HTMLInputElement).checked; const sv = () => { save(data); applySettings(); };
  const bindRange = (id: string, unit: string, f: (n: number) => void) => on(id, 'input', e => { const n = Number(v(e)); f(n); $(id + '-v').textContent = `${n}${unit}`; sv(); });
  const bindSw = (id: string, f: (b: boolean) => void) => on(id, 'change', e => { haptic(6); f(ck(e)); sv(); });
  // tabs
  const showTab = (t: TabId, anim = true) => { tabScroll[currentTab] = menu.scrollTop; currentTab = t; menu.querySelectorAll<HTMLElement>('.tab').forEach(x => { const on2 = x.id === 'tab-' + t; x.classList.toggle('hidden', !on2); if (on2 && anim) { x.classList.remove('fade'); void x.offsetWidth; x.classList.add('fade'); } }); menu.querySelectorAll<HTMLElement>('#tabbar button').forEach(b => { const on2 = b.dataset.tab === t; b.classList.toggle('on', on2); b.setAttribute('aria-selected', String(on2)); }); $('bigTitle').textContent = TITLE[t]; $('inlineTitle').textContent = TITLE[t]; menu.scrollTop = tabScroll[t] ?? 0; renderGrid(); renderShop(); onScroll(); };
  const onScroll = () => $('nav').classList.toggle('small', menu.scrollTop > 46);
  menu.onscroll = onScroll; $('inlineTitle').onclick = $('bigTitle').onclick = () => menu.scrollTo({ top: 0, behavior: data.settings.reducedMotion ? 'auto' : 'smooth' });
  menu.querySelectorAll<HTMLElement>('#tabbar button').forEach(b => (b.onclick = () => { haptic(6); showTab(b.dataset.tab as TabId); }));
  showTab(currentTab, false);
  // search
  const bindSearch = (inputId: string, clrId: string, cancelId: string | null, f: (s: string) => void) => { const inp = $<HTMLInputElement>(inputId), clr = $(clrId); const upd = () => { clr.classList.toggle('hidden', !inp.value); f(inp.value); }; inp.addEventListener('input', upd); clr.onclick = () => { inp.value = ''; upd(); inp.focus(); }; if (cancelId) { const c = $(cancelId); inp.addEventListener('focus', () => c.classList.remove('hidden')); c.onclick = () => { inp.value = ''; upd(); inp.blur(); c.classList.add('hidden'); }; } };
  bindSearch('q', 'qclr', 'qcancel', t => { q = t; renderGrid(); }); bindSearch('cq', 'cqclr', null, t => { cq = t; renderChars(); });
  on('so', 'change', e => { sort = v(e); renderGrid(); });
  menu.querySelectorAll<HTMLElement>('#seg button').forEach(b => (b.onclick = () => { haptic(6); status = b.dataset.st!; menu.querySelectorAll('#seg button').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); }));
  menu.querySelectorAll<HTMLElement>('#regChips .chip').forEach(b => (b.onclick = () => { haptic(6); region = b.dataset.reg!; menu.querySelectorAll('#regChips .chip').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); }));
  menu.querySelectorAll<HTMLElement>('#showChips .chip').forEach(b => (b.onclick = () => { haptic(6); chShow = b.dataset.show as Show; cq = ''; ($('cq') as HTMLInputElement).value = ''; $('cqclr').classList.add('hidden'); menu.querySelectorAll('#showChips .chip').forEach(x => x.classList.toggle('on', x === b)); renderChars(); }));
  on('randChar', 'click', () => { const own = CHARACTERS.filter(x => ownsChar(data, x.id)); const c = own[Math.floor(Math.random() * own.length)]; chShow = c.show; setAvatar(c.id); menu.querySelectorAll('#showChips .chip').forEach(x => x.classList.toggle('on', (x as HTMLElement).dataset.show === c.show)); toast(`You are now ${c.name}`, 2200); renderChars(); });
  // settings
  on('unall', 'change', e => { S.unlockAll = (e.target as HTMLInputElement).checked; sv(); renderChars(); renderShop(); toast(S.unlockAll ? 'Everything unlocked: all characters, effects and decorations' : 'Unlock all off', 2800); });
  on('mode', 'change', e => { S.mode = v(e) as 'unlocked'; sv(); renderChars(); renderShop(); toast(S.mode === 'unlocked' ? 'Unlocked mode: everything is available' : 'Game mode: unlock things with candy canes', 2800); }); on('look', 'change', e => { S.look = v(e) as Look; $('lookFoot').textContent = LOOK_DESC[S.look]; applyLook(); sv(); if (world) toast('Re-enter the display for the full change', 2800); }); on('qual', 'change', e => { S.quality = v(e) as Quality; $('qfoot').textContent = QDESC(S.quality); sv(); }); on('dif', 'change', e => { S.difficulty = v(e) as 'easy'; sv(); }); on('mob', 'change', e => { S.mobile = v(e) as 'auto'; sv(); }); on('dview', 'change', e => { S.defaultView = v(e) as 'first'; sv(); });
  bindRange('vol', '', n => (S.volume = n)); bindRange('sens', '×', n => (S.sensitivity = n)); bindRange('fov', '°', n => (S.fov = n)); bindRange('hs', '×', n => (S.hudScale = n));
  bindSw('inv', b => (S.invertY = b)); bindSw('rm', b => (S.reducedMotion = b)); bindSw('big', b => (S.bigText = b)); bindSw('bold', b => (S.boldText = b)); bindSw('rt', b => (S.reduceTransparency = b)); bindSw('fps', b => (S.showFps = b)); bindSw('ada', b => (S.adaptive = b)); bindSw('hap', b => (S.haptics = b)); bindSw('map', b => (S.showMinimap = b)); bindSw('cmp', b => (S.showCompass = b)); bindSw('crs', b => (S.crosshair = b));
  document.getElementById('contP')?.addEventListener('click', () => startScene(lastScene ?? scenes[0]));
  document.getElementById('resumeP')?.addEventListener('click', () => { menu.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); });
  document.getElementById('resume')?.addEventListener('click', () => { menu.classList.add('hidden'); hud.classList.remove('hidden'); paused = false; player.lock(); });
  document.getElementById('tourHere')?.addEventListener('click', () => { menu.classList.add('hidden'); paused = false; player.lock(); beginTour(); });
  const cont = document.getElementById('cont'); if (cont) { cont.onclick = () => startScene(scenes.find(s => s.id === data.last)!); cont.onkeydown = e => { if (e.key === 'Enter') startScene(scenes.find(s => s.id === data.last)!); }; }
  on('rand', 'click', () => startScene(scenes[Math.floor(Math.random() * scenes.length)]));
  const code = $<HTMLTextAreaElement>('code');
  on('exp', 'click', () => { code.classList.remove('hidden'); code.value = exportSave(data); code.select(); navigator.clipboard?.writeText(code.value).then(() => toast('Save code copied', 1800)).catch(() => {}); });
  on('imp', 'click', () => { if (code.classList.contains('hidden') || !code.value.trim()) { code.classList.remove('hidden'); code.value = ''; code.placeholder = 'Paste a save code here, then tap Import again'; code.focus(); return; } const d = importSave(code.value); if (d) { data = d; save(data); applySettings(); showMenu(resume); } else alertBox('Import failed', 'That save code is not valid.', [{ label: 'OK' }]); });
  on('defs', 'click', () => alertBox('Restore default settings?', 'Your progress is kept. Only settings change.', [{ label: 'Cancel' }, { label: 'Restore', cb: () => { data.settings = { ...defaults().settings }; applySettings(); save(data); showMenu(resume); } }]));
  on('rst', 'click', () => alertBox('Reset all progress?', 'Stars, gifts, achievements and stats will be erased. This cannot be undone.', [{ label: 'Cancel' }, { label: 'Reset', style: 'destructive', cb: () => { data = reset(); applySettings(); showMenu(false); } }]));
  on('whatsnew', 'click', () => alertBox(`What’s new in ${APP_VERSION}`, 'Tabbed iPhone-style menus, character picker, third person and drone view, mobile mode, the Kermit Tyree farm map and 100+ interface refinements.', [{ label: 'Nice' }]));
}
function haptic(ms = 8) { if (data.settings.haptics) navigator.vibrate?.(ms); }
interface AlertAction { label: string; style?: 'destructive'; cb?: () => void }
function alertBox(title: string, msg: string, actions: AlertAction[]) {
  const el = $('alert'); el.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-label="${esc(title)}"><div class="dt">${esc(title)}</div><div class="dm">${esc(msg)}</div><div class="da ${actions.length > 2 ? 'stack' : ''}">${actions.map((a, i) => `<button data-i="${i}" class="${a.style ?? ''}">${esc(a.label)}</button>`).join('')}</div></div>`; el.classList.remove('hidden');
  el.querySelectorAll<HTMLElement>('button').forEach(b => (b.onclick = () => { el.classList.add('hidden'); actions[Number(b.dataset.i)].cb?.(); })); (el.querySelector('button:last-child') as HTMLElement)?.focus();
}

// ---- HUD helpers ----
function drawMinimap(targets: THREE.Vector3[]) {
  const W = 300, C = 150, scale = C / 60; mctx.clearRect(0, 0, W, W); mctx.save(); mctx.beginPath(); mctx.rect(2, 2, W - 4, W - 4); mctx.clip(); mctx.fillStyle = '#0b1a30'; mctx.fillRect(0, 0, W, W);
  const px = player.pos.x, pz = player.pos.z; const proj = (x: number, z: number) => { const dx = x - px, dz = z - pz; const d = Math.hypot(dx, dz); const rel = Math.atan2(dx, -dz) + player.yaw; return [C + Math.sin(rel) * d * scale, C - Math.cos(rel) * d * scale]; };
  mctx.fillStyle = '#4a5a7a'; for (const o of world!.obstacles) { const [x, y] = proj(o.x, o.z); if (Math.abs(x - C) > 180 || Math.abs(y - C) > 180) continue; const rr = Math.max(3, Math.max(o.hw, o.hd) * scale); mctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  mctx.fillStyle = '#ff7eb6'; world!.gifts.forEach(g => { if (!g.visible) return; const [x, y] = proj(g.position.x, g.position.z); mctx.fillRect(x - 3, y - 3, 6, 6); });
  if (world!.golden.visible) { const [x, y] = proj(world!.golden.position.x, world!.golden.position.z); mctx.fillStyle = '#ffd700'; mctx.fillRect(x - 5, y - 5, 10, 10); }
  mctx.fillStyle = '#0a84ff'; targets.forEach(t => { let [x, y] = proj(t.x, t.z); const dx = x - C, dy = y - C, d = Math.hypot(dx, dy); if (d > C - 12) { const k = (C - 12) / Math.max(Math.abs(dx), Math.abs(dy)); x = C + dx * k; y = C + dy * k; } mctx.fillRect(x - 7, y - 7, 14, 14); });
  { const nx = C + Math.sin(player.yaw) * (C - 16), ny = C - Math.cos(player.yaw) * (C - 16); mctx.fillStyle = '#ff453a'; mctx.font = 'bold 22px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('N', nx, ny); }
  mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(C, C - 10); mctx.lineTo(C + 7, C + 8); mctx.lineTo(C - 7, C + 8); mctx.closePath(); mctx.fill(); mctx.restore();
}

// ---- main loop ----
let lastHeading = -1; let crackleT = 0; let santaCool = 0; let last = performance.now(), time = 0, fpsAcc = 0, fpsN = 0, slowFor = 0, saveTimer = 0;
function frame(now: number) {
  requestAnimationFrame(frame); const rawDt = (now - last) / 1000; const dt = Math.min(0.05, rawDt); last = now;
  if (!renderer || !world || !def) return; time += dt; fpsAcc += rawDt; fpsN++; const animT = data.settings.look === 'storybook' ? Math.floor(time * 12) / 12 : data.settings.look === 'claymation' ? Math.floor(time * 10) / 10 : time; if (gradePass) gradePass.uniforms.time.value = time;
  if (fpsAcc > 0.5) { const fps = fpsN / fpsAcc; if (data.settings.showFps) fpsEl.textContent = `${fps.toFixed(0)} fps · ${world.lights.count} lights · ${quality}`;
    if (!paused && data.settings.adaptive && fps < 28) slowFor += fpsAcc; else slowFor = 0;
    if (slowFor > 4 && quality !== 'potato') { quality = stepDown(quality); data.settings.quality = quality; save(data); slowFor = 0; const qc = QUALITY[quality]; if (qc.bloom === 0) { composer?.dispose(); composer = null; bloom = null; } if (qc.shadowMap === 0 && world) world.sun.castShadow = false; resize(); toast(`Performance: lowered to ${qc.label}. Re-enter the display for the full change.`, 3500); }
    fpsAcc = 0; fpsN = 0; }
  if (!paused) {
    const fp = tour ? tour.look : player.pos; if (world.sun.castShadow) { world.sun.position.set(fp.x - 50, 110, fp.z + 40); world.sun.target.position.set(fp.x, 0, fp.z); }
    if (tour) { tour.update(dt); tour.apply(camera); if (tour.done) endTour(true); } else player.update(dt, world.obstacles, world.size);
    cast.suppress = !!tour; cast.update(dt, animT, player, camera, world.obstacles, world.size, castRand); music.tick(); world.focus.copy(player.pos); world.update(animT); crackleT -= dt; if (crackleT <= 0 && !tour) { crackleT = 0.25; if (world.houses.some(h => Math.hypot(h.x - player.pos.x, h.z - player.pos.z) < 14) && Math.random() < 0.3) music.sfx('crackle'); } if (world.santa && !tour) { santaCool -= dt; if (santaCool <= 0 && Math.hypot(player.pos.x - world.santa.x, player.pos.z - world.santa.z) < 4.5) { santaCool = 25; toast('🎅 Santa Kermit: “Merry Christmas! Have a candy cane!” 🍬', 3500); music.sfx('pickup'); if (!santaDone) { santaDone = true; addCandy(CANDY.santa); } } } if (!tour) { if (cast.view === 'drone' && droneAuto) { if (!droneStarted) { droneStarted = true; droneAuto.reset(camera); } droneAuto.update(dt, camera); } else if (cast.view === 'fly') droneFly.update(dt, player, camera, world.size); } bursts?.update(dt); data.stats.playSeconds += dt; saveTimer += dt; if (saveTimer > 20) { saveTimer = 0; save(data); }
    if (!tour) {
    const fov = data.settings.fov + (player.sprinting && player.speed > 0 && !data.settings.reducedMotion ? 6 : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix();
    const pad = player.gamepad(); if (pad.a && !(window as any).__padA) { active?.press?.('Space'); active?.click?.(1); } (window as any).__padA = pad.a;
    // passive gifts
    world.gifts.forEach((g, i) => { if (g.visible && Math.hypot(g.position.x - player.pos.x, g.position.z - player.pos.z) < 1.7) { g.visible = false; bursts?.burst(g.position, 0xff7eb6); giftsRound.add(i); data.giftsFound[def!.id] = [...giftsRound]; data.stats.gifts++; addCandy(CANDY.gift); music.sfx('pickup'); toast(`🎁 Gift ${giftsRound.size}/20 · +${CANDY.gift} 🍬`); if (giftsRound.size === 20) toast('All gifts found here! Look for the golden one 🌟', 3500); checkAchievements(); } });
    if (world.golden.visible && Math.hypot(world.golden.position.x - player.pos.x, world.golden.position.z - player.pos.z) < 2.2) { world.golden.visible = false; bursts?.burst(world.golden.position, 0xffd700, 60); data.goldenFound.push(def.id); data.stats.golden++; addCandy(CANDY.golden); music.sfx('win'); toast(`🌟 Golden gift found! +${CANDY.golden} 🍬`, 3000); checkAchievements(); }
    if (active) { active.update(dt); if (active.done) finishMinigame(); }
    tutorialTick(); effectsTick(dt, now); questTick(now, time); momentsTick(now, time); secretTick(now); eventsTick(dt, now); if (noseLight) noseLight.position.set(player.pos.x, player.pos.y + 0.2, player.pos.z); objTimer -= dt; if (objTimer <= 0) { objTimer = 0.25; updateObjective(); }
    if (player.pos.distanceTo(lastPos) > 0.05) { idleT = 0; lastPos.copy(player.pos); } else idleT += dt; nudgeCool -= dt;
    if (idleT > (active ? 28 : 20) && nudgeCool <= 0) { nudgeCool = 60; idleT = 0; toast(active ? `💡 ${active.hint}` : `💡 ${tut ? TUTORIAL[tut.step].text(mobile) : currentObjective().text}`, 4500); }
    }
    chargeEl.firstElementChild && ((chargeEl.firstElementChild as HTMLElement).style.width = downAt ? `${Math.min(100, (performance.now() - downAt) / 7)}%` : '0');
  }
  if (wantShot) { wantShot = false; photoQuestCheck(); { const fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); haptic(15); } (composer ?? { render: () => renderer.render(world!.scene, camera) }).render(); canvas.toBlob(b => { if (!b) return; const file = new File([b], `tis-the-season-${def!.id}.png`, { type: 'image/png' }); const nv = navigator as unknown as { canShare?: (d: unknown) => boolean; share?: (d: unknown) => Promise<void> }; if (mobile && nv.canShare?.({ files: [file] })) { void nv.share!({ files: [file], title: 'Tis the Season' }).catch(() => {}); data.stats.photos++; checkAchievements(); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `tis-the-season-${def!.id}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); data.stats.photos++; toast('📸 Photo saved'); checkAchievements(); }); }
  const finale = now < finaleUntil; const flash = data.settings.reducedMotion ? 0 : Math.sin(time * 8) * 0.3;
  world.lights.update(time, music.position(time), finale ? 1.5 + flash : 1 + (data.settings.look !== 'classic' && !data.settings.reducedMotion ? Math.sin(time * 0.8) * 0.05 : 0)); if (bloom) bloom.strength = finale ? QUALITY[quality].bloom * 1.5 : QUALITY[quality].bloom;
  const targets = active ? active.targetPositions() : tour || paused ? [] : objTargets;
  { const h = Math.round(((-player.yaw * 180 / Math.PI) % 360 + 360) % 360 / 5) * 5; if (h !== lastHeading) { lastHeading = h; const L = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']; let html = ''; for (let d = -60; d <= 60; d += 15) { const a = ((h + d) % 360 + 360) % 360; const card = a % 45 === 0 ? L[a / 45] : ''; html += `<span class="${card ? 'c' : ''}${d === 0 ? ' mid' : ''}">${card || (a % 15 === 0 ? '·' : '')}</span>`; } $('compass').innerHTML = `<div class="cr">${html}</div><div class="ch">${h}°</div>`; } }
  topEl.textContent = mobile ? `${def.name} · ★ ${sceneStars(def.id)}/${def.minigames.length * 3} · 🎁 ${giftsRound.size}/20 · 🍬 ${data.stats.candy}` : `${def.name} · ★ ${sceneStars(def.id)}/${def.minigames.length * 3} · 🎁 ${giftsRound.size}/20 · 🍬 ${data.stats.candy} · [${def.minigames.map((m, i) => `${i + 1}:${MINIGAME_INFO[m].title}${(data.stars[def!.id]?.[m] ?? 0) ? ' ✔' : ''}`).join('  ')}]`;
  { const full = active ? active.status() + (active.best !== undefined ? ` · best ${fmt(active.best)}` : '') : 'Free exploration — press 1-' + def.minigames.length + ' to play a minigame · find gifts 🎁'; goalEl.textContent = mobile && active ? (() => { const p = full.split(' · '); return [p[0], p[1], p[p.length - 1]].filter((v, i, a) => v && a.indexOf(v) === i).join(' · '); })() : mobile ? 'Free roam · 🎮 picks a minigame' : full; }
  $('tRetry').classList.toggle('show', !!active); $('tAct').textContent = active?.id === 'light-sync' ? 'Beat' : active?.id === 'light-builder' ? 'Plant' : active?.id === 'snowball-targets' ? 'Throw' : active?.id === 'photo-quest' ? 'Shoot' : 'Act';
  tbar.style.width = active && !active.done ? `${Math.max(0, active.timeLeft / active.totalTime) * 30}vw` : '0'; goalEl.style.color = active && active.timeLeft < 10 && !active.done ? '#ff8c8c' : '#fff'; hintEl.textContent = active ? active.hint : '';
  beatEl.style.display = active?.id === 'light-sync' ? 'block' : 'none'; if (active?.id === 'light-sync') { const p = (music.position(time) / 2) % 1; beatEl.style.transform = `scale(${1.8 - p * 0.8})`; beatEl.style.opacity = String(0.3 + p * 0.7); }
  if (targets.length && !paused) { let best = targets[0], bd = 1e9; for (const t of targets) { const d = Math.hypot(t.x - player.pos.x, t.z - player.pos.z); if (d < bd) { bd = d; best = t; } } const rel = (Math.atan2(best.x - player.pos.x, -(best.z - player.pos.z)) + player.yaw) * 180 / Math.PI; arrow.style.opacity = '1'; arrow.style.transform = `rotate(${rel}deg)`; distEl.textContent = bd >= 1000 ? `${(bd / 1000).toFixed(1)} km` : `${bd.toFixed(0)} m`; } else { arrow.style.opacity = '0'; distEl.textContent = ''; }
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
  overlayBox.innerHTML = `<div class="appico" aria-hidden="true">🎄</div><h1>Tis the Season</h1><p>Christmas light tours · ${scenes.length} displays and ${CHARACTERS.length} characters</p><p style="font-size:14px">Best with headphones. Stylized recreations, not surveyed replicas.</p><button id="play">${pre ? 'Play: ' + esc(pre.name) : 'Continue'}</button><button class="sec" id="titleMenu">All displays and characters</button><div class="ver">Version ${APP_VERSION}</div>`; $('titleMenu').onclick = () => { titleSnow(false); music.init(); music.ctx?.resume(); overlay.classList.add('hidden'); showMenu(false); };
  $('play').onclick = () => { titleSnow(false); music.init(); music.ctx?.resume(); if (device.isIOS) unlockIOSAudio(); if (mobile && !device.isIOS) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions).catch(() => {}); if (mobile && innerHeight > innerWidth) banner('Landscape gives the best view. Rotate your phone and turn off rotation lock.', 'rot'); if (device.isIOS && !device.isStandalone) setTimeout(() => banner('For full screen: tap Share, then Add to Home Screen.', 'a2hs'), 4000); overlay.classList.add('hidden'); if (pre) startScene(pre); else showMenu(false); };
}
if (renderer) title();
(window as any).__oneshotd = { quests: () => quests, completeQuest, activateQuest, scenes, startScene: (id: string, tourMode = false) => startScene(scenes.find(s => s.id === id)!, { tour: tourMode }), startMinigame, state: () => ({ def, world, active, player, paused }), cast, camera };
