import { describe, expect, it } from 'vitest';
import { readDemoPort } from '../../build/demo-snapshot.ts';
import { eyeOf } from '../../src/domain/pose.ts';
import type { CityLayout } from '../../src/domain/types.ts';
import { bridgeRise, haunch, openSpan } from '../../src/layout/bridges.ts';
import { Clearance } from '../../src/layout/clearance.ts';
import { planCity } from '../../src/layout/index.ts';
import { QUAY_Y } from '../../src/layout/metrics.ts';
import { Operator } from '../../src/scene/operator.ts';
import { seenFov } from '../../src/scene/viewpoints.ts';
import { Voyage } from '../../src/simulation/voyage.ts';
import { snapshotOf } from './support.ts';

const demo = planCity((await readDemoPort()).snapshot);
const large = planCity(snapshotOf(Array.from({ length: 900 }, (_, i) => `src/part${i % 13}/area${i % 5}/file${i}.ts`)));
const DT = 1 / 60;

/** Sails from pier to pier and hands every picture to `look`. */
function sail(layout: CityLayout, ways: number, aspect: number, look: (at: { voyage: Voyage; operator: Operator; shot: ReturnType<Operator['step']>; seconds: number }) => void): void {
  const clearance = new Clearance(layout);
  const { islands, parcels } = layout;
  for (let way = 0; way < ways; way++) {
    const voyage = new Voyage(layout);
    const parcelOn = (island: number) => parcels[islands[island % islands.length]?.parcels[0] ?? 0];
    const [from, to] = [parcelOn(way), parcelOn(way * 5 + 3)];
    if (!from || !to || from.island === to.island) continue;
    voyage.moorAt(from);
    voyage.setCourse(to);
    const view = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, speed: 0, power: 0, rudder: 0 };
    const place = () => Object.assign(view, { x: voyage.boat.x, z: voyage.boat.z, heading: voyage.boat.heading, speed: voyage.boat.speed });
    place();
    const operator = new Operator(view, clearance, aspect);
    for (let t = 0; t < 150 && voyage.status === 'under-way'; t += DT) {
      voyage.step(DT, t, true);
      place();
      look({ voyage, operator, shot: operator.step(DT, aspect), seconds: t });
    }
  }
}

const [WIDE, TALL] = [16 / 9, 390 / 844];

describe.each([['the demo', demo, 8, WIDE], ['the demo on a phone', demo, 8, TALL], ['a large plan', large, 14, WIDE], ['a large plan on a phone', large, 14, TALL]] as const)('the camera aboard in %s', (_, layout, ways, aspect) => {
  const clearance = new Clearance(layout);

  it('passes below every arch and never through one', () => {
    let below = 0;
    const wrong: string[] = [];
    sail(layout, ways, aspect, ({ shot, seconds }) => {
      const eye = eyeOf(shot.pose);
      const bridge = clearance.bridgeAt(eye.x, eye.z, 0.4);
      if (!bridge) return;
      below++;
      const [from, to] = openSpan(bridge.length);
      const underside = QUAY_Y + bridgeRise(bridge.t) - haunch(bridge.t, bridge.length);
      if (eye.y > underside - 0.3 || bridge.t < from || bridge.t > to) wrong.push(`${seconds.toFixed(1)} s: ${eye.y.toFixed(2)} m under ${underside.toFixed(2)} at ${bridge.t.toFixed(2)}`);
    });
    expect(below).toBeGreaterThan(30);
    expect(wrong).toEqual([]);
  });

  it('keeps the lens over open water, away from what stands on the quays', () => {
    let [dry, all] = [0, 0];
    let least = Infinity;
    let lowest = Infinity;
    sail(layout, ways, aspect, ({ shot }) => {
      const eye = eyeOf(shot.pose);
      const shore = clearance.shoreAt(eye.x, eye.z);
      all++;
      if (shore < 1) dry++;
      // Cargo on a pier is 1.6 m high: a lens that has to pass over it may not pass through it.
      if (shore < 0.3 && !clearance.bridgeAt(eye.x, eye.z, 4)) lowest = Math.min(lowest, eye.y - QUAY_Y);
      least = Math.min(least, shore);
    });
    expect(dry / all, `${least.toFixed(1)} m at the worst`).toBeLessThan(0.02);
    expect(lowest).toBeGreaterThan(2);
  });

  it('has no shelter of a pier between the lens and the boat', () => {
    let [hidden, all] = [0, 0];
    sail(layout, ways, aspect, ({ voyage, shot }) => {
      const eye = eyeOf(shot.pose);
      all++;
      for (let share = 0.05; share <= 1; share += 0.05) {
        const [x, y, z] = [voyage.boat.x + (eye.x - voyage.boat.x) * share, 1 + (eye.y - 1) * share, voyage.boat.z + (eye.z - voyage.boat.z) * share];
        if (y > QUAY_Y + 2.7 || !clearance.shelterAt(x, z, 0)) continue;
        hidden++;
        break;
      }
    });
    expect(hidden / all).toBeLessThan(0.0005);
  });

  it('has the whole boat in the picture', () => {
    let [cut, all] = [0, 0];
    sail(layout, ways, aspect, ({ voyage, shot }) => {
      const { pose, aside } = shot;
      const eye = eyeOf(pose);
      const tan = Math.tan((seenFov(pose.fov, aspect) * Math.PI) / 360) * aspect;
      const across = [-3.9, 3.9].map((along) => {
        const [dx, dz] = [voyage.boat.x + Math.sin(voyage.boat.heading) * along - eye.x, voyage.boat.z + Math.cos(voyage.boat.heading) * along - eye.z];
        const depth = -dx * Math.sin(pose.yaw) - dz * Math.cos(pose.yaw);
        return (dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw)) / (depth * tan) - 2 * aside;
      });
      all++;
      if (Math.max(...across.map(Math.abs)) > 0.98) cut++;
    });
    // Where the boat turns on the spot below a bridge the eye cannot go far enough off for an upright screen.
    // In a narrow canal it cannot either.
    expect(cut / all).toBeLessThan(aspect < 1 ? 0.05 : 0.015);
  });

  it('moves without a jump', () => {
    let worst = 0;
    let before: { voyage: unknown; x: number; y: number; z: number } | null = null;
    sail(layout, ways, aspect, ({ voyage, shot }) => {
      const eye = eyeOf(shot.pose);
      if (before?.voyage === voyage) worst = Math.max(worst, Math.hypot(eye.x - before.x, eye.y - before.y, eye.z - before.z) / DT);
      before = { voyage, ...eye };
    });
    // An upright screen needs a longer arm to hold the hull, so the eye has further to go in a bend.
    expect(worst).toBeLessThan(aspect < 1 ? 36 : 24);
  });
});
