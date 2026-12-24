import { describe, expect, it } from 'vitest';
import { readDemoPort } from '../../build/demo-snapshot.ts';
import type { CityLayout } from '../../src/domain/types.ts';
import { planCity } from '../../src/layout/index.ts';
import { pointAlong } from '../../src/layout/route.ts';
import { Waterway } from '../../src/layout/waterway.ts';
import { Boat, type Walls } from '../../src/simulation/boat.ts';
import { STEP } from '../../src/simulation/clock.ts';
import { Helmsman } from '../../src/simulation/helmsman.ts';
import { Sea, seaShader, SWELL } from '../../src/simulation/sea.ts';
import { snapshotOf } from './support.ts';

const cityOf = (paths: readonly string[]) => planCity(snapshotOf(paths));
const FLAT = () => 0;
const OPEN: Walls = { push: () => null };
const run = (boat: Boat, seconds: number, throttle: number, rudder: number, level = FLAT, walls = OPEN) => {
  for (let i = 0; i < seconds / STEP; i++) boat.step(STEP, { throttle, rudder }, level, walls);
};

describe('the sea', () => {
  const sea = new Sea({ minX: -100, maxX: 100, minZ: -100, maxZ: 100 });

  it('is the same at the same place and moment, and stays below the quay between the islands', () => {
    const most = SWELL.reduce((sum, wave) => sum + wave.amplitude, 0) * 0.45;
    for (let i = 0; i < 400; i++) {
      const [x, z, t] = [((i * 37) % 200) - 100, ((i * 91) % 200) - 100, i * 1.7];
      expect(sea.height(x, z, t)).toBe(sea.height(x, z, t));
      expect(Math.abs(sea.height(x, z, t))).toBeLessThanOrEqual(most);
    }
  });

  it('is higher outside the harbour', () => {
    const swing = (x: number) => Math.max(...Array.from({ length: 200 }, (_, i) => sea.height(x, 0, i * 0.3)));
    expect(swing(600)).toBeGreaterThan(swing(0) * 2);
  });

  it('hands every wave to the shader', () => {
    expect(seaShader.match(/sum \+=/g)).toHaveLength(SWELL.length);
  });
});

describe('the boat', () => {
  it('gathers way slowly and has a top speed', () => {
    const boat = new Boat();
    run(boat, 1, 1, 0);
    expect(boat.speed).toBeLessThan(4);
    run(boat, 25, 1, 0);
    expect(boat.speed).toBeGreaterThan(12);
    expect(boat.speed).toBeLessThan(15);
    expect(boat.z).toBeGreaterThan(100);
    expect(Math.abs(boat.x)).toBeLessThan(1e-6);
  });

  it('turns to starboard with a positive rudder, leans into the turn and slides a little', () => {
    const boat = new Boat();
    run(boat, 4, 1, 0);
    run(boat, 1.5, 1, 1);
    expect(boat.heading).toBeLessThan(-0.4);
    expect(boat.x).toBeLessThan(0);
    expect(boat.roll).toBeGreaterThan(0.05);
  });

  it('does not turn on the spot without way or motor', () => {
    const boat = new Boat();
    run(boat, 3, 0, 1);
    expect(boat.heading).toBeCloseTo(0, 3);
  });

  it('comes to rest and floats level on flat water', () => {
    const boat = new Boat();
    run(boat, 5, 1, 0.3);
    run(boat, 60, 0, 0);
    expect(Math.abs(boat.speed)).toBeLessThan(0.1);
    expect(Math.abs(boat.pitch) + Math.abs(boat.roll) + Math.abs(boat.heave)).toBeLessThan(0.02);
  });

  it('rides up and down with the waves and never sinks far below them', () => {
    const sea = new Sea({ minX: 0, maxX: 1, minZ: 0, maxZ: 1 });
    sea.wind = 1.6;
    const boat = new Boat();
    boat.moor(0, 500, 1);
    let time = 0;
    let farthest = 0;
    for (let i = 0; i < 3600; i++) {
      time += STEP;
      boat.step(STEP, { throttle: 1, rudder: 0.2 }, (x, z) => sea.height(x, z, time), OPEN);
      farthest = Math.max(farthest, Math.abs(boat.heave - sea.height(boat.x, boat.z, time)));
    }
    expect(farthest).toBeLessThan(0.95);
  });
});

