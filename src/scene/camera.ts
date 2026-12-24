import type { PerspectiveCamera } from 'three';
import { eyeOf, poseFrom, type Pose } from '../domain/pose.ts';
import type { CityLayout, Vec3 } from '../domain/types.ts';
import type { Clearance } from '../layout/clearance.ts';
import { pointAlong, type Route } from '../layout/route.ts';
import { LONG_ROUTE, type Courier } from '../simulation/courier.ts';
import type { BoatView } from './themes/types.ts';
import { seenFov } from './viewpoints.ts';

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
      readonly rail: Rail;
      readonly done: () => void;
    }
  | { readonly kind: 'chase'; readonly boat: Readonly<BoatView>; readonly gaze: Gaze };

/** Where the visitor looks from while the boat goes its way. */
interface Gaze {
  /** Direction of the hull, followed with a delay. */
  course: number;
  yaw: number;
  pitch: number;
  distance: number;
  /** Seconds since the hand last turned the view. */
  idle: number;
  speed: number;
  /** Bearing of the building the boat has come for, once it lies at the pier. */
  sight: number | null;
}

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
  /** Height added where the visitor steers the eye into a building. It grows and fades instead of jumping. */
  private lift = 0;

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
    if (this.motion.kind === 'free') return this.wanted;
    return this.motion.kind === 'chase' ? this.current : this.motion.to;
  }

  setInsets(right: number, bottom: number): void {
    this.insets = { right, bottom };
  }

  cut(pose: Pose): void {
    this.motion = { kind: 'free' };
    this.paused = null;
    this.current = pose;
    this.wanted = pose;
    this.lift = 0;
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
    this.paused = null;
    const from = this.current;
    this.motion = { kind: 'follow', from, to, courier, rail: layRail(courier.route, courier.distance, eyeOf(from), eyeOf(to), this.clearance), done };
  }

  /** Stays behind the boat until something else is asked of the camera. */
  chase(boat: Readonly<BoatView>): void {
    this.paused = null;
    this.motion = { kind: 'chase', boat, gaze: { ...CHASE, course: boat.heading, idle: 9, speed: boat.speed, sight: null } };
  }

  /** At the pier the view turns from the way to its end, unless the visitor looks elsewhere. `cut` skips the turn. */
  sight(bearing: number | null, cut: boolean): void {
    if (this.motion.kind !== 'chase' || (this.motion.gaze.sight === null) === (bearing === null)) return;
    const { gaze, boat } = this.motion;
    gaze.sight = bearing;
    if (cut && bearing !== null) {
      gaze.course = boat.heading;
      gaze.yaw = wrap(bearing - gaze.course);
    }
  }

  /** Stops the autopilot where it is. The journey can be resumed from the new viewpoint. */
  release(): boolean {
    if (this.motion.kind === 'free' || this.motion.kind === 'chase') return false;
    this.paused = this.motion;
    this.motion = { kind: 'free' };
    this.wanted = this.current;
    return true;
  }

  resume(): void {
    const paused = this.paused;
    this.paused = null;
    if (paused?.kind === 'follow') this.follow(paused.courier, paused.to, paused.done);
    else if (paused?.kind === 'flight') this.fly(paused.to, paused.done);
  }

  turn(yaw: number, pitch: number): void {
    if (this.motion.kind === 'chase') {
      const { gaze } = this.motion;
      gaze.yaw += yaw;
      gaze.pitch = clamp(gaze.pitch + pitch, 0.045, 1.1);
      gaze.idle = 0;
      return;
    }
    this.wanted = { ...this.wanted, yaw: this.wanted.yaw + yaw, pitch: clamp(this.wanted.pitch + pitch, ...PITCH) };
  }

  zoom(factor: number): void {
    if (this.motion.kind === 'chase') {
      this.motion.gaze.distance = clamp(this.motion.gaze.distance * factor, 6.5, 70);
      return;
    }
    this.wanted = { ...this.wanted, distance: clamp(this.wanted.distance * factor, 7, this.reach() * 2.4) };
  }

  /** Slides the point of interest across the ground, in shares of the viewport height. */
  pan(right: number, forward: number): void {
    if (this.motion.kind === 'chase') return;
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
    else if (motion.kind === 'chase') this.advanceChase(motion, delta);
    else this.advanceFollow(motion, delta);

    const ease = 1 - Math.exp(-delta * 4.5);
    this.shift.x += (this.insets.right / 2 - this.shift.x) * ease;
    this.shift.y += (this.insets.bottom / 2 - this.shift.y) * ease;

    const eye = eyeOf(this.current);
    const roof = this.motion.kind === 'free' ? (this.clearance?.roofAt(eye.x, eye.z, 0.8) ?? 0) : 0;
    const wanted = roof > 0 ? Math.max(0, roof + 1.5 - eye.y) : 0;
    this.lift += (wanted - this.lift) * (1 - Math.exp(-delta * 7));
    const { camera } = this;
    camera.position.set(eye.x, Math.max(eye.y + this.lift, 1.2), eye.z);
    camera.lookAt(this.current.x, this.current.y, this.current.z);
    camera.aspect = aspect;
    camera.fov = seenFov(this.current.fov, aspect);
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
    this.current = {
      x: mix('x'), y: mix('y'), z: mix('z'), yaw: mix('yaw'), pitch: mix('pitch'), distance: mix('distance'), fov: mix('fov'),
    };
  }

  private advanceFlight(motion: Extract<Motion, { kind: 'flight' }>, delta: number): void {
    motion.elapsed += delta;
    const t = Math.min(1, motion.elapsed / motion.seconds);
    const move = smoother(t);
    // The gaze settles a little before the body does.
    const look = smoother(Math.min(1, t * 1.12));
    const [a, b] = [eyeOf(motion.from), eyeOf(motion.to)];
    const eye = mixPoint(a, b, move);
    const rise = arc(t) * motion.lift;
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
    const { rail } = motion;
    const { distance, route } = courier;
    const seen = followView(route, distance, rail, this.clearance);
    const start = smoother(Math.min(1, (distance - rail.start) / rail.leave));
    const end = smoother(Math.max(0, 1 - (route.length - distance) / rail.enter));
    const eye = mixPoint(mixPoint(eyeOf(motion.from), seen.eye, start), eyeOf(motion.to), end);
    const target = mixPoint(mixPoint(motion.from, seen.target, start), motion.to, end);
    const fov = motion.from.fov + (50 - motion.from.fov) * start;
    this.current = poseFrom(eye, target, fov + (motion.to.fov - fov) * end);
    if (courier.arrived) this.arrive(motion.to, motion.done);
  }

  private advanceChase({ boat, gaze }: Extract<Motion, { kind: 'chase' }>, delta: number): void {
    gaze.idle += delta;
    gaze.speed += (boat.speed - gaze.speed) * (1 - Math.exp(-delta * 1.6));
    gaze.course += wrap(boat.heading - gaze.course) * (1 - Math.exp(-delta * 1.9));
    // Under way the view returns behind the boat; at rest it stays where the visitor left it.
    if (gaze.idle > 2.4 && Math.abs(boat.speed) > 1.5) {
      const ease = 1 - Math.exp(-delta * 1.3);
      gaze.yaw += (Math.round(gaze.yaw / (2 * Math.PI)) * 2 * Math.PI - gaze.yaw) * ease;
      gaze.pitch += (CHASE.pitch - gaze.pitch) * ease;
    } else if (gaze.idle > 2.4 && gaze.sight !== null) {
      gaze.yaw += wrap(gaze.sight - gaze.course - gaze.yaw) * (1 - Math.exp(-delta * 1.1));
    }
    const pose = chasePose(boat, this.camera.aspect < 0.8 ? { ...gaze, distance: gaze.distance * 1.22 } : gaze);
    this.current = this.freeSight(pose);
    this.wanted = this.current;
  }

  /** Comes closer when a building or a quay stands between the eye and the boat. */
  private freeSight(pose: Pose): Pose {
    const eye = eyeOf(pose);
    for (let i = 3; i <= 14; i++) {
      const at = mixPoint(pose, eye, i / 14);
      if ((this.clearance?.roofAt(at.x, at.z, 1.2) ?? 0) > at.y) return { ...pose, distance: Math.max(4.5, (pose.distance * (i - 1)) / 14) };
    }
    return pose;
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
    const samples = Math.min(400, Math.max(24, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 2)));
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      const at = mixPoint(a, b, smoother(t));
      const roof = this.clearance?.roofAt(at.x, at.z, 2) ?? 0;
      if (roof > at.y - 2) lift = Math.max(lift, (roof + 2 - at.y) / Math.max(0.05, arc(t)));
    }
    return Math.min(lift, 140);
  }
}

