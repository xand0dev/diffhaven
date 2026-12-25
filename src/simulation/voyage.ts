import type { CityLayout, Parcel } from '../domain/types.ts';
import type { Route } from '../layout/route.ts';
import { Waterway, type Berth } from '../layout/waterway.ts';
import { Boat, type Helm } from './boat.ts';
import { Helmsman } from './helmsman.ts';
import { Sea } from './sea.ts';

/** Close enough to a pier, and slow enough, to throw a line. */
const REACH = 15;
const IDLE: Helm = { throttle: 0, rudder: 0 };

export type CourseStatus = 'none' | 'under-way' | 'arrived' | 'unreachable';

/** One boat in one harbour: where it is, where it goes and who steers. */
export class Voyage {
  readonly boat = new Boat();
  readonly sea: Sea;
  /** The hand lets go when the helmsman takes over, and the other way round. */
  autopilot = false;
  private readonly waterway: Waterway;
  private helmsman: Helmsman | null = null;
  private destination: Berth | null = null;
  private lost = false;
  private hand: Helm = IDLE;

  constructor(layout: CityLayout) {
    this.waterway = new Waterway(layout);
    this.sea = new Sea(layout.bounds);
    this.home();
  }

  get course(): Route | null {
    return this.helmsman?.course ?? null;
  }

  get progress(): number {
    return this.helmsman?.progress ?? 0;
  }

  get remaining(): number {
    return this.helmsman ? Math.max(0, this.helmsman.remaining) : 0;
  }

  get status(): CourseStatus {
    if (this.lost) return 'unreachable';
    if (!this.helmsman || !this.destination) return 'none';
    return this.helmsman.arrived || this.away(this.destination) < REACH * 0.6 ? 'arrived' : 'under-way';
  }

  /** The island whose pier is within reach, or `null`. The pier may serve its neighbours too. */
  get alongside(): number | null {
    const nearest = this.waterway.nearestBerth(this.boat.x, this.boat.z);
    return nearest && nearest.distance < REACH ? nearest.berth.pier.island : null;
  }

  /** Lays the boat at the first pier, the one of the wharf, with open water before the bow. */
  home(): void {
    const [berth] = this.waterway.berths;
    if (berth) this.leave(berth);
    this.drop();
  }

  /** Lays the boat at the pier of a building's island. */
  moorAt(parcel: Parcel): void {
    const berth = this.waterway.berthOf(parcel.island);
    if (berth) this.leave(berth);
    this.drop();
  }

  private leave(berth: Berth): void {
    const { x, z, heading } = this.waterway.departure(berth);
    this.boat.moor(x, z, heading);
  }

  anchor(x: number, z: number, heading: number): void {
    this.boat.moor(x, z, heading);
    this.drop();
  }

  /** Lays a course to the pier of a building's island and hands the helm to the autopilot. */
  setCourse(parcel: Parcel): void {
    this.drop();
    this.destination = this.waterway.berthOf(parcel.island);
    this.plot();
    this.autopilot = this.helmsman !== null;
  }

  drop(): void {
    this.helmsman = null;
    this.destination = null;
    this.lost = false;
    this.autopilot = false;
    this.hand = IDLE;
  }

  steer(throttle: number, rudder: number): void {
    this.hand = { throttle, rudder };
    if (throttle !== 0 || rudder !== 0) this.autopilot = false;
  }

  /** Gives the helm back to the autopilot, from wherever the boat is now. */
  engage(): void {
    if (!this.destination) return;
    this.plot();
    this.hand = IDLE;
    this.autopilot = this.helmsman !== null;
  }

  /** Ends the way at once: the boat lies at the pier. */
  hurry(): void {
    const { destination } = this;
    if (!destination) return;
    this.boat.moor(destination.x, destination.z, destination.heading);
    this.plot();
    this.autopilot = false;
  }

  /** `time` is that of the drawn sea. `awake` is false when nobody is aboard: the boat only rocks. */
  step(seconds: number, time: number, awake: boolean): void {
    const { helmsman, boat } = this;
    helmsman?.observe(boat);
    const helm = !awake ? IDLE : this.autopilot && helmsman ? helmsman.steer(boat) : this.hand;
    boat.step(seconds, helm, (x, z) => this.sea.height(x, z, time), this.waterway);
  }

  private plot(): void {
    if (!this.destination) return;
    const course = this.waterway.course(this.boat, this.destination);
    this.lost = course === null;
    this.helmsman = course && new Helmsman(course, (x, z) => this.waterway.clear(x, z));
  }

  private away({ x, z }: Berth): number {
    return Math.hypot(this.boat.x - x, this.boat.z - z);
  }
}
