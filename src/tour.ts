import * as THREE from 'three';
import type { World, Landmark, LandmarkKind } from './world';
import type { SceneDef } from './types';

const ease = (t: number) => t * t * (3 - 2 * t);
/** Generic captions about how each landmark kind is depicted in this recreation (not claims about the real site). */
export const BLURB: Record<LandmarkKind, string> = {
  intro: '',
  santa: 'A friendly Santa stands by the porch handing out candy canes to everyone who stops by.',
  garage: 'The garage door glows with rows of twinkling lights, with more wrapped around every corner.',
  barn: 'The barn roofline and doors are outlined in chasing lights, a landmark you can see from the lane.',
  inflatable: 'Dozens of glowing inflatables, from Santas and snowmen to penguins, reindeer and snow globes, fill the yard.',
  flagship: 'A hand-built centerpiece unique to this display, with its own scripted light show you can trigger by stepping into the glowing ring.',
  hillside: 'Rows of lights follow the contours of the hillside, with light trees and a giant tree outline above.',
  tree: 'Spirals of bulbs wind up the branches and pulse in time with the carol.',
  spire: 'Strings of light stream from the base to the tip and ripple upward on the beat.',
  arch: 'Arches of lights form a tunnel that waves with the music as you walk through.',
  sculpture: 'A sculpture drawn entirely in bulbs, flashing with the beat.',
  pond: 'A ring of lights traces the water and reflects across its surface.',
  plaza: 'The plaza at the heart of the display, ringed by lamps and stalls.',
  house: 'Rooflines, eaves and icicle strings are outlined in chasing lights.',
  stall: 'Market stalls with twinkling strings and wreaths on the counters.',
  hall: 'The largest building, its roofline and towers picked out in light.',
  edge: 'The edge of the grounds, where a fence of chasing lights marks the boundary.'
};
export interface Stop { lm: Landmark; cam: THREE.Vector3; look: THREE.Vector3; title: string; text: string }
export interface Hit { x: number; z: number; hw: number; hd: number }

/** Build the ordered stops for a scene tour. Pure data, so it is testable without a browser. */
export function planTour(world: Pick<World, 'landmarks' | 'obstacles' | 'size'>, def: SceneDef): Stop[] {
  const stops: Stop[] = []; let prev = new THREE.Vector3(0, 30, world.size - 10);
  const blocked = (x: number, z: number) => Math.abs(x) > world.size - 4 || Math.abs(z) > world.size - 4 || world.obstacles.some(o => Math.abs(x - o.x) < o.hw + 2.5 && Math.abs(z - o.z) < o.hd + 2.5);
  world.landmarks.forEach((lm, i) => {
    const toPrev = Math.atan2(prev.z - lm.pos.z, prev.x - lm.pos.x); let best: THREE.Vector3 | null = null, bestScore = -1e9;
    for (let k = 0; k < 16; k++) for (const mul of [1, 0.75, 0.55]) {
      const ang = toPrev + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8); const d = lm.dist * mul; const x = lm.pos.x + Math.cos(ang) * d, z = lm.pos.z + Math.sin(ang) * d;
      if (blocked(x, z)) continue; const score = -Math.abs(k) * 0.3 + mul * 2; if (score > bestScore) { bestScore = score; best = new THREE.Vector3(x, lm.height, z); }
    }
    const cam = best ?? new THREE.Vector3(THREE.MathUtils.clamp(lm.pos.x + lm.dist, -world.size + 6, world.size - 6), lm.height + 6, THREE.MathUtils.clamp(lm.pos.z + lm.dist, -world.size + 6, world.size - 6));
    const look = new THREE.Vector3(lm.pos.x, lm.focusY, lm.pos.z);
    const intro = lm.kind === 'intro';
    stops.push({ lm, cam, look, title: intro ? `${def.name}` : lm.label, text: intro ? `${def.note}. ${def.place}.` : BLURB[lm.kind] });
    prev = cam; void i;
  });
  return stops;
}

export class Tour {
  stops: Stop[]; i = -1; phase: 'fly' | 'dwell' = 'fly'; t = 0; dur = 1; done = false; pos = new THREE.Vector3(); look = new THREE.Vector3(); private fromPos = new THREE.Vector3(); private fromLook = new THREE.Vector3(); private orbit = 0; onStop: (s: Stop, i: number, n: number) => void = () => {};
  constructor(world: Pick<World, 'landmarks' | 'obstacles' | 'size'>, def: SceneDef, startPos: THREE.Vector3, startLook: THREE.Vector3) {
    this.stops = planTour(world, def); this.pos.copy(startPos); this.look.copy(startLook); this.go(0);
  }
  get total() { return this.stops.length; }
  get current(): Stop | null { return this.stops[Math.max(0, this.i)] ?? null; }
  /** Jump to stop n (used at start, and by next/previous). */
  go(n: number) {
    if (n >= this.stops.length) { this.done = true; return; } this.i = Math.max(0, n); this.fromPos.copy(this.pos); this.fromLook.copy(this.look); this.phase = 'fly'; this.t = 0;
    const s = this.stops[this.i]; this.dur = THREE.MathUtils.clamp(this.fromPos.distanceTo(s.cam) / 9, 3.5, 9); this.orbit = 0; this.onStop(s, this.i, this.stops.length);
  }
  next() { this.go(this.i + 1); } prev() { this.go(this.i - 1); }
  update(dt: number) {
    if (this.done) return; const s = this.stops[this.i]; this.t += dt;
    if (this.phase === 'fly') {
      const e = ease(Math.min(1, this.t / this.dur)); this.pos.lerpVectors(this.fromPos, s.cam, e); this.pos.y += Math.sin(Math.PI * e) * 4; this.look.lerpVectors(this.fromLook, s.look, e);
      if (this.t >= this.dur) { this.phase = 'dwell'; this.t = 0; }
    } else {
      const dwell = s.lm.kind === 'intro' ? 6 : 7; this.orbit += dt * 0.07; const off = new THREE.Vector3(s.cam.x - s.lm.pos.x, 0, s.cam.z - s.lm.pos.z); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.orbit);
      this.pos.set(s.lm.pos.x + off.x, s.cam.y + Math.sin(this.t * 0.6) * 0.8, s.lm.pos.z + off.z); this.look.copy(s.look);
      if (this.t >= dwell) this.next();
    }
  }
  apply(camera: THREE.PerspectiveCamera) { camera.position.copy(this.pos); camera.lookAt(this.look); }
}
