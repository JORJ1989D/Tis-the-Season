import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 25 shapes x 10 finishes x 4 sizes = 1000 distinct bulb types. */
export const SHAPES = ['mini', 'c7', 'c9', 'raspberry', 'globe', 'pear', 'flame', 'icicle', 'snowflake', 'star5', 'teardrop', 'bell', 'heart', 'diamond', 'cube', 'tube', 'lantern', 'cone', 'ring', 'capsule', 'dodeca', 'star4', 'crescent', 'pinecone', 'pearl'] as const;
export const FINISHES = ['clear', 'frosted', 'ceramic', 'glitter', 'flame', 'cycle', 'neon', 'pastel', 'amber', 'iridescent'] as const;
export const SIZE_MUL = [0.7, 1, 1.45, 2.1];
export const SIZE_NAMES = ['petite', 'standard', 'large', 'jumbo'];
export const BULB_TYPES = SHAPES.length * FINISHES.length * SIZE_MUL.length; // 1000

export function decode(id: number) { const n = ((id % BULB_TYPES) + BULB_TYPES) % BULB_TYPES; return { shape: n % 25, finish: Math.floor(n / 25) % 10, size: Math.floor(n / 250) }; }
export const bulbName = (id: number) => { const d = decode(id); return `${SIZE_NAMES[d.size]} ${FINISHES[d.finish]} ${SHAPES[d.shape]}`; };

const lathe = (pts: [number, number][], seg = 8) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
function extrudeShape(shape: THREE.Shape, depth = 0.04) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -depth / 2); return g; }
function starShape(points: number, outer: number, inner: number) { const s = new THREE.Shape(); for (let i = 0; i < points * 2; i++) { const r = i % 2 ? inner : outer; const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); return s; }
function heartShape(k: number) { const s = new THREE.Shape(); s.moveTo(0, -0.12 * k); s.bezierCurveTo(-0.16 * k, 0, -0.14 * k, 0.12 * k, 0, 0.05 * k); s.bezierCurveTo(0.14 * k, 0.12 * k, 0.16 * k, 0, 0, -0.12 * k); return s; }
function crescentShape() { const s = new THREE.Shape(); s.absarc(0, 0, 0.13, -Math.PI * 0.45, Math.PI * 0.45, false); s.absarc(0.07, 0, 0.1, Math.PI * 0.4, -Math.PI * 0.4, true); return s; }
function build(shape: number): THREE.BufferGeometry {
  switch (SHAPES[shape]) {
    case 'mini': return new THREE.SphereGeometry(0.11, 6, 5);
    case 'c7': { const g = new THREE.SphereGeometry(1, 7, 6); g.scale(0.085, 0.15, 0.085); return g; }
    case 'c9': { const g = new THREE.SphereGeometry(1, 7, 6); g.scale(0.1, 0.21, 0.1); return g; }
    case 'raspberry': return new THREE.IcosahedronGeometry(0.13, 1);
    case 'globe': return new THREE.SphereGeometry(0.19, 8, 6);
    case 'pear': return lathe([[0, -0.14], [0.06, -0.1], [0.1, -0.02], [0.07, 0.08], [0.04, 0.16], [0.03, 0.2], [0, 0.2]]);
    case 'flame': return lathe([[0, -0.1], [0.07, -0.06], [0.08, 0.02], [0.05, 0.12], [0.02, 0.2], [0, 0.26]], 6);
    case 'icicle': { const g = new THREE.ConeGeometry(0.05, 0.36, 6); g.rotateX(Math.PI); return g; }
    case 'snowflake': { const parts = [0, 1, 2].map(i => { const b = new THREE.BoxGeometry(0.32, 0.035, 0.035); b.rotateZ(i * Math.PI / 3); return b; }); return mergeGeometries(parts)!; }
    case 'star5': return extrudeShape(starShape(5, 0.15, 0.065));
    case 'teardrop': return lathe([[0, -0.12], [0.07, -0.07], [0.09, 0], [0.05, 0.1], [0.01, 0.22], [0, 0.24]]);
    case 'bell': return lathe([[0, 0.12], [0.04, 0.1], [0.08, 0.02], [0.1, -0.08], [0.12, -0.1], [0.0, -0.1]]);
    case 'heart': return extrudeShape(heartShape(1));
    case 'diamond': { const g = new THREE.OctahedronGeometry(0.13); g.scale(0.8, 1.3, 0.8); return g; }
    case 'cube': return new THREE.BoxGeometry(0.17, 0.17, 0.17);
    case 'tube': return new THREE.CylinderGeometry(0.045, 0.045, 0.32, 6);
    case 'lantern': return new THREE.CylinderGeometry(0.09, 0.07, 0.22, 6);
    case 'cone': return new THREE.ConeGeometry(0.11, 0.24, 6);
    case 'ring': return new THREE.TorusGeometry(0.1, 0.032, 5, 10);
    case 'capsule': return new THREE.CapsuleGeometry(0.06, 0.14, 3, 6);
    case 'dodeca': return new THREE.DodecahedronGeometry(0.13);
    case 'star4': return extrudeShape(starShape(4, 0.17, 0.05));
    case 'crescent': return extrudeShape(crescentShape());
    case 'pinecone': { const g = new THREE.ConeGeometry(0.085, 0.26, 6, 3); g.rotateX(Math.PI); return g; }
    default: return new THREE.SphereGeometry(0.07, 6, 4);
  }
}
const geoCache = new Map<number, THREE.BufferGeometry>();
export function shapeGeometry(shape: number) { let g = geoCache.get(shape); if (!g) { g = build(shape); geoCache.set(shape, g); } return g; }
