import type { MinigameId } from './types';

/** How-to-play text for every minigame: goal, controls on each platform, scoring. */
export interface HowTo { goal: string; pc: string; touch: string; score: string }
export const HOWTO: Record<MinigameId, HowTo> = {
  'ornament-hunt': { goal: 'Hunt down hidden ornaments before the timer ends.', pc: 'Follow the Hot/Cold meter and walk into each faint beam. A blue arrow appears after 12 seconds of searching.', touch: 'Use the left stick and the Hot/Cold meter. A blue arrow appears after 12 seconds.', score: '3 rounds. Finish with more than half your time left for 3 stars. From round 2 a random mutator (fog, ice patches, drifting targets, less time or low gravity) changes the rules.' },
  'cocoa-run': { goal: 'Chase down the wandering cocoa mugs.', pc: 'Walk into each mug. Grab them within 6 seconds of each other for chain bonus time. Shift runs.', touch: 'Use the left stick and toggle Run. Chain pickups within 6 seconds for bonus time.', score: '3 rounds. Finish with more than half your time left for 3 stars.' },
  'snowball-targets': { goal: 'Pop every golden ring with snowballs, and avoid the red decoys (-5s).', pc: 'Hold the mouse button to charge, release to throw. Aim a little above far rings.', touch: 'Hold the Act button to charge, release to throw.', score: '3 rounds. Faster clears earn more stars.' },
  'light-sync': { goal: 'Keep the lights in time with the carol.', pc: 'Press SPACE when the pulsing ring is at its smallest.', touch: 'Tap the Beat button (or tap the screen) on the pulse.', score: 'Hit the beat to fill the meter. 5 in a row scores double; misses cost a point.' },
  'gift-delivery': { goal: 'Carry gifts from the green beacon to the red doorstep.', pc: 'Walk into the green beacon, then head to the red one. Carrying a gift slows you down.', touch: 'Left stick to walk. Carrying a gift slows you down.', score: '3 rounds with more gifts each time. Time left decides your stars.' },
  'wire-untangle': { goal: 'Reconnect the lights by touching the glowing nodes in order.', pc: 'Touch the biggest glowing node first, then the next biggest.', touch: 'Walk into the biggest node, then the next one.', score: '3 rounds with more nodes each time. Time left decides your stars.' },
  'sled-run': { goal: 'Dash through every glowing gate before the clock runs out.', pc: 'Hold Shift to sprint and run through the lit gate. A new one lights up each time.', touch: 'Toggle Run and steer through each lit gate.', score: '3 rounds with more gates each time. Time left decides your stars.' },
  'light-match': { goal: 'Repeat the pattern the pylons flash.', pc: 'Watch the pylons light up, then walk into them in the same order.', touch: 'Watch the pylons, then walk into them in the same order.', score: '3 rounds with longer patterns. A wrong pylon costs 5 seconds and replays the pattern.' },
  'light-builder': { goal: 'Plant a light tree on every glowing pad.', pc: 'Walk close to a pad and click to plant a tree.', touch: 'Walk close to a pad and tap the Act button to plant a tree.', score: '3 rounds with more pads each time. Time left decides your stars.' },
  'photo-quest': { goal: 'Photograph every pink diamond marker.', pc: 'Line the center dot up with a diamond (within about 55 m) and click.', touch: 'Aim the view at a diamond and tap the Shoot button.', score: '3 rounds. Misses cost nothing, but the timer keeps running.' }
};
export const howToText = (id: MinigameId, mobile: boolean): string => { const h = HOWTO[id]; return `${h.goal}\n\n${mobile ? h.touch : h.pc}\n\n${h.score}`; };

/** Steps of the interactive first-run tutorial, in order. */
export interface TutorialStep { key: 'move' | 'look' | 'gift' | 'view' | 'game'; text: (mobile: boolean) => string }
export const TUTORIAL: TutorialStep[] = [
  { key: 'move', text: m => (m ? 'Use the left stick to walk forward' : 'Walk around with W A S D (Shift runs)') },
  { key: 'look', text: m => (m ? 'Drag the right side of the screen to look around' : 'Move the mouse to look around') },
  { key: 'gift', text: () => 'Walk into a glowing gift 🎁 (follow the blue arrow)' },
  { key: 'view', text: m => (m ? 'Tap the 👁 button to change your camera view' : 'Press V to switch between first person, third person and drone') },
  { key: 'game', text: m => (m ? 'Tap 🎮 and start your first minigame' : 'Press 1 to start your first minigame') }
];

export interface ObjectiveInput {
  mobile: boolean; sceneName: string; hasSanta: boolean; santaDone: boolean;
  games: { id: MinigameId; title: string; index: number; stars: number }[];
  giftsLeft: number; goldenLeft: boolean; toured: boolean;
  bonus?: string; quest?: string; momentText?: string; helper?: string; secretLeft?: boolean;
}
export interface Objective { kind: 'bonus' | 'quest' | 'moment' | 'helper' | 'secret' | 'santa' | 'game' | 'gift' | 'golden' | 'tour' | 'done'; text: string }

/** Chooses the single most useful thing for the player to do next in free roam. */
export function pickObjective(o: ObjectiveInput): Objective {
  if (o.bonus) return { kind: 'bonus', text: o.bonus };
  if (o.quest) return { kind: 'quest', text: o.quest };
  if (o.momentText) return { kind: 'moment', text: o.momentText };
  if (o.hasSanta && !o.santaDone) return { kind: 'santa', text: 'Visit Santa Kermit by the cozy house for a candy cane 🍬' };
  const g = o.games.find(x => x.stars === 0);
  if (g) return { kind: 'game', text: `Play ${g.title}: ${o.mobile ? 'tap 🎮' : 'press ' + (g.index + 1)}` };
  if (o.helper) return { kind: 'helper', text: o.helper };
  if (o.giftsLeft > 0) return { kind: 'gift', text: `Find the glowing gifts 🎁 (${o.giftsLeft} left)` };
  if (o.goldenLeft) return { kind: 'golden', text: 'Find the golden gift 🌟 hidden in this display' };
  if (o.secretLeft) return { kind: 'secret', text: 'Find the hidden light switch. Listen for a hum near the edges of the map.' };
  if (!o.toured) return { kind: 'tour', text: `Take the landmark tour: ${o.mobile ? 'tap 🎥' : 'press T'}` };
  return { kind: 'done', text: `${o.sceneName} is complete. Open ☰ to visit another display` };
}

/** Candy-cane rewards: small, frequent and visible so the first minutes feel generous. */
export const CANDY = { gift: 1, golden: 5, star: 3, santa: 2, tutorial: 5, quest: 4, secret: 5, moment: 3, bonus: 3, wish: 2 };
/** Extra time multiplier that makes a game easier: a gentler first game and a safety net after repeated fails. */
export const assistScale = (anyStars: boolean, fails: number): number => (anyStars ? 1 : 1.4) * (1 + 0.25 * Math.min(3, fails));
