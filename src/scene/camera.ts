import type { PerspectiveCamera } from 'three';
import { eyeOf, poseFrom, type Pose } from '../domain/pose.ts';
import type { CityLayout, Vec3 } from '../domain/types.ts';
import type { Clearance } from '../layout/clearance.ts';
import { pointAlong, type Route } from '../layout/route.ts';
import { LONG_ROUTE, type Courier } from '../simulation/courier.ts';

const PITCH: readonly [number, number] = [0.03, 1.4];

type Motion =
  | { readonly kind: 'free' }
  | {
      readonly kind: 'flight';
      readonly from: Pose;
      readonly to: Pose;
      readonly lift: number;
      readonly seconds: number;
      elapsed: number;
      readonly done: () => void;
    }
  | {
      readonly kind: 'follow';
      readonly from: Pose;
      readonly to: Pose;
      readonly courier: Courier;
      readonly roof: number;
      readonly done: () => void;
    };

/** One camera, one pose. Flights and following write the same pose that a drag of the hand changes. */
export class CameraRig {
  private readonly camera: PerspectiveCamera;
  private layout: CityLayout | null = null;
  private clearance: Clearance | null = null;
  private motion: Motion = { kind: 'free' };
  private current: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0.4, distance: 200, fov: 40 };
  /** Where manual control is heading; the current pose follows it softly. */
  private wanted: Pose = this.current;
  private insets = { right: 0, bottom: 0 };
  private shift = { x: 0, y: 0 };
  private paused: Motion | null = null;

  constructor(camera: PerspectiveCamera) {
    this.camera = camera;
  }

  setCity(layout: CityLayout, clearance: Clearance): void {
    this.layout = layout;
    this.clearance = clearance;
    this.motion = { kind: 'free' };
    this.paused = null;
  }

  get pose(): Pose {
    return this.current;
  }

  /** The pose the camera is at, or the one it has been asked to rest in. */
  get settledPose(): Pose {
    return this.motion.kind === 'free' ? this.wanted : this.motion.to;
  }

  get travelling(): boolean {
    return this.motion.kind !== 'free';
  }

  setInsets(right: number, bottom: number): void {
    this.insets = { right, bottom };
  }

  cut(pose: Pose): void {
    this.motion = { kind: 'free' };
    this.paused = null;
    this.current = pose;
    this.wanted = pose;
    this.shift = { x: this.insets.right / 2, y: this.insets.bottom / 2 };
  }

  fly(to: Pose, done: () => void = () => undefined, pace = 1): void {
    const from = this.current;
    const [a, b] = [eyeOf(from), eyeOf(to)];
    const way = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    this.paused = null;
    this.motion = {
      kind: 'flight',
      from,
      to,
      lift: this.neededLift(a, b),
      seconds: Math.min(5, 1.1 + Math.sqrt(way) * 0.19) * pace,
      elapsed: 0,
      done,
    };
  }

  follow(courier: Courier, to: Pose, done: () => void): void {
    let roof = 0;
    if (courier.route.length > LONG_ROUTE) {
      for (const { x, z } of courier.route.points) roof = Math.max(roof, this.clearance?.roofAt(x, z, 14) ?? 0);
    }
    this.paused = null;
    this.motion = { kind: 'follow', from: this.current, to, courier, roof, done };
  }

  /** Stops the autopilot where it is. The journey can be resumed from the new viewpoint. */
  release(): boolean {
    if (this.motion.kind === 'free') return false;
    this.paused = this.motion;
    this.motion = { kind: 'free' };
    this.wanted = this.current;
    return true;
  }

  resume(): void {
    const paused = this.paused;
    this.paused = null;
    if (paused?.kind === 'follow') this.motion = { ...paused, from: this.current };
    else if (paused?.kind === 'flight') this.fly(paused.to, paused.done);
  }

  turn(yaw: number, pitch: number): void {
    this.wanted = { ...this.wanted, yaw: this.wanted.yaw + yaw, pitch: clamp(this.wanted.pitch + pitch, ...PITCH) };
  }

  zoom(factor: number): void {
    this.wanted = { ...this.wanted, distance: clamp(this.wanted.distance * factor, 7, this.reach() * 2.4) };
  }

  /** Slides the point of interest across the ground, in shares of the viewport height. */
  pan(right: number, forward: number): void {
    const { yaw, distance, fov } = this.wanted;
    const scale = 2 * distance * Math.tan((fov * Math.PI) / 360);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const bounds = this.layout?.bounds ?? { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
    this.wanted = {
      ...this.wanted,
      x: clamp(this.wanted.x + (cos * right - sin * forward) * scale, bounds.minX, bounds.maxX),
      z: clamp(this.wanted.z + (-sin * right - cos * forward) * scale, bounds.minZ, bounds.maxZ),
    };
  }

  update(delta: number, aspect: number, width: number, height: number): void {
    const { motion } = this;
    if (motion.kind === 'free') this.glide(delta);
    else if (motion.kind === 'flight') this.advanceFlight(motion, delta);
    else this.advanceFollow(motion, delta);

    const ease = 1 - Math.exp(-delta * 4.5);
    this.shift.x += (this.insets.right / 2 - this.shift.x) * ease;
    this.shift.y += (this.insets.bottom / 2 - this.shift.y) * ease;

    const eye = eyeOf(this.current);
    const { camera } = this;
    camera.position.set(eye.x, Math.max(eye.y, 1.2), eye.z);
    camera.lookAt(this.current.x, this.current.y, this.current.z);
    camera.aspect = aspect;
    // Narrow screens see the same width of street, not a narrower one.
    camera.fov = aspect < 1 ? Math.min(74, this.current.fov * (1 + (1 - aspect) * 0.55)) : this.current.fov;
    camera.setViewOffset(width, height, this.shift.x * width, this.shift.y * height, width, height);
    camera.updateMatrixWorld();
  }

  private reach(): number {
    const b = this.layout?.bounds;
    return b ? Math.max(80, Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2) : 200;
  }

  private glide(delta: number): void {
    const ease = 1 - Math.exp(-delta * 9);
    const mix = (key: keyof Pose) => this.current[key] + (this.wanted[key] - this.current[key]) * ease;
    let pose: Pose = {
      x: mix('x'), y: mix('y'), z: mix('z'), yaw: mix('yaw'), pitch: mix('pitch'), distance: mix('distance'), fov: mix('fov'),
    };
    // Roofs push the eye up instead of letting it through.
    const eye = eyeOf(pose);
    const roof = this.clearance?.roofAt(eye.x, eye.z, 1.2) ?? 0;
    if (roof > 0 && eye.y < roof + 1.5) pose = poseFrom({ ...eye, y: roof + 1.5 }, pose, pose.fov);
    this.current = pose;
  }

  private advanceFlight(motion: Extract<Motion, { kind: 'flight' }>, delta: number): void {
    motion.elapsed += delta;
    const t = Math.min(1, motion.elapsed / motion.seconds);
    const move = smoother(t);
    // The gaze settles a little before the body does.
    const look = smoother(Math.min(1, t * 1.12));
    const [a, b] = [eyeOf(motion.from), eyeOf(motion.to)];
    const eye = mixPoint(a, b, move);
    const rise = Math.sin(Math.PI * move) ** 1.2 * motion.lift;
    this.current = poseFrom(
      { ...eye, y: eye.y + rise },
      mixPoint(motion.from, motion.to, look),
      motion.from.fov + (motion.to.fov - motion.from.fov) * move,
    );
    if (t >= 1) this.arrive(motion.to, motion.done);
  }

  private advanceFollow(motion: Extract<Motion, { kind: 'follow' }>, delta: number): void {
    const { courier } = motion;
    courier.step(delta);
    const seen = followView(courier.route, courier.distance, motion.roof, this.clearance);
    const start = smoother(Math.min(1, courier.progress / 0.2));
    const end = smoother(Math.max(0, (courier.progress - 0.84) / 0.16));
    const eye = mixPoint(mixPoint(eyeOf(motion.from), seen.eye, start), eyeOf(motion.to), end);
    const target = mixPoint(mixPoint(motion.from, seen.target, start), motion.to, end);
    const fov = motion.from.fov + (50 - motion.from.fov) * start;
    this.current = poseFrom(eye, target, fov + (motion.to.fov - fov) * end);
    if (courier.arrived) this.arrive(motion.to, motion.done);
  }

  private arrive(pose: Pose, done: () => void): void {
    this.motion = { kind: 'free' };
    this.current = pose;
    this.wanted = pose;
    done();
  }

  /** Extra height that keeps a straight flight above every roof on its way. */
  private neededLift(a: Vec3, b: Vec3): number {
    let lift = 0;
    for (let i = 1; i < 24; i++) {
      const t = i / 24;
      const at = mixPoint(a, b, t);
      const roof = this.clearance?.roofAt(at.x, at.z, 2.5) ?? 0;
      const share = Math.sin(Math.PI * t) ** 1.2;
      if (roof > 0) lift = Math.max(lift, (roof + 2 - at.y) / Math.max(0.12, share));
    }
    return Math.min(lift, 90);
  }
}

/** Behind and above the courier, looking ahead of them. On long routes the view climbs over the roofs. */
export function followView(route: Route, distance: number, roof: number, clearance: Clearance | null): { eye: Vec3; target: Vec3 } {
  const share = distance / route.length;
  const climb = roof > 0 ? smoother(Math.min(1, share / 0.24)) * smoother(Math.min(1, (1 - share) / 0.24)) : 0;
  const back = 10.5 + climb * 34;
  const eye = pointAlong(route, distance - back, { x: 0, y: 0, z: 0 });
  // Before the walk has room behind it, the eye waits further out in the street.
  const ahead = pointAlong(route, distance + 6 + climb * 16, { x: 0, y: 0, z: 0 });
  const ground = clearance?.groundAt(eye.x, eye.z) ?? eye.y;
  return {
    eye: { x: eye.x, y: ground + 3.7 + climb * (roof + 10), z: eye.z },
    target: { x: ahead.x, y: ahead.y + 1.35, z: ahead.z },
  };
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const mixPoint = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});
