import type { SaveData } from './save';
export interface Achievement { id: string; name: string; desc: string; test(d: SaveData, scenesTotal: number): boolean }
const scenesDone = (d: SaveData) => Object.values(d.stars).filter(s => Object.keys(s).length >= 4 && Object.values(s).every(v => v > 0)).length;
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', name: 'First Light', desc: 'Win your first minigame', test: d => d.stats.minigamesWon >= 1 },
  { id: 'ten-wins', name: 'Warming Up', desc: 'Win 10 minigames', test: d => d.stats.minigamesWon >= 10 },
  { id: 'fifty-wins', name: 'Light Keeper', desc: 'Win 50 minigames', test: d => d.stats.minigamesWon >= 50 },
  { id: 'gifts-20', name: 'Gift Spotter', desc: 'Find 20 gifts', test: d => d.stats.gifts >= 20 },
  { id: 'gifts-100', name: 'Gift Collector', desc: 'Find 100 gifts', test: d => d.stats.gifts >= 100 },
  { id: 'golden', name: 'Golden Find', desc: 'Find a golden gift', test: d => d.stats.golden >= 1 },
  { id: 'scene-1', name: 'Tour Complete', desc: 'Complete every minigame in a display', test: d => scenesDone(d) >= 1 },
  { id: 'scene-10', name: 'World Traveler', desc: 'Complete 10 displays', test: d => scenesDone(d) >= 10 },
  { id: 'scene-100', name: 'Grand Tour', desc: 'Complete all displays', test: (d, n) => scenesDone(d) >= n },
  { id: 'visit-25', name: 'Wanderer', desc: 'Visit 25 displays', test: d => Object.keys(d.stats.visits).length >= 25 },
  { id: 'hour', name: 'Cozy Hour', desc: 'Play for one hour', test: d => d.stats.playSeconds >= 3600 },
  { id: 'snowballer', name: 'Snowballer', desc: 'Throw 100 snowballs', test: d => d.stats.throws >= 100 },
  { id: 'secret-1', name: 'Switch Hunter', desc: 'Find a hidden light switch', test: d => d.secrets.length >= 1 },
  { id: 'secret-5', name: 'Master of Switches', desc: 'Find 5 hidden light switches', test: d => d.secrets.length >= 5 },
  { id: 'helper-3', name: 'Good Neighbor', desc: 'Finish 3 character requests', test: d => Object.values(d.quests).reduce((a, q) => a + q.length, 0) >= 3 },
  { id: 'helper-15', name: 'Holiday Helper', desc: 'Finish 15 character requests', test: d => Object.values(d.quests).reduce((a, q) => a + q.length, 0) >= 15 },
  { id: 'moment-3', name: 'Showtime', desc: 'Trigger 3 flagship moments', test: d => d.moments.length >= 3 },
  { id: 'photographer', name: 'Photographer', desc: 'Take 5 photos with F', test: d => d.stats.photos >= 5 }
];
export function newlyUnlocked(d: SaveData, total: number): Achievement[] {
  const out = ACHIEVEMENTS.filter(a => !d.achievements.includes(a.id) && a.test(d, total)); out.forEach(a => d.achievements.push(a.id)); return out;
}
