import { describe, it, expect } from 'vitest';
import scenes from '../data/scenes.json';
import { buildWorld } from '../src/world';

/** The player collides with each obstacle's box grown by 0.5, so test walkability the same way. */
describe('every display can be walked around', () => {
  it('the start point is open and connects to most of the map', () => {
    const bad: string[] = [];
    for (const s of scenes as any[]) {
      const w = buildWorld(s, 'low'); const blocked = (x: number, z: number) => Math.abs(x) >= w.size - 2 || Math.abs(z) >= w.size - 2 || w.obstacles.some(o => Math.abs(x - o.x) < o.hw + 0.5 && Math.abs(z - o.z) < o.hd + 0.5);
      const step = 1.5, n = Math.floor((w.size * 2) / step); const idx = (x: number, z: number) => [Math.round((x + w.size) / step), Math.round((z + w.size) / step)];
      const seen = new Uint8Array((n + 1) * (n + 1)); const [sx, sz] = idx(w.spawn.x, w.spawn.z); const q = [[sx, sz]]; seen[sz * (n + 1) + sx] = 1; let reach = 0, open = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) if (!blocked(i * step - w.size, j * step - w.size)) open++;
      while (q.length) { const [i, j] = q.pop()!; reach++; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > n || b > n || seen[b * (n + 1) + a]) continue; if (blocked(a * step - w.size, b * step - w.size)) continue; seen[b * (n + 1) + a] = 1; q.push([a, b]); } }
      if (blocked(w.spawn.x, w.spawn.z) || reach < open * 0.6 || reach < 3000) bad.push(`${s.id}: reach ${reach}/${open}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  }, 600000);
});