/** Water between the hull and the walls all the way, and the end within reach of the pier. */
function expectSailable(layout: CityLayout): void {
  const waterway = new Waterway(layout);
  const [home, ...others] = waterway.berths;
  if (!home) throw new Error('The city has no berth');
  for (const berth of others) {
    const course = waterway.course(home, berth);
    expect(course, `berth of island ${berth.pier.island}`).not.toBeNull();
    if (!course) continue;
    for (let at = 6; at < course.length - 6; at += 1.5) {
      const { x, z } = pointAlong(course, at, { x: 0, y: 0, z: 0 });
      expect(waterway.clear(x, z), `at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(1.2);
    }
  }
}

describe('the waterway', () => {
  const small = cityOf(['src/app/a.ts', 'src/core/b.ts', 'src/ui/c.ts', 'docs/d.md', 'tests/e.test.ts', 'README.md']);
  const many = cityOf(Array.from({ length: 900 }, (_, i) => `pkg${i % 30}/part${i % 7}/file${i}.ts`));

  it('joins every pier with every other over water', () => {
    expectSailable(small);
    expect(many.islands.length).toBeGreaterThan(15);
    expectSailable(many);
  });

  it('gives the same course for the same plan', () => {
    const [a, b] = [new Waterway(many), new Waterway(many)];
    const [from, to] = [a.berths[0], a.berths.at(-1)];
    if (!from || !to) throw new Error('No berths');
    expect(a.course(from, to)).toEqual(b.course(from, to));
  });

  it('sends a boat off with open water before the bow', async () => {
    const demo = planCity((await readDemoPort()).snapshot);
    for (const layout of [small, many, demo]) {
      const waterway = new Waterway(layout);
      const [home] = waterway.berths;
      if (!home) throw new Error('No berths');
      const boat = new Boat();
      const start = waterway.departure(home);
      expect(Math.hypot(start.x - home.x, start.z - home.z)).toBeLessThan(13);
      boat.moor(start.x, start.z, start.heading);
      let hardest = 0;
      for (let t = 0; t < 4; t += STEP) {
        boat.step(STEP, { throttle: 1, rudder: 0 }, FLAT, waterway);
        hardest = Math.max(hardest, boat.bump);
      }
      expect(hardest).toBe(0);
      expect(boat.speed).toBeGreaterThan(6);
    }
  });

  it('lets a helmsman bring the boat to every pier without touching a wall hard', () => {
    for (const layout of [small, many]) {
      const waterway = new Waterway(layout);
      const boat = new Boat();
      const [home] = waterway.berths;
      if (!home) throw new Error('No berths');
      boat.moor(home.x, home.z, home.heading);
      for (const berth of waterway.berths.slice(1, 9)) {
        const course = waterway.course(boat, berth);
        if (!course) throw new Error('No course');
        const helmsman = new Helmsman(course, (x, z) => waterway.clear(x, z));
        let hardest = 0;
        let seconds = 0;
        while (!helmsman.arrived && seconds < 400) {
          helmsman.observe(boat);
          boat.step(STEP, helmsman.steer(boat), FLAT, waterway);
          hardest = Math.max(hardest, boat.bump);
          seconds += STEP;
        }
        expect(helmsman.arrived, `island ${berth.pier.island}`).toBe(true);
        expect(Math.hypot(boat.x - berth.x, boat.z - berth.z)).toBeLessThan(8);
        expect(hardest, `island ${berth.pier.island}`).toBeLessThan(2.5);
      }
    }
  });

  it('keeps the boat out of the quays under full power from any side', () => {
    const waterway = new Waterway(small);
    const { bounds } = small;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * 2 * Math.PI;
      const boat = new Boat();
      const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
      const centre = { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
      boat.moor(centre.x + Math.sin(angle) * reach, centre.z + Math.cos(angle) * reach, angle + Math.PI);
      for (let k = 0; k < 60 / STEP; k++) {
        boat.step(STEP, { throttle: 1, rudder: Math.sin(k / 200) * 0.6 }, FLAT, waterway);
        if (k % 20 === 0) expect(waterway.clear(boat.x, boat.z)).toBeGreaterThan(0.6);
      }
    }
  });
});
