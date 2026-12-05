import type { Show } from './characters';

/** Each show's characters share one ability, so choosing who to play changes how the game plays. */
export interface Ability { name: string; desc: string; speed: number; jump: number; light: boolean; time: number; rhythm: number; sight: boolean }
const base: Ability = { name: '', desc: '', speed: 1, jump: 1, light: false, time: 1, rhythm: 1, sight: false };
export const ABILITIES: Record<Show, Ability> = {
  farm: { ...base, name: 'Hometown Hero', desc: 'You walk and run 12% faster.', speed: 1.12 },
  rudolph: { ...base, name: 'Glowing Nose', desc: 'Your nose lights the way and reveals hidden switches from far away.', light: true },
  toy: { ...base, name: 'Wind-Up Dash', desc: 'You move 25% faster.', speed: 1.25 },
  otter: { ...base, name: 'Jug-Band Groove', desc: 'The beat window in Light Sync is 35% wider.', rhythm: 1.35 },
  carol: { ...base, name: 'Spirit Sight', desc: 'You see hidden things: Ornament Hunt arrows show at once and secrets glow.', sight: true },
  story: { ...base, name: 'Lucky Break', desc: 'Minigames give you 10% more time and you jump 20% higher.', time: 1.1, jump: 1.2 }
};
