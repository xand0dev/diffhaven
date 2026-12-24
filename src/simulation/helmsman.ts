import { headingAlong, pointAlong, type Route } from '../layout/route.ts';
import type { Boat, Helm } from './boat.ts';
import { STEP } from './clock.ts';

const CRUISE = 12.5;
const CREEP = 1.1;
/** Metres before the end at which the boat may be made fast. */
const BERTHING = 2.6;
const BRAKING = 1.1;

/** Steers a boat along a course and stops it at the end. */
export class Helmsman {
  readonly course: Route;
  /** Metres of the course that lie behind the boat. */
  progress = 0;
  private readonly clear: (x: number, z: number) => number;
  private backing = false;
  /** Seconds without way although the motor runs, and seconds left of backing off. */
  private stuck = 0;
  private retreat = 0;
  private readonly mark = { x: 0, y: 0, z: 0 };

  /** `clear` tells how far the nearest wall is. */
  constructor(course: Route, clear: (x: number, z: number) => number) {
    this.course = course;
    this.clear = clear;
  }

  get remaining(): number {
    return this.course.length - this.progress;
  }

  get arrived(): boolean {
    return this.remaining < BERTHING;
  }

  /** Follows the boat along the course, whoever steers it. */
  observe(boat: Boat): void {
    let nearest = Infinity;
    let at = this.progress;
    for (let distance = this.progress; distance <= Math.min(this.course.length, this.progress + 24); distance += 1) {
      pointAlong(this.course, distance, this.mark);
      const away = Math.hypot(this.mark.x - boat.x, this.mark.z - boat.z);
      if (away < nearest) [nearest, at] = [away, distance];
    }
    this.progress = at;
  }

  steer(boat: Boat): Helm {
    const { remaining } = this;
    this.stuck = Math.abs(boat.speed) < 0.5 && boat.power > 0.1 ? this.stuck + STEP : 0;
    if (this.stuck > 1.2) this.retreat = 1.9;
    if (this.arrived) return { throttle: Math.max(-1, Math.min(0, -boat.speed)), rudder: 0 };
    // In narrow water the eye stays close to the course, so that no corner is cut.
    const width = Math.min(1, Math.max(0.25, this.clear(boat.x, boat.z) / 7));
    pointAlong(this.course, this.progress + 4.5 + Math.abs(boat.speed) * 0.85 * width, this.mark);
    const error = wrap(Math.atan2(this.mark.x - boat.x, this.mark.z - boat.z) - boat.heading);
    // A boat that lies with its bow to the quay backs out first.
    this.backing = Math.abs(error) > (this.backing ? 1.25 : 1.9) && this.progress < 14;
    if (this.retreat > 0) {
      this.retreat -= STEP;
      return { throttle: Math.max(-1, Math.min(0.4, -3 - boat.speed)), rudder: Math.sign(error) };
    }
    if (this.backing) return { throttle: Math.max(-1, Math.min(0.4, -2.4 - boat.speed)), rudder: Math.sign(error) };
    // Slow down for the bend that comes, not only for the one that is here.
    const bend = Math.abs(wrap(headingAlong(this.course, this.progress + 8 + boat.speed * 1.7) - boat.heading));
    const sharp = Math.min(1, Math.max(Math.abs(error) / 1.1, bend / (0.7 + 0.5 * width)));
    let wanted = Math.min(CRUISE * (1 - sharp) ** 1.2 + 2.1, CREEP + Math.sqrt(2 * BRAKING * Math.max(0, remaining - BERTHING)));
    // Nobody runs at a wall, whatever the course says.
    const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
    for (const seconds of [0.5, 1, 1.6]) {
      const ahead = 3 + boat.speed * seconds;
      const room = this.clear(boat.x + sin * ahead, boat.z + cos * ahead);
      if (room < 1.5) wanted = Math.min(wanted, 1.4);
    }
    return {
      throttle: Math.max(-1, Math.min(1, (wanted - boat.speed) * 0.8 + wanted * 0.06)),
      rudder: Math.max(-1, Math.min(1, -error * 1.9 + boat.turn * 0.5)),
    };
  }
}

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
