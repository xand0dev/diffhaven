import { eyeOf, poseFrom, type Pose } from '../domain/pose.ts';
import { bridgeRise, haunch, openSpan } from '../layout/bridges.ts';
import type { Clearance } from '../layout/clearance.ts';
import { BRIDGE_RISE, QUAY_Y } from '../layout/metrics.ts';
import type { BoatView } from './themes/types.ts';
import { seenFov } from './viewpoints.ts';

interface Place {
  readonly x: number;
  readonly z: number;
}

export interface Shot {
  readonly pose: Pose;
  /** Where the boat stands in the picture, as a share of its width to the left of the middle. */
  readonly aside: number;
}

/** The lens is that of a photographer, not of a car: a narrower view from further off keeps the mountains large. */
const VIEW = { pitch: 0.105, distance: 16.5, fov: 43 };
/** Radians by which the eye stands beside the wake, so that the hull shows its flank. */
const QUARTER = 0.24;
/** Share of the width by which the boat leaves the middle of the picture. */
const THIRD = 0.115;
/** The lens is never nearer than this to a quay and what stands on it. */
const BERTH = 3.2;
/** Metres kept free below an arch, and the slope at which the eye goes down to it. */
const HEADROOM = 0.62;
const DIP = 0.24;
/** Metres above a quay at which the eye clears cargo and parasols, and how far off it begins to climb. */
const OVER = 3;
const CLIMB = 4;
/** How much wider the lens may get when the eye cannot go further off. */
const WIDEST = 1.9;
/** Height of what stands on a pier. */
const SHELTER = 3.2;
/** Metres between two marks of the trail, and how many are kept. */
const MARK = 0.5;
const MARKS = 200;

/**
 * Whoever holds the camera behind the boat. The picture has to be worth keeping at any moment: the boat stands off the
 * middle with room before the bow, the lens stays over open water, and at a bridge it follows the very way of the boat and
 * goes down under the arch.
 */
export class Operator {
  readonly boat: Readonly<BoatView>;
  /** Bearing of the building the boat has come for, once it lies at the pier. */
  sight: number | null = null;
  private readonly clearance: Clearance | null;
  /** Where the boat has been, the newest last. The hull fitted through there, so the lens does too. */
  private trail: Place[] = [];
  /** Direction of the hull, followed with a delay. */
  private course: number;
  private speed: number;
  private yaw = 0;
  /** Where the eye has been of late, as a bearing from the boat. */
  private swung: number;
  private pitch = VIEW.pitch;
  private distance = VIEW.distance;
  /** Seconds since the hand last turned the view. */
  private idle = 9;
  /** Which side of the wake the eye is on, from -1 to 1, and the side it goes to. */
  private side = 1;
  private wanted = 1;
  /** 0 while the eye swings free behind the boat, 1 while it keeps to the trail. */
  private grip = 0;
  /** Share of the distance that is free of walls. */
  private reach = 1;
  private aside = 0;
  private aspect: number;

  constructor(boat: Readonly<BoatView>, clearance: Clearance | null, aspect: number) {
    this.boat = boat;
    this.aspect = aspect;
    this.clearance = clearance;
    this.course = boat.heading;
    this.speed = boat.speed;
    this.swung = boat.heading + Math.PI;
    this.lay();
    this.side = this.wanted = this.roomier();
    this.grip = this.need();
    this.swung = this.compose().yaw;
    this.reach = this.free(this.compose());
  }

  /** The hand turns the view. */
  turn(yaw: number, pitch: number): void {
    this.yaw += yaw;
    this.pitch = clamp(this.pitch + pitch, 0.02, 1.1);
    this.idle = 0;
  }

  zoom(factor: number): void {
    this.distance = clamp(this.distance * factor, 6.5, 70);
  }

  /** Looks at `sight` at once. */
  face(): void {
    if (this.sight === null) return;
    this.course = this.boat.heading;
    this.yaw = wrap(this.sight - this.course);
  }