/**
 * How the eye joins the route and leaves it. Between the threshold and the street it moves in a straight line, so it may
 * do so only where that line is free: until the courier's trail turns the first corner, and after it turns the last.
 */
interface Rail {
  /** Where on the route the courier is when the camera starts to follow. */
  readonly start: number;
  /** Metres of the courier's way during which the eye joins the trail. */
  readonly leave: number;
  /** Metres before the end at which the eye turns to the target. */
  readonly enter: number;
  /** How far behind the eye still is at the end. */
  readonly tail: number;
  /** The highest roof to rise above, or 0 for a walk at street level. */
  readonly roof: number;
}

const BEHIND = 10.5;
/** The eye never waits on the doorstep itself. */
const STREET = 2.5;

function layRail(route: Route, start: number, from: Vec3, to: Vec3, clearance: Clearance | null): Rail {
  const { length } = route;
  const at = { x: 0, y: 0, z: 0 };
  const free = (eye: Vec3, distance: number) => {
    pointAlong(route, distance, at);
    for (let i = 0; i <= 12; i++) {
      const p = mixPoint(eye, at, i / 12);
      if ((clearance?.roofAt(p.x, p.z, 0.7) ?? 0) > 0) return false;
    }
    return true;
  };
  let first = STREET;
  while (first < Math.min(40, length / 3) && free(from, first + 1)) first += 1;
  let last = length - STREET;
  while (last > Math.max(length - 60, length * 0.6) && free(to, last - 1)) last -= 1;
  const room = length - last;
  const tail = Math.min(BEHIND, room * 0.4);
  let roof = 0;
  if (length > LONG_ROUTE) for (const { x, z } of route.points) roof = Math.max(roof, clearance?.roofAt(x, z, 14) ?? 0);
  return { start, leave: Math.min(BEHIND + first, (length - start) * 0.4), enter: room - tail, tail, roof };
}

