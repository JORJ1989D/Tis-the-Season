import * as THREE from 'three';
import { glowTexture, clayTexture } from './textures';

export type Look = 'cozy' | 'classic' | 'storybook' | 'claymation';
export const LOOKS: Look[] = ['cozy', 'classic', 'storybook', 'claymation'];
export const LOOK_DESC: Record<Look, string> = { cozy: 'Warm light, soft grain, handmade wobble and gentle motion.', classic: 'The original clean, crisp look.', storybook: 'Soft tones and stop-motion animation, like a puppet film.', claymation: 'Plasticine clay shading with thumbprints, soft studio light and 10 fps stop-motion animation.' };

/** Colour-grade settings per look, driven into the post-processing pass. */
export const GRADE: Record<Look, { warm: number; vig: number; grain: number; poster: number; sat: number }> = {
  cozy: { warm: 0.85, vig: 0.38, grain: 0.035, poster: 0, sat: 1 },
  classic: { warm: 0, vig: 0.12, grain: 0, poster: 0, sat: 1 },
  storybook: { warm: 0.6, vig: 0.45, grain: 0.05, poster: 0.55, sat: 1 },
  claymation: { warm: 0.55, vig: 0.28, grain: 0.02, poster: 0, sat: 1.22 }
};

/** Warm grade, vignette, film grain and optional posterize in one cheap full-screen pass (applied after tone mapping). */
export const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, time: { value: 0 }, warm: { value: 0.8 }, vig: { value: 0.35 }, grain: { value: 0.03 }, poster: { value: 0 }, sat: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, warm, vig, grain, poster, sat; varying vec2 vUv;
  void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb; float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, col * vec3(1.07, 1.0, 0.9), warm); col += warm * 0.03 * vec3(1.0, 0.55, 0.28) * (1.0 - l);
    col = mix(vec3(l), col, sat);
    vec2 d = vUv - 0.5; col *= 1.0 - vig * smoothstep(0.3, 0.85, length(d) * 1.3);
    float n = fract(sin(dot(vUv * vec2(1731.0, 977.0) + fract(time) * 31.0, vec2(12.9898, 78.233))) * 43758.5453); col += (n - 0.5) * grain;
    if (poster > 0.0) { float lv = mix(256.0, 7.0, poster); col = floor(col * lv + 0.5) / lv; }
    gl_FragColor = vec4(col, c.a); }`
};

/** Deterministic smooth-ish noise of a 3D position, so vertices that share a position move together and never tear. */
const nz = (x: number, y: number, z: number, s: number) => Math.sin(x * 1.7 + s) * Math.cos(z * 1.3 + s * 1.9) + Math.sin(y * 2.1 + x * 0.6 + s * 0.7) * 0.6;

/** Nudges the vertices of soft shapes (trees, bushes, snowmen, roofs, boxes) so nothing is a perfect primitive. Runs once per display. */
export function wobbleScene(scene: THREE.Scene, seed: number, strength = 1) {
  const done = new Set<string>(); let i = 0;
  scene.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.userData.keep) return; const g = m.geometry; if (done.has(g.uuid)) return; done.add(g.uuid);
    const t = g.type; const amp = t === 'SphereGeometry' ? 0.05 : t === 'ConeGeometry' ? 0.045 : t === 'CylinderGeometry' ? 0.03 : t === 'BoxGeometry' ? 0.012 : 0; if (!amp) return;
    const p = g.attributes.position as THREE.BufferAttribute; if (p.count > 4000) return; g.computeBoundingSphere(); const R = Math.max(0.2, g.boundingSphere?.radius ?? 1); if (R > 40 || (m.material as THREE.Material).side === THREE.BackSide) return; const s = seed * 0.013 + (i++) * 1.7;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const a = amp * strength * R; p.setXYZ(k, x + nz(x, y, z, s) * a, y + nz(z, x, y, s + 2) * a * 0.6, z + nz(y, z, x, s + 4) * a); }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  });
}

/** Soft snow drifts piled around the bases of houses and big trees, drawn as one instanced mesh. */
export function snowMounds(scene: THREE.Scene, obstacles: { x: number; z: number; hw: number; hd: number }[], seed: number, mat: THREE.Material, cap = 260) {
  const list = obstacles.filter(o => Math.max(o.hw, o.hd) >= 1.6).slice(0, cap); if (!list.length) return; const geo = new THREE.SphereGeometry(1, 12, 6); const mesh = new THREE.InstancedMesh(geo, mat, list.length * 2); const d = new THREE.Object3D(); let n = 0;
  list.forEach((o, i) => { for (let k = 0; k < 2; k++) { const r = Math.max(o.hw, o.hd) * (1.25 + k * 0.35); const a = (i * 2.399 + k * 2.1 + seed) % 6.283; d.position.set(o.x + Math.cos(a) * r * 0.25, -0.05, o.z + Math.sin(a) * r * 0.25); d.scale.set(r * (1 + 0.15 * Math.sin(i + k)), r * 0.1, r * (1 - 0.1 * Math.cos(i * 3 + k))); d.rotation.y = a; d.updateMatrix(); mesh.setMatrixAt(n++, d.matrix); } });
  mesh.count = n; mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
}

/** GPU-animated points that wrap around a focus point: used for ground sparkles and a near layer of big snowflakes. */
export function wrappedPoints(count: number, box: number, kind: 'sparkle' | 'flake', size: number) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count); for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * box; pos[i * 3 + 1] = kind === 'sparkle' ? 0.05 + Math.random() * 0.12 : Math.random() * 26; pos[i * 3 + 2] = (Math.random() - 0.5) * box; seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uBox: { value: box }, uSize: { value: size }, uMap: { value: glowTexture() } };
  const mat = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float aSeed; uniform float uTime, uBox, uSize; uniform vec2 uCenter; varying float vA;
      void main(){ vec3 p = position; ${kind === 'flake' ? 'p.y = mod(p.y - uTime * (1.2 + aSeed * 1.6), 26.0); p.x += sin(uTime * 0.6 + aSeed * 40.0) * 1.2; p.z += cos(uTime * 0.5 + aSeed * 31.0) * 1.2; vA = 0.75;' : 'float tw = pow(max(0.0, sin(uTime * (1.2 + aSeed * 3.0) + aSeed * 60.0)), 10.0); vA = tw;'}
        p.x = mod(p.x - uCenter.x + uBox * 0.5, uBox) - uBox * 0.5 + uCenter.x; p.z = mod(p.z - uCenter.y + uBox * 0.5, uBox) - uBox * 0.5 + uCenter.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(26.0, uSize * (${kind === 'flake' ? '1.0 + aSeed' : '0.6 + vA'}) * (60.0 / max(1.0, -mv.z))); }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(${kind === 'flake' ? 'vec3(0.9, 0.95, 1.0)' : 'vec3(1.0, 0.95, 0.8)'} * t.a * vA, t.a * vA); }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; return { pts, uniforms };
}

/** Rising puffs for chimneys and steaming cocoa. Additive points with vertex-colour fade, all in one draw call. */
export function makeSmoke(scene: THREE.Scene, emitters: THREE.Vector3[], per: number, tint: THREE.Color, rise: number, size: number) {
  const n = emitters.length * per; if (!n) return { update: (_t: number, _w = 0) => {} };
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })); pts.frustumCulled = false; scene.add(pts);
  const seeds = Array.from({ length: n }, (_, i) => (i * 0.6180339) % 1);
  return { update(t: number, wind = 0.6) { for (let e = 0; e < emitters.length; e++) for (let k = 0; k < per; k++) { const i = e * per + k, s = seeds[i]; const ph = (t * 0.12 + k / per + s * 0.2) % 1; const em = emitters[e]; pos[i * 3] = em.x + Math.sin(ph * 5 + s * 20) * 0.35 * ph + wind * ph * ph * 4; pos[i * 3 + 1] = em.y + ph * rise; pos[i * 3 + 2] = em.z + Math.cos(ph * 4 + s * 17) * 0.35 * ph; const f = Math.sin(ph * Math.PI) * 0.5; col[i * 3] = tint.r * f; col[i * 3 + 1] = tint.g * f; col[i * 3 + 2] = tint.b * f; } g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; } };
}

/** Turns standard materials into matte plasticine with a thumbprint bump, or restores them. Remembers the originals on the material. */
export function clayMat(m: THREE.Material, on: boolean) {
  const s = m as THREE.MeshStandardMaterial; if (!s.isMeshStandardMaterial) return;
  if (on) { if (s.userData.orig) return; s.userData.orig = { roughness: s.roughness, metalness: s.metalness, bumpMap: s.bumpMap, bumpScale: s.bumpScale, flatShading: s.flatShading }; s.roughness = 0.92; s.metalness = 0; const rep = s.map?.repeat.x ?? 1; const t = clayTexture(); if (rep > 1) { const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; s.bumpMap = c; } else s.bumpMap = t; s.bumpScale = 2.4; s.flatShading = false; s.needsUpdate = true; }
  else if (s.userData.orig) { Object.assign(s, s.userData.orig); delete s.userData.orig; s.needsUpdate = true; }
}
export function clayScene(scene: THREE.Scene, on: boolean) {
  const seen = new Set<THREE.Material>(); scene.traverse(o => { const m = o as THREE.Mesh; if ((m as unknown as THREE.InstancedMesh).isInstancedMesh && on) return; const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (!mat) return; for (const x of Array.isArray(mat) ? mat : [mat]) if (!seen.has(x)) { seen.add(x); clayMat(x, on); } });
}