  step(delta: number, aspect: number): Shot {
    const { boat } = this;
    const toward = (rate: number) => 1 - Math.exp(-delta * rate);
    this.idle += delta;
    this.speed += (boat.speed - this.speed) * toward(1.6);
    const turn = wrap(boat.heading - this.course);
    this.course += turn * toward(1.9);
    this.mark();
    // Under way the view returns behind the boat; at rest it stays where the visitor left it.
    if (this.idle > 2.4 && Math.abs(boat.speed) > 1.5) {
      this.yaw += (Math.round(this.yaw / (2 * Math.PI)) * 2 * Math.PI - this.yaw) * toward(1.3);
      this.pitch += (VIEW.pitch - this.pitch) * toward(1.3);
    } else if (this.idle > 2.4 && this.sight !== null) {
      this.yaw += wrap(this.sight - this.course - this.yaw) * toward(1.1);
    }
    // In a bend the room is on the side the bow turns to. Starboard is a falling heading.
    if (Math.abs(turn) > 0.12) this.wanted = turn < 0 ? 1 : -1;
    this.side += (this.wanted - this.side) * toward(0.55);
    this.aspect = aspect;
    this.grip += (this.need() - this.grip) * toward(1.7);
    const pose = this.compose();
    this.swung += wrap(pose.yaw - this.swung) * toward(3);
    const free = this.free(pose);
    this.reach += (free - this.reach) * toward(free < this.reach ? 4.5 : 1.2);
    // Room before the bow: a boat that heads to the right stands on the left.
    const bow = Math.sin(pose.yaw + Math.PI - boat.heading);
    this.aside += (THIRD * this.wide * Math.tanh(bow * 4) * (1 - 0.5 * bow * bow) - this.aside) * toward(1.1);
    const distance = Math.max(4.5, pose.distance * this.reach);
    // A wall that brings the eye nearer asks for a wider lens, or the ends of the hull are cut off.
    const short = this.distance < VIEW.distance ? 1 : clamp(this.roomFor(pose.fov) / distance, 1, WIDEST);
    const fov = (Math.atan(Math.tan((pose.fov * Math.PI) / 360) * short) * 360) / Math.PI;
    return { pose: this.duck({ ...pose, distance, fov }), aside: this.aside };
  }

  /** 0 on an upright screen, 1 on a wide one. */
  private get wide(): number {
    return clamp((this.aspect - 0.8) / 0.6, 0, 1);
  }

  /** The middle of the picture, the lens and how far off the eye stands over open water. */
  private aim(): { target: Place; fov: number; distance: number } {
    const { boat } = this;
    const way = Math.max(0, this.speed);
    // An upright picture has no width to spare: there the lens looks at the middle of a hull that shows its side.
    const lead = (1.2 + way * 0.06) * Math.cos(this.yaw) * (1 - (1 - this.wide) * Math.abs(Math.sin(this.swung - boat.heading)));
    const fov = VIEW.fov + Math.min(16, way) * 0.75;
    return {
      target: { x: boat.x + Math.sin(boat.heading) * lead, z: boat.z + Math.cos(boat.heading) * lead },
      fov,
      distance: Math.max(this.distance + way * 0.26, this.distance < VIEW.distance ? 0 : this.roomFor(fov)),
    };
  }

  /** The picture as it would be without anything in the way. */
  private compose(): Pose {
    const { boat } = this;
    const { target, fov, distance } = this.aim();
    const swing = this.course + Math.PI + this.side * QUARTER * Math.cos(this.yaw / 2) ** 2;
    const behind = this.back(distance - 1);
    const towed = Math.atan2(behind.x - target.x, behind.z - target.z);
    const near = Math.hypot(behind.x - target.x, behind.z - target.z);
    // Whoever looks around leaves the trail.
    const grip = smooth(this.grip) * clamp(1.4 - Math.abs(wrap(this.yaw)) * 1.6, 0, 1);
    return {
      ...target,
      y: 1.95 + boat.y * 0.5,
      yaw: swing + wrap(towed - swing) * grip + this.yaw,
      pitch: this.pitch,
      distance: distance + (near - distance) * grip,
      fov,
    };
  }

