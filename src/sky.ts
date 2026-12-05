import * as THREE from 'three';
import stars from '../data/stars.json';
import { mulberry32 } from './rng';
import { glowTexture } from './textures';

/** Real night sky: bright-star catalog positions (J2000, magnitude <= 6) turned into altitude/azimuth for a place and time. No constellation lines are drawn. */
const D2R = Math.PI / 180;
export const OBSERVE = { year: 2026, month: 12, day: 24, localHour: 21 }; // Christmas Eve, 9 pm local mean solar time

export function julianDate(y: number, m: number, d: number, utHours: number) { return 367 * y - Math.floor(7 * (y + Math.floor((m + 9) / 12)) / 4) + Math.floor(275 * m / 9) + d + 1721013.5 + utHours / 24; }
export const jdAt = (lonDeg: number) => julianDate(OBSERVE.year, OBSERVE.month, OBSERVE.day, OBSERVE.localHour - lonDeg / 15);
export function lstDeg(lonDeg: number, jd: number) { const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0); return (((gmst + lonDeg) % 360) + 360) % 360; }
/** Equatorial (degrees) to a world-space unit vector plus altitude. World axes: -Z is north, +X is east, +Y is up. */
export function equatorialToWorld(raDeg: number, decDeg: number, latDeg: number, lst: number) {
  const H = (lst - raDeg) * D2R, dec = decDeg * D2R, lat = latDeg * D2R;
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(H); const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H)); // from north, toward east
  return { x: Math.cos(alt) * Math.sin(az), y: Math.sin(alt), z: -Math.cos(alt) * Math.cos(az), altDeg: alt / D2R, azDeg: ((az / D2R) % 360 + 360) % 360 };
}
/** Approximate star color from the B-V index (blackbody fit). */
export function bvToRgb(bv: number): [number, number, number] {
  const b = Math.max(-0.4, Math.min(2, bv)); const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62)); const t = T / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592); const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const bl = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; const c = (v: number) => Math.max(0, Math.min(255, v)) / 255;
  const out: [number, number, number] = [c(r), c(g), c(bl)]; const l = (out[0] + out[1] + out[2]) / 3; return out.map(v => l + (v - l) * 0.75 + 0.1) .map(v => Math.min(1, v)) as [number, number, number]; // soften saturation like the eye does
}
/** Simplified lunar position and phase (Schlyter low-precision elements, about 1 to 2 degrees accuracy). */
export function moonAndSun(jd: number) {
  const d = jd - 2451543.5; const rad = (x: number) => ((x % 360) + 360) % 360 * D2R;
  const N = rad(125.1228 - 0.0529538083 * d), i = 5.1454 * D2R, w = rad(318.0634 + 0.1643573223 * d), e = 0.0549, M = rad(115.3654 + 13.0649929509 * d);
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M)); for (let k = 0; k < 5; k++) E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xv = 60.2666 * (Math.cos(E) - e), yv = 60.2666 * Math.sqrt(1 - e * e) * Math.sin(E); const v = Math.atan2(yv, xv), r = Math.hypot(xv, yv);
  const xh = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(i)), yh = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(i)), zh = r * Math.sin(v + w) * Math.sin(i);
  const moonLon = Math.atan2(yh, xh); const eps = (23.4393 - 3.563e-7 * d) * D2R;
  const ye = yh * Math.cos(eps) - zh * Math.sin(eps), ze = yh * Math.sin(eps) + zh * Math.cos(eps);
  const moonRA = (Math.atan2(ye, xh) / D2R + 360) % 360, moonDec = Math.atan2(ze, Math.hypot(xh, ye)) / D2R;
  const Ms = rad(356.047 + 0.9856002585 * d), ws = rad(282.9404 + 4.70935e-5 * d), es = 0.016709 - 1.151e-9 * d; let Es = Ms + es * Math.sin(Ms) * (1 + es * Math.cos(Ms)); for (let k = 0; k < 4; k++) Es = Es - (Es - es * Math.sin(Es) - Ms) / (1 - es * Math.cos(Es));
  const sunV = Math.atan2(Math.sqrt(1 - es * es) * Math.sin(Es), Math.cos(Es) - es); const sunLon = sunV + ws; const sxe = Math.cos(sunLon), sye = Math.sin(sunLon) * Math.cos(eps), sze = Math.sin(sunLon) * Math.sin(eps);
  const sunRA = (Math.atan2(sye, sxe) / D2R + 360) % 360, sunDec = Math.atan2(sze, Math.hypot(sxe, sye)) / D2R;
  const elong = moonLon - sunLon; return { moonRA, moonDec, sunRA, sunDec, illuminated: (1 - Math.cos(elong)) / 2 };
}
const galToEq = (lDeg: number, bDeg: number) => { const l = lDeg * D2R, b = bDeg * D2R, dN = 27.12825 * D2R, aN = 192.85948, lN = 122.93192 * D2R; const dec = Math.asin(Math.sin(b) * Math.sin(dN) + Math.cos(b) * Math.cos(dN) * Math.cos(lN - l)); const ra = aN + Math.atan2(Math.cos(b) * Math.sin(lN - l), Math.sin(b) * Math.cos(dN) - Math.cos(b) * Math.sin(dN) * Math.cos(lN - l)) / D2R; return { ra: ((ra % 360) + 360) % 360, dec: dec / D2R }; };

