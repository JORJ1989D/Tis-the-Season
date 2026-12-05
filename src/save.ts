const KEY = 'oneshotd-save-v1';
export interface SaveData { stars: Record<string, Record<string, number>>; settings: { quality: 'low' | 'medium' | 'high'; volume: number } }
export function load(): SaveData {
  try { const r = localStorage.getItem(KEY); if (r) return { stars: {}, settings: { quality: 'medium', volume: 0.5 }, ...JSON.parse(r) }; } catch { /* ignore */ }
  return { stars: {}, settings: { quality: 'medium', volume: 0.5 } };
}
export function save(d: SaveData) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } }
export function totalStars(d: SaveData) { return Object.values(d.stars).reduce((a, s) => a + Object.values(s).reduce((x, y) => x + y, 0), 0); }