  /** How far off the eye must be for the whole hull to be in the picture. Seen from the side it is three times as wide. */
  private roomFor(fov: number): number {
    const { boat, aspect } = this;
    const bearing = this.swung - boat.heading;
    const hull = 2.6 + 6.4 * Math.abs(Math.sin(bearing));
    const share = 0.86 - 0.36 * clamp((aspect - 0.6) / 0.8, 0, 1);
    // One end of the hull is nearer than its middle.
    return hull / (share * 2 * Math.tan((seenFov(fov, aspect) * Math.PI) / 360) * aspect) + 3 * Math.abs(Math.cos(bearing));
  }

  /** Whether the eye has to keep to the trail: near a bridge and in water that is too narrow to swing. */
  private need(): number {
    const { clearance, boat } = this;
    if (!clearance) return 0;
    const ahead = 5 + Math.max(0, boat.speed) * 0.5;
    const bow = { x: boat.x + Math.sin(boat.heading) * ahead, z: boat.z + Math.cos(boat.heading) * ahead };
    if (clearance.bridgeAt(bow.x, bow.z, 2.5) ?? clearance.bridgeAt(boat.x, boat.z, 3)) return 1;
    const length = this.distance + Math.max(0, this.speed) * 0.26 + 3;
    for (let back = 2; back < length; back += 2.5) {
      const { x, z } = this.back(back);
      if (clearance.bridgeAt(x, z, 2.5)) return 1;
    }
    const swing = this.course + Math.PI + this.side * QUARTER;
    let room = Infinity;
    for (const share of [0.5, 0.75, 1]) {
      const away = this.distance * share;
      room = Math.min(room, clearance.shoreAt(boat.x + Math.sin(swing) * away, boat.z + Math.cos(swing) * away));
    }
    return clamp((BERTH + 1.5 - room) / 3, 0, 1);
  }

  /** Climbs over a quay or a pier; goes down before a bridge and comes up behind it, unless it is far above the deck. */
  private duck(from: Pose): Pose {
    const low = eyeOf(from);
    const land = smooth(clamp(1.15 - (this.clearance?.shoreAt(low.x, low.z) ?? Infinity) / CLIMB, 0, 1));
    const eye = { ...low, y: low.y + Math.max(0, QUAY_Y + OVER - low.y) * land };
    const pose = land > 0 ? poseFrom(eye, from, from.fov) : from;
    const bridge = this.clearance?.bridgeAt(eye.x, eye.z, 14);
    if (!bridge) return pose;
    // Through the middle of the span, so that the pillars frame the picture on both sides.
    const [near, far] = openSpan(bridge.length);
    const open = 1 - smooth(clamp((Math.abs(bridge.t - 0.5) - (far - 0.5)) / 0.16, 0, 1));
    const pull = open * (1 - smooth(clamp((bridge.away - 1) / 8, 0, 1)));
    const t = bridge.t + (clamp(bridge.t, 0.46, 0.54) - bridge.t) * pull;
    const along = (t - bridge.t) * bridge.length;
    const under = clamp(t, near, far);
    const ceiling = QUAY_Y + bridgeRise(under) - haunch(under, bridge.length) - HEADROOM + Math.max(0, bridge.away - 0.5) * DIP;
    const above = clamp((eye.y - QUAY_Y - BRIDGE_RISE - 2.5) / 2, 0, 1);
    const [x, z] = bridge.axis === 'x' ? [eye.x + along, eye.z] : [eye.x, eye.z + along];
    return poseFrom({ x, y: Math.min(eye.y, ceiling + (eye.y - ceiling) * above), z }, pose, pose.fov);
  }