/** Behind and above the courier, looking ahead of them. On long routes the view climbs over the roofs. */
function followView(route: Route, distance: number, rail: Rail, clearance: Clearance | null): { eye: Vec3; target: Vec3 } {
  const { length } = route;
  const share = distance / length;
  const climb = rail.roof > 0 ? smoother(Math.min(1, share / 0.24)) * smoother(Math.min(1, (1 - share) / 0.24)) : 0;
  const closing = smoother(clamp((distance - (length - rail.enter - 14)) / 14, 0, 1));
  const trail = BEHIND + climb * 34;
  const back = trail + (rail.tail - trail) * closing;
  const eye = pointAlong(route, Math.max(STREET, distance - back), { x: 0, y: 0, z: 0 });
  const ahead = pointAlong(route, distance + 6 + climb * 16, { x: 0, y: 0, z: 0 });
  const ground = clearance?.groundAt(eye.x, eye.z) ?? eye.y;
  return {
    eye: { x: eye.x, y: ground + 3.7 + climb * (rail.roof + 10), z: eye.z },
    target: { x: ahead.x, y: ahead.y + 1.35, z: ahead.z },
  };
}

const CHASE = { yaw: 0, pitch: 0.165, distance: 13.5 };

/** Behind the stern and a little above the head of the person at the wheel; speed opens the view. */
export function chasePose(boat: Readonly<BoatView>, gaze: Pick<Gaze, 'course' | 'yaw' | 'pitch' | 'distance' | 'speed'> = { ...CHASE, course: boat.heading, speed: 0 }): Pose {
  const lead = 3.2 + Math.max(0, gaze.speed) * 0.12;
  return {
    x: boat.x + Math.sin(boat.heading) * lead * Math.cos(gaze.yaw),
    y: 1.75 + boat.y * 0.5,
    z: boat.z + Math.cos(boat.heading) * lead * Math.cos(gaze.yaw),
    yaw: gaze.course + Math.PI + gaze.yaw,
    pitch: gaze.pitch,
    distance: gaze.distance + Math.max(0, gaze.speed) * 0.16,
    fov: 50 + Math.min(14, Math.max(0, gaze.speed)) * 0.75,
  };
}

/** Flights rise before they travel and land after they have arrived above the place. */
const arc = (t: number): number => Math.sin(Math.PI * t) ** 1.2;
/** The same angle between -π and π. */
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const mixPoint = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});
