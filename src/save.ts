import type { Look } from './cozy';
const KEY = 'oneshotd-save-v1';
import type { Quality } from './quality';
export type { Quality } from './quality';
export interface Settings { quality: Quality; volume: number; sensitivity: number; fov: number; invertY: boolean; difficulty: 'easy' | 'normal' | 'hard'; reducedMotion: boolean; showFps: boolean; adaptive: boolean; bigText: boolean; mobile: 'auto' | 'on' | 'off'; avatar: string; showMinimap: boolean; showCompass: boolean; crosshair: boolean; hudScale: number; reduceTransparency: boolean; boldText: boolean; defaultView: 'first' | 'third' | 'drone'; haptics: boolean; look: Look; mode: 'unlocked' | 'game'; unlockAll: boolean }
export interface Stats { playSeconds: number; gifts: number; golden: number; minigamesWon: number; throws: number; photos: number; candy: number; visits: Record<string, number> }
export interface SaveData { version: number; mobileSetupDone: boolean; stars: Record<string, Record<string, number>>; best: Record<string, number>; giftsFound: Record<string, number[]>; goldenFound: string[]; achievements: string[]; favorites: string[]; last: string | null; tutorialDone: boolean; seenHow: string[]; secrets: string[]; moments: string[]; quests: Record<string, string[]>; owned: string[]; fx: string[]; placed: Record<string, { t: string; x: number; z: number; r: number }[]>; decorSel: string; stats: Stats; settings: Settings }

export const defaults = (): SaveData => ({ version: 4, mobileSetupDone: false, stars: {}, best: {}, giftsFound: {}, goldenFound: [], achievements: [], favorites: [], last: null, tutorialDone: false, seenHow: [], secrets: [], moments: [], quests: {}, owned: [], fx: [], placed: {}, decorSel: 'tree',
  stats: { playSeconds: 0, gifts: 0, golden: 0, minigamesWon: 0, throws: 0, photos: 0, candy: 0, visits: {} },
  settings: { quality: 'medium', volume: 0.5, sensitivity: 1, fov: 70, invertY: false, difficulty: 'normal', reducedMotion: false, showFps: false, adaptive: true, bigText: false, mobile: 'auto', avatar: 'kermit-tyree-santa', showMinimap: true, showCompass: true, crosshair: true, hudScale: 1, reduceTransparency: false, boldText: false, defaultView: 'first', haptics: true, look: 'cozy', mode: 'unlocked', unlockAll: false } });

/** Merge unknown stored data over defaults so old saves keep working as fields are added. */
export function migrate(raw: unknown): SaveData {
  const d = defaults(); if (!raw || typeof raw !== 'object') return d; const r = raw as Partial<SaveData>;
  const out = { ...d, ...r, version: 4, stats: { ...d.stats, ...(r.stats ?? {}) }, settings: { ...d.settings, ...(r.settings ?? {}) } };
  if (!r.version || r.version < 4) out.settings.quality = 'medium'; // version 4 made Medium the default; older saves move to it once
  return out;
}
export function load(): SaveData { try { const r = localStorage.getItem(KEY); return r ? migrate(JSON.parse(r)) : defaults(); } catch { return defaults(); } }
export function save(d: SaveData) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } }
export function reset(): SaveData { try { localStorage.removeItem(KEY); } catch { /* ignore */ } return defaults(); }
export const exportSave = (d: SaveData) => btoa(unescape(encodeURIComponent(JSON.stringify(d))));
export function importSave(text: string): SaveData | null { try { return migrate(JSON.parse(decodeURIComponent(escape(atob(text.trim()))))); } catch { return null; } }
export function totalStars(d: SaveData) { return Object.values(d.stars).reduce((a, s) => a + Object.values(s).reduce((x, y) => x + y, 0), 0); }
