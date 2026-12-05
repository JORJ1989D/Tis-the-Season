export type Archetype = 'tree' | 'street' | 'market' | 'garden' | 'zoo' | 'drive' | 'tower' | 'village' | 'square' | 'water' | 'castle' | 'farm';
export type MinigameId = 'ornament-hunt' | 'snowball-targets' | 'light-sync' | 'gift-delivery' | 'wire-untangle' | 'sled-run' | 'cocoa-run' | 'photo-quest' | 'light-match' | 'light-builder';
export interface SceneDef {
  id: string; index: number; name: string; place: string; country: string; region: string;
  archetype: Archetype; palette: 'warm' | 'cool' | 'multi'; note: string;
  basis: string; verified: boolean; sourceNote: string; lat: number; lon: number; seed: number; description: string; reference: string; carol: 'jingle-bells' | 'we-wish' | 'deck-the-halls'; bpm: number; difficulty: number; minigames: MinigameId[];
}
