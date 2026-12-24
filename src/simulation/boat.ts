/** What the hand does. The rudder goes from -1 to 1, positive to starboard; the throttle from -1 to `RUSH`. */
export interface Helm {
  readonly throttle: number;
  readonly rudder: number;
}

/** Throttle fully open, past the mark for cruising. */
export const RUSH = 1.8;

/** Answers how far a circle stands inside a wall and which way is out. */
export interface Walls {
  push(x: number, z: number, radius: number): { readonly x: number; readonly z: number } | null;
}

export type SeaLevel = (x: number, z: number) => number;

/** Top speed is about 14 m/s. */
const THRUST = 5;
const ASTERN = 0.45;
const DRAG = { linear: 0.08, square: 0.0197 };
/** The keel lets the hull slide sideways only a little. */
const KEEL = 1.7;
const TURN_RATE = 0.86;

/** The hull seen by walls: circles along the keel, in metres before the middle. */
const HULL = [-2.3, 0, 2.3] as const;
const HULL_RADIUS = 1.2;

/** Damped springs that carry the hull on the water. */
const FLOAT = { stiffness: 62, damping: 9 };
const LEAN = { stiffness: 22, damping: 4.4 };

/**
 * A launch of seven metres. Heading 0 looks along +z; starboard is then -x. Moves in fixed steps, so the same hand on
 * the same water always gives the same way.
 */
export class Boat {
  x = 0;
  z = 0;
  heading = 0;
  /** Metres per second, in world axes. */
  readonly velocity = { x: 0, z: 0 };
  turn = 0;
  heave = 0;
  /** Positive with the bow up. */
  pitch = 0;
  /** Positive when it leans to starboard. */
  roll = 0;
  /** What the motor and the rudder do now; they follow the hand with a delay. */
  power = 0;
  rudder = 0;
  /** Speed lost in the last touch of a wall, fading. */
  bump = 0;
  private rise = 0;
  private pitching = 0;
  private rolling = 0;

  /** Way through the water along the keel. */
  get speed(): number {
    return this.velocity.x * Math.sin(this.heading) + this.velocity.z * Math.cos(this.heading);
  }

  moor(x: number, z: number, heading: number): void {
    Object.assign(this, { x, z, heading, turn: 0, power: 0, rudder: 0, bump: 0, pitch: 0, roll: 0, heave: 0 });
    this.velocity.x = 0;
    this.velocity.z = 0;
  }

  step(dt: number, helm: Helm, level: SeaLevel, walls: Walls): void {
    this.power += (helm.throttle - this.power) * (1 - Math.exp(-dt * 2.4));
    this.rudder += (helm.rudder - this.rudder) * (1 - Math.exp(-dt * 5));
    this.bump *= Math.exp(-dt * 4);

    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    const { velocity } = this;
    let ahead = velocity.x * sin + velocity.z * cos;
    let aside = velocity.x * cos - velocity.z * sin;
    const thrust = THRUST * (this.power > 0 ? this.power : this.power * ASTERN);
    const push = thrust - ahead * (DRAG.linear + DRAG.square * Math.abs(ahead));
    ahead += push * dt;
    aside *= Math.exp(-dt * KEEL);
    velocity.x = ahead * sin + aside * cos;
    velocity.z = ahead * cos - aside * sin;

    // The rudder needs water flowing past it; the screw alone gives a little.
    const flow = Math.max(-1, Math.min(1, ahead / 7 + this.power * 0.24));
    this.turn += (-this.rudder * flow * TURN_RATE - this.turn) * (1 - Math.exp(-dt * 2.6));
    this.heading += this.turn * dt;
    this.x += velocity.x * dt;
    this.z += velocity.z * dt;
    this.touch(walls);
    this.ride(dt, level, push, ahead);
  }

  private touch(walls: Walls): void {
    for (const offset of HULL) {
      const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
      const way = walls.push(this.x + sin * offset, this.z + cos * offset, HULL_RADIUS);
      if (!way) continue;
      const depth = Math.hypot(way.x, way.z);
      if (depth < 1e-6) continue;
      const [nx, nz] = [way.x / depth, way.z / depth];
      this.x += way.x;
      this.z += way.z;
      const into = -(this.velocity.x * nx + this.velocity.z * nz);
      // A wall turns the end that touches it.
      this.heading += ((cos * nx - sin * nz) * offset * depth) / 9;
      if (into <= 0) continue;
      this.velocity.x += nx * into * 1.15;
      this.velocity.z += nz * into * 1.15;
      this.bump = Math.max(this.bump, into);
    }
  }

  private ride(dt: number, level: SeaLevel, push: number, ahead: number): void {
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    const at = (along: number, port: number) => level(this.x + sin * along + cos * port, this.z + cos * along - sin * port);
    const [bow, stern, port, starboard] = [at(2.7, 0), at(-2.7, 0), at(0, 1), at(0, -1)];
    // Way lifts the bow, more way lays the hull flat again; a turn leans it inwards.
    const lift = 0.055 * Math.min(1, Math.abs(ahead) / 5) + push * 0.013;
    const wanted = {
      heave: (bow + stern + port + starboard) / 4 + Math.min(1, Math.abs(ahead) / 12) * 0.1,
      pitch: Math.atan((bow - stern) / 5.4) * 1.15 + lift,
      roll: Math.atan((port - starboard) / 2) - this.turn * ahead * 0.026,
    };
    this.rise += ((wanted.heave - this.heave) * FLOAT.stiffness - this.rise * FLOAT.damping) * dt;
    this.heave += this.rise * dt;
    this.pitching += ((wanted.pitch - this.pitch) * LEAN.stiffness - this.pitching * LEAN.damping) * dt;
    this.pitch += this.pitching * dt;
    this.rolling += ((wanted.roll - this.roll) * LEAN.stiffness - this.rolling * LEAN.damping) * dt;
    this.roll += this.rolling * dt;
  }
}
