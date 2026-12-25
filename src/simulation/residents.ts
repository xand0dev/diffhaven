import { createRandom } from '../domain/random.ts';
import type { CityLayout, Vec3 } from '../domain/types.ts';
import type { Clearance } from '../layout/clearance.ts';
import { QUAY_Y } from '../layout/metrics.ts';
import { headingAlong, pointAlong, reverseRoute, routeThrough, shortestPath, type Route } from '../layout/route.ts';
import { PERSON, type PeopleBuffer } from './people.ts';

export type ResidentPhase = 'inside' | 'walking' | 'waiting';

interface Leg {
  readonly route: Route;
  /** Where the resident pauses after the walk. */
  readonly pause: 'inside' | 'pier';
  readonly seconds: number;
}

interface Resident {
  readonly legs: readonly Leg[];
  readonly speed: number;
  readonly side: number;
  /** A place of their own on a pier, so that a queue is not a stack. */
  readonly spot: { readonly x: number; readonly z: number; readonly heading: number };
  leg: number;
  distance: number;
  pause: number;
  offset: number;
  heading: number;
  phase: number;
  gait: number;
  presence: number;
}

const PAVEMENT_SIDE = 2.9;
const BRIDGE_SIDE = 1.2;
/** Metres before a bridge at which people come away from the kerb, so that they pass between its railings. */
const NARROWS = 4.5;

/**
 * People with errands: from a door to the pier, a wait by the water, over a bridge to a neighbour, and home again.
 * An artistic simulation. It represents nobody and measures nothing.
 */
export class Residents {
  private readonly people: Resident[] = [];
  private readonly clearance: Clearance;
  private readonly point = { x: 0, y: 0, z: 0 };

  constructor(layout: CityLayout, clearance: Clearance, capacity: number) {
    this.clearance = clearance;
    const random = createRandom(layout.seed);
    const wanted = Math.min(capacity, Math.round(12 + layout.parcels.length * 0.4));
    for (let i = 0; i < wanted; i++) {
      const person = settle(layout, clearance, random);
      if (!person) continue;
      person.offset = this.aside(person);
      this.people.push(person);
    }
  }

  get count(): number {
    return this.people.length;
  }

  phaseOf(index: number): ResidentPhase {
    const person = this.people[index];
    if (!person || person.pause <= 0) return 'walking';
    return person.legs[person.leg]?.pause === 'pier' ? 'waiting' : 'inside';
  }

  step(seconds: number): void {
    for (const person of this.people) this.advance(person, seconds);
  }

  /** Writes everyone into the buffer, starting at its beginning. */
  write(buffer: PeopleBuffer): void {
    const { data } = buffer;
    const room = Math.floor(data.length / PERSON.stride);
    buffer.count = Math.min(room, this.people.length);
    for (let i = 0; i < buffer.count; i++) {
      const person = this.people[i];
      const leg = person?.legs[person.leg];
      if (!person || !leg) continue;
      pointAlong(leg.route, person.distance, this.point);
      const base = i * PERSON.stride;
      const right = person.heading;
      data[base + PERSON.x] = this.point.x - Math.cos(right) * person.offset;
      data[base + PERSON.y] = this.point.y;
      data[base + PERSON.z] = this.point.z + Math.sin(right) * person.offset;
      data[base + PERSON.heading] = person.heading;
      data[base + PERSON.phase] = person.phase;
      data[base + PERSON.gait] = person.gait;
      data[base + PERSON.presence] = person.presence;
      data[base + PERSON.light] = person.side > 0.35 ? 1 : 0;
    }
  }