  /** The share of the way from the boat to the eye before the first wall. */
  private free(pose: Pose): number {
    const { clearance } = this;
    if (!clearance) return 1;
    const eye = eyeOf(this.duck(pose));
    const towed = this.grip > 0.5 && Math.abs(wrap(this.yaw)) < 0.5;
    for (let i = 5; i <= 30; i++) {
      const share = i / 30;
      const [x, y, z] = [pose.x + (eye.x - pose.x) * share, pose.y + (eye.y - pose.y) * share, pose.z + (eye.z - pose.z) * share];
      if (clearance.roofAt(x, z, 1.2) > y || (y < QUAY_Y + SHELTER && clearance.shelterAt(x, z, 0.8))) return (i - 1) / 30;
      // On the trail the boat has shown the way.
      const bridge = towed ? null : clearance.bridgeAt(x, z, 0.5);
      if (!bridge) continue;
      const deck = QUAY_Y + bridgeRise(bridge.t);
      const [from, to] = openSpan(bridge.length);
      const open = bridge.t > from && bridge.t < to;
      if (y < deck + 1.5 && !(open && y < deck - haunch(bridge.t, bridge.length))) return (i - 2) / 30;
    }
    return 1;
  }

  /** The place `distance` metres back along the trail. */
  private back(distance: number): Place {
    const { trail, boat } = this;
    let from: Place = boat;
    let left = distance;
    for (let i = trail.length - 1; i >= 0; i--) {
      const to = trail[i] as Place;
      const step = Math.hypot(to.x - from.x, to.z - from.z);
      if (step >= left) return { x: from.x + ((to.x - from.x) * left) / (step || 1), z: from.z + ((to.z - from.z) * left) / (step || 1) };
      left -= step;
      from = to;
    }
    return from;
  }

  private mark(): void {
    const { trail, boat } = this;
    const here = { x: boat.x, z: boat.z };
    // Backing up rolls the trail in again.
    if (boat.speed < 0) while (trail.length > 2 && Math.hypot((trail.at(-1) as Place).x - here.x, (trail.at(-1) as Place).z - here.z) < 2) trail.pop();
    const last = trail.at(-1);
    const moved = last ? Math.hypot(last.x - here.x, last.z - here.z) : Infinity;
    // A boat that has been put somewhere else leaves no trail between the two places.
    if (moved > 12) this.lay();
    else if (boat.speed >= 0 && moved > MARK) trail.push(here);
    if (trail.length > MARKS) trail.shift();
    if (boat.speed < 0 && moved <= 12) this.extend();
  }

  /** A boat that sets off has no trail yet. It gets one that a boat could have come by. */
  private lay(): void {
    const { boat } = this;
    let best = boat.heading + Math.PI;
    let most = -Infinity;
    for (let i = 0; i <= 28; i++) {
      const bearing = boat.heading + Math.PI + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 24);
      const run = this.run(boat, bearing);
      if (run > most + 0.5) [best, most] = [bearing, run];
    }
    this.trail = [];
    for (let away = 40; away > 0.4; away -= MARK) this.trail.push({ x: boat.x + Math.sin(best) * away, z: boat.z + Math.cos(best) * away });
  }

  /** Keeps the trail long enough while it is being rolled in. */
  private extend(): void {
    const [first, second] = this.trail;
    if (!first || !second) return;
    const length = Math.hypot(first.x - second.x, first.z - second.z) || 1;
    while (this.trail.length < 80) {
      const end = this.trail[0] as Place;
      this.trail.unshift({ x: end.x + ((first.x - second.x) / length) * MARK, z: end.z + ((first.z - second.z) / length) * MARK });
    }
  }

  /** Metres of open water from a place in one direction, no more than the eye needs. */
  private run({ x, z }: Place, bearing: number): number {
    const { clearance } = this;
    let away = 3;
    if (!clearance) return away;
    for (; away < VIEW.distance + 1; away++) {
      const at = { x: x + Math.sin(bearing) * away, z: z + Math.cos(bearing) * away };
      if (clearance.shoreAt(at.x, at.z) < BERTH || clearance.bridgeAt(at.x, at.z, 2.5)) break;
    }
    return away;
  }

  private roomier(): number {
    const stern = this.course + Math.PI;
    return this.run(this.boat, stern - QUARTER) > this.run(this.boat, stern + QUARTER) ? -1 : 1;
  }
}

/** The first picture aboard. */
export const boardingPose = (boat: Readonly<BoatView>, clearance: Clearance | null, aspect: number): Pose => new Operator(boat, clearance, aspect).step(0, aspect).pose;

const smooth = (t: number): number => t * t * (3 - 2 * t);
/** The same angle between -π and π. */
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