export interface SkyData { n: number; pos: Float32Array; mag: Float32Array; col: Float32Array; phase: Float32Array; mw: Float32Array; mwCol: Float32Array; moon: { dir: THREE.Vector3; sun: THREE.Vector3; altDeg: number; illuminated: number } }
/** Compute everything needed to draw the sky for a place. Pure data (no GPU), so it can be tested. */
export function computeSky(latDeg: number, lonDeg: number, maxMag = 6, milkyCount = 9000): SkyData {
  const jd = jdAt(lonDeg), lst = lstDeg(lonDeg, jd); const R = 600; const rows = (stars as number[][]).filter(s => s[2] <= maxMag);
  const keep = rows.map(s => ({ s, w: equatorialToWorld(s[0], s[1], latDeg, lst) })).filter(o => o.w.altDeg > -2);
  const n = keep.length; const pos = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3), phase = new Float32Array(n); const rnd = mulberry32(7);
  keep.forEach((o, i) => { pos[i * 3] = o.w.x * R; pos[i * 3 + 1] = o.w.y * R; pos[i * 3 + 2] = o.w.z * R; mag[i] = o.s[2]; const c = bvToRgb(o.s[3]); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; phase[i] = rnd() * 6.28; });
  // Milky Way: faint points scattered along the galactic plane, densest toward the galactic center, then placed like the stars
  const mwPos: number[] = [], mwCol: number[] = []; const g = mulberry32(99); let tries = 0;
  while (mwPos.length < milkyCount * 3 && tries++ < milkyCount * 12) {
    const l = g() * 360, lw = l > 180 ? l - 360 : l; if (g() > 0.3 + 0.7 * Math.exp(-Math.pow(lw / 55, 2))) continue;
    const sigma = 4 + 6 * Math.exp(-Math.pow(lw / 40, 2)); const b = (g() + g() + g() - 1.5) * 2 * sigma; const eq = galToEq(l, b); const w = equatorialToWorld(eq.ra, eq.dec, latDeg, lst); if (w.altDeg < 0) continue;
    mwPos.push(w.x * R, w.y * R, w.z * R); const warm = Math.exp(-Math.pow(lw / 45, 2)); mwCol.push(0.5 + 0.5 * warm, 0.58 + 0.3 * warm, 0.8 - 0.1 * warm);
  }
  const ms = moonAndSun(jd); const mw = equatorialToWorld(ms.moonRA, ms.moonDec, latDeg, lst), sw = equatorialToWorld(ms.sunRA, ms.sunDec, latDeg, lst);
  return { n, pos, mag, col, phase, mw: new Float32Array(mwPos), mwCol: new Float32Array(mwCol), moon: { dir: new THREE.Vector3(mw.x, mw.y, mw.z), sun: new THREE.Vector3(sw.x, sw.y, sw.z), altDeg: mw.altDeg, illuminated: ms.illuminated } };
}

/** Add the sky to a scene. Returns an update function for twinkling. */
export function buildSky(scene: THREE.Scene, latDeg: number, lonDeg: number, maxMag: number, milkyCount: number) {
  const sky = computeSky(latDeg, lonDeg, maxMag, milkyCount); const objs: THREE.Object3D[] = [];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sky.pos, 3)); g.setAttribute('mag', new THREE.BufferAttribute(sky.mag, 1)); g.setAttribute('scol', new THREE.BufferAttribute(sky.col, 3)); g.setAttribute('ph', new THREE.BufferAttribute(sky.phase, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: 'attribute float mag; attribute vec3 scol; attribute float ph; uniform float t; varying vec3 c; varying float a; void main(){ float tw=0.88+0.12*sin(t*2.7+ph*5.0); float size=clamp(5.4-mag*0.95,1.3,9.0); float horizon=smoothstep(0.0,0.1,normalize(position).y); a=clamp(1.25-mag*0.17,0.22,1.0)*tw*horizon; c=scol; gl_PointSize=size*(0.9+0.1*tw); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 c; varying float a; void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p)*2.0; if(d>1.0) discard; float core=exp(-d*d*5.0); float glow=exp(-d*d*1.8)*(1.0-d); float k=clamp(core+0.35*glow,0.0,1.0); gl_FragColor=vec4(c*k, a*k); }' });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = -5; scene.add(pts); objs.push(pts);
  if (sky.mw.length) { const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(sky.mw, 3)); mg.setAttribute('color', new THREE.BufferAttribute(sky.mwCol, 3));
    const mm = new THREE.Points(mg, new THREE.PointsMaterial({ size: 1.7, vertexColors: true, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, fog: false })); mm.frustumCulled = false; mm.renderOrder = -6; scene.add(mm); objs.push(mm); }
  // the moon, in its real position and phase for that night
  if (sky.moon.altDeg > -1) {
    const R = 590, size = 7; const moon = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), new THREE.ShaderMaterial({ fog: false, uniforms: { sun: { value: sky.moon.sun.clone() } },
      vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n=normalize(mat3(modelMatrix)*normal); p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: 'uniform vec3 sun; varying vec3 n; varying vec3 p; void main(){ float lit=smoothstep(-0.02,0.12,dot(normalize(n),normalize(sun))); float m=0.78+0.12*sin(p.x*1.7)*sin(p.y*2.1+p.z)+0.08*sin(p.z*3.3+p.x); vec3 col=vec3(0.93,0.92,0.85)*m; gl_FragColor=vec4(col*lit+vec3(0.035,0.04,0.06)*(1.0-lit),1.0);} ' }));
    moon.position.copy(sky.moon.dir).multiplyScalar(R); moon.renderOrder = -4; scene.add(moon); objs.push(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xaac0ff, transparent: true, opacity: 0.22 * sky.moon.illuminated + 0.04, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.setScalar(70); halo.position.copy(moon.position); scene.add(halo); objs.push(halo);
  }
  return { sky, update: (t: number) => { mat.uniforms.t.value = t; } };
}