  private advance(person: Resident, seconds: number): void {
    const leg = person.legs[person.leg];
    if (!leg) return;
    if (person.pause > 0) {
      person.pause -= seconds;
      person.gait = approach(person.gait, 0, seconds * 4);
      if (leg.pause === 'pier') person.heading = turn(person.heading, person.spot.heading, seconds * 2.4);
      else person.presence = approach(person.presence, 0, seconds * 2);
      if (person.pause <= 0) {
        person.leg = (person.leg + 1) % person.legs.length;
        person.distance = 0;
      }
      return;
    }
    const step = person.speed * seconds;
    person.distance += step;
    person.phase += step * 4.1;
    person.gait = approach(person.gait, 1, seconds * 4);
    person.presence = approach(person.presence, 1, seconds * 1.6);

    person.offset = approach(person.offset, this.aside(person), seconds * 0.9);
    person.heading = turn(person.heading, headingAlong(leg.route, person.distance), seconds * 5);
    if (person.distance >= leg.route.length) {
      person.distance = leg.route.length;
      person.pause = leg.seconds;
    }
  }

  /** How far from the middle of the way somebody wants to walk. */
  private aside({ legs, leg, distance, side }: Resident): number {
    const route = legs[leg]?.route;
    if (!route || Math.min(distance, route.length - distance) < 5) return 0;
    const onBridge = [distance, Math.min(route.length, distance + NARROWS)].some((at) => {
      pointAlong(route, at, this.point);
      return this.clearance.groundAt(this.point.x, this.point.z) > QUAY_Y + 0.02;
    });
    return onBridge ? BRIDGE_SIDE : PAVEMENT_SIDE + side * 0.8;
  }
}

function settle(layout: CityLayout, clearance: Clearance, random: () => number): Resident | null {
  const home = layout.parcels[Math.floor(random() * layout.parcels.length)];
  if (!home) return null;
  const serving = layout.islands[home.island]?.pier;
  const pier = layout.piers.find(({ island }) => island === serving);
  if (!pier) return null;
  const crossing = layout.bridges.filter((bridge) => bridge.from === home.island || bridge.to === home.island);
  const bridge = crossing[Math.floor(random() * crossing.length)];
  const abroad = bridge ? (bridge.from === home.island ? bridge.to : bridge.from) : home.island;
  const hosts = layout.islands[abroad]?.parcels ?? [];
  const host = layout.parcels[hosts[Math.floor(random() * hosts.length)] ?? home.index];
  if (!host) return null;

  const spot = { x: (random() - 0.5) * 3.4, z: (random() - 0.5) * 4, heading: (random() - 0.5) * 0.9 };
  const stand: Vec3 = { x: pier.position.x + spot.x, y: pier.position.y, z: pier.position.z + spot.z };
  const walk = (from: number, to: number, tail: readonly Vec3[] = []): Route | null => {
    const nodes = shortestPath(layout.graph, from, to);
    return nodes && routeThrough(layout.graph, clearance, nodes, tail);
  };
  const toPier = walk(home.doorNode, pier.node, [stand]);
  const fromPier = walk(host.doorNode, pier.node, [stand]);
  const back = walk(host.doorNode, home.doorNode);
  if (!toPier || !fromPier || !back) return null;

  const person: Resident = {
    legs: [
      { route: toPier, pause: 'pier', seconds: 7 + random() * 14 },
      { route: reverseRoute(fromPier), pause: 'inside', seconds: 5 + random() * 12 },
      { route: back, pause: 'inside', seconds: 6 + random() * 16 },
    ],
    speed: 1.25 + random() * 0.35,
    side: random(),
    spot,
    leg: 0,
    distance: 0,
    pause: 0,
    offset: 0,
    heading: 0,
    phase: random() * 6,
    gait: 1,
    presence: 1,
  };
  // The morning is already under way when the visitor arrives.
  person.leg = Math.floor(random() * person.legs.length);
  person.distance = random() * (person.legs[person.leg]?.route.length ?? 0);
  person.heading = headingAlong(person.legs[person.leg]?.route ?? toPier, person.distance);
  return person;
}

const approach = (value: number, target: number, step: number): number =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step);

function turn(heading: number, target: number, step: number): number {
  const difference = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
  return heading + Math.sign(difference) * Math.min(Math.abs(difference), step);
}
