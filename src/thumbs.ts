import * as THREE from 'three';
import { buildCharacter } from './characters';

/** Renders each character's sprite into a small transparent PNG so the selection list can show who is who. Cached for the session. */
const S = 128; const cache = new Map<string, string>(); const queued = new Set<string>(); let queue: string[] = []; let running = false; let sc: THREE.Scene | null = null, cam: THREE.PerspectiveCamera | null = null, rt: THREE.WebGLRenderTarget | null = null, cv: HTMLCanvasElement | null = null;
export const thumbOf = (id: string) => cache.get(id);

function ensure() {
  if (sc) return; sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x7080a8, 1.9)); const key = new THREE.DirectionalLight(0xfff0dd, 2.6); key.position.set(-2, 3, 4); sc.add(key); const fill = new THREE.DirectionalLight(0xaecbff, 0.8); fill.position.set(3, 1, -2); sc.add(fill);
  cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100); rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, format: THREE.RGBAFormat }); rt.texture.colorSpace = THREE.SRGBColorSpace; cv = document.createElement('canvas'); cv.width = cv.height = S;
}
function renderOne(r: THREE.WebGLRenderer, id: string): string | null {
  ensure(); const rig = buildCharacter(id, 0.6); const g = rig.group; g.rotation.y = 0.45; sc!.add(g); g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g); const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()); const h = Math.max(size.y, size.x * 0.95, 0.4);
  const dist = (h / 2) / Math.tan(THREE.MathUtils.degToRad(14)) * 1.18 + size.z / 2; cam!.position.set(c.x, c.y + size.y * 0.02, c.z + dist); cam!.lookAt(c.x, c.y, c.z);
  const prevRT = r.getRenderTarget(), prevColor = new THREE.Color(), prevAlpha = r.getClearAlpha(); r.getClearColor(prevColor); const prevAuto = r.autoClear;
  r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.autoClear = true; r.render(sc!, cam!); const buf = new Uint8Array(S * S * 4); r.readRenderTargetPixels(rt!, 0, 0, S, S, buf);
  r.setRenderTarget(prevRT); r.setClearColor(prevColor, prevAlpha); r.autoClear = prevAuto;
  const ctx = cv!.getContext('2d')!; const img = ctx.createImageData(S, S); for (let y = 0; y < S; y++) img.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); ctx.putImageData(img, 0, 0);
  sc!.remove(g); g.traverse(o => { (o as THREE.Mesh).geometry?.dispose?.(); }); return cv!.toDataURL('image/png');
}
/** Queue characters (current list first); onReady fires as each thumbnail finishes, a few per tick so the menu stays responsive. */
export function requestThumbs(r: THREE.WebGLRenderer | undefined, ids: string[], onReady: (id: string, url: string) => void) {
  if (!r) return; const fresh = ids.filter(i => !cache.has(i) && !queued.has(i)); fresh.forEach(i => queued.add(i)); queue = [...fresh, ...queue.filter(q => !fresh.includes(q))];
  ids.forEach(i => { const u = cache.get(i); if (u) onReady(i, u); }); if (running) return; running = true;
  const step = () => { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 24) { const id = queue.shift()!; try { const u = renderOne(r, id); if (u) { cache.set(id, u); onReady(id, u); } } catch { /* thumbnails are optional */ } } if (queue.length) setTimeout(step, 8); else running = false; };
  setTimeout(step, 0);
}
