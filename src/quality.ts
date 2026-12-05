export type Quality = 'potato' | 'low' | 'medium' | 'high' | 'ultra' | 'supercomputer';
export const QUALITIES: Quality[] = ['potato', 'low', 'medium', 'high', 'ultra', 'supercomputer'];
export interface QualityCfg {
  label: string; pixelRatio: number; bloom: number; shadowMap: number; bulbCap: number; glow: boolean; snow: number; detail: number; beams: number; fog: number;
  terrainSeg: number; starMag: number; milkyWay: number; lightDensity: number; pointLights: boolean; npcs: number; sparkle: number; flakes: number;
}
/** Graphics presets from a very weak device up to a workstation. `detail` scales instanced map clutter, `lightDensity` scales bulbs per string. */
export const QUALITY: Record<Quality, QualityCfg> = {
  potato:        { label: 'Potato',        pixelRatio: 0.6, bloom: 0,    shadowMap: 0,    bulbCap: 2500,   glow: false, snow: 500,   detail: 0.08, beams: 0,  fog: 0.022, terrainSeg: 40,  starMag: 4.5, milkyWay: 0,     lightDensity: 0.5, pointLights: false, npcs: 0, sparkle: 0, flakes: 0 },
  low:           { label: 'Low',           pixelRatio: 1,   bloom: 0,    shadowMap: 0,    bulbCap: 7000,   glow: false, snow: 1500,  detail: 0.25, beams: 3,  fog: 0.014, terrainSeg: 80,  starMag: 5.0, milkyWay: 1500,  lightDensity: 0.7, pointLights: false, npcs: 2, sparkle: 300, flakes: 400 },
  medium:        { label: 'Medium',        pixelRatio: 1.5, bloom: 0.65, shadowMap: 1024, bulbCap: 20000,  glow: true,  snow: 4000,  detail: 0.6,  beams: 5,  fog: 0.009, terrainSeg: 120, starMag: 5.5, milkyWay: 5000,  lightDensity: 1,   pointLights: true, npcs: 5, sparkle: 900, flakes: 1200 },
  high:          { label: 'High',          pixelRatio: 2,   bloom: 0.9,  shadowMap: 2048, bulbCap: 50000,  glow: true,  snow: 9000,  detail: 1,    beams: 7,  fog: 0.007, terrainSeg: 180, starMag: 6.0, milkyWay: 9000,  lightDensity: 1.3, pointLights: true, npcs: 9, sparkle: 1800, flakes: 2600 },
  ultra:         { label: 'Ultra',         pixelRatio: 2,   bloom: 1.0,  shadowMap: 4096, bulbCap: 120000, glow: true,  snow: 20000, detail: 2,    beams: 9,  fog: 0.005, terrainSeg: 240, starMag: 6.0, milkyWay: 16000, lightDensity: 2,   pointLights: true, npcs: 14, sparkle: 3000, flakes: 4500 },
  supercomputer: { label: 'Supercomputer', pixelRatio: 3,   bloom: 1.15, shadowMap: 8192, bulbCap: 300000, glow: true,  snow: 40000, detail: 4,    beams: 12, fog: 0.0035, terrainSeg: 320, starMag: 6.0, milkyWay: 30000, lightDensity: 4,   pointLights: true, npcs: 24, sparkle: 5000, flakes: 8000 }
};
export const stepDown = (q: Quality): Quality => QUALITIES[Math.max(0, QUALITIES.indexOf(q) - 1)];
