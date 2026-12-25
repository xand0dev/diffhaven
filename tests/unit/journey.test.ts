import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { readDemoPort } from '../../build/demo-snapshot.ts';
import { readDocument } from '../../src/code/document.ts';
import { createResolver } from '../../src/code/resolve.ts';
import type { CityLayout } from '../../src/domain/types.ts';
import { Clearance } from '../../src/layout/clearance.ts';
import { planCity } from '../../src/layout/index.ts';
import { QUAY_Y } from '../../src/layout/metrics.ts';
import { pointAlong, routeBetween } from '../../src/layout/route.ts';
import { CameraRig } from '../../src/scene/camera.ts';
import { cityPose, landingPose, thresholdPose } from '../../src/scene/viewpoints.ts';
import { Courier, easeJourney, LONG_ROUTE } from '../../src/simulation/courier.ts';
import { snapshotOf, synthetic } from './support.ts';

const { snapshot, contents } = await readDemoPort();
const demo = planCity(snapshot);
const demoTrips = await tripsOf();

async function tripsOf(): Promise<[number, number][]> {
  const resolve = createResolver(snapshot);
  const trips: [number, number][] = [];
  for (const [path, text] of Object.entries(contents)) {
    const { imports } = await readDocument(path, text, () => resolve);
    for (const { resolution } of imports) {
      if (resolution.status !== 'resolved') continue;
      const [from, to] = [demo.parcelByPath.get(path), demo.parcelByPath.get(resolution.path)];
      if (from !== undefined && to !== undefined && from !== to) trips.push([from, to]);
    }
  }
  return trips;
}

const large = planCity(snapshotOf(synthetic(900)));
const largeTrips = Array.from({ length: 160 }, (_, i): [number, number] => [(i * 37) % large.parcels.length, (i * 101 + 5) % large.parcels.length]);

describe.each([
  ['every import of the demo', demo, demoTrips],
  ['a larger city', large, largeTrips],
])('journeys through %s', (_, layout, trips) => {
  const clearance = new Clearance(layout);

  it('stay on streets and bridges', () => {
    expect(trips.length).toBeGreaterThan(40);
    for (const [from, to] of trips) {
      const route = routeBetween(layout, clearance, from, to) ?? expect.fail('no route');
      const point = { x: 0, y: 0, z: 0 };
      for (let d = 2; d < route.length - 2; d += 1.5) {
        pointAlong(route, d, point);
        expect(clearance.roofAt(point.x, point.z), `inside a house at ${d}`).toBe(0);
        expect(onGround(layout, point), `on the water at ${d}`).toBe(true);
      }
    }
  });

  it('never put the camera inside a building or below the ground', () => {
    for (const [from, to] of trips) {
      const [start, end] = [layout.parcels[from], layout.parcels[to]];
      const route = routeBetween(layout, clearance, from, to);
      if (!start || !end || !route) continue;
      const camera = new PerspectiveCamera();
      const rig = new CameraRig(camera);
      rig.setCity(layout, clearance);
      rig.cut(thresholdPose(start));
      let arrived = false;
      rig.follow(new Courier(route), thresholdPose(end), () => (arrived = true));
      for (let t = 0; t < 12 && !arrived; t += 1 / 30) {
        rig.update(1 / 30, 1.6, 1440, 900);
        const { x, y, z } = camera.position;
        const roof = clearance.roofAt(x, z);
        expect(roof === 0 || y > roof, `${start.label} → ${end.label}, inside a house at ${t.toFixed(1)} s`).toBe(true);
        expect(y).toBeGreaterThan(QUAY_Y + 0.5);
      }
      expect(arrived).toBe(true);
    }
  });
});

describe('flights', () => {
  it.each([
    ['the demo', demo],
    ['a larger city', large],
  ])('through %s stay above the roofs', (_, layout) => {
    const clearance = new Clearance(layout);
    const poses = [cityPose(layout, 1.6), landingPose(layout, 1.6), ...layout.parcels.filter((_, i) => i % 9 === 0).slice(0, 24).map(thresholdPose)];
    for (const from of poses) {
      for (const to of poses.slice(0, 14)) {
        const camera = new PerspectiveCamera();
        const rig = new CameraRig(camera);
        rig.setCity(layout, clearance);
        rig.cut(from);
        let arrived = false;
        rig.fly(to, () => (arrived = true));
        for (let i = 0; i < 400 && !arrived; i++) {
          rig.update(1 / 30, 1.6, 1440, 900);
          const { x, y, z } = camera.position;
          expect(y > clearance.roofAt(x, z) || clearance.roofAt(x, z) === 0, `inside a house after ${i} frames`).toBe(true);
        }
        expect(arrived).toBe(true);
      }
    }
  });
});

describe('camera and courier', () => {
  it('starts and stops softly and never turns back', () => {
    let last = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      expect(easeJourney(t)).toBeGreaterThanOrEqual(last);
      last = easeJourney(t);
    }
    expect(easeJourney(0)).toBe(0);
    expect(easeJourney(1)).toBe(1);
    expect(easeJourney(0.02)).toBeLessThan(0.004);
  });

  it('hands over without a jump and can continue', () => {
    const clearance = new Clearance(demo);
    const [from, to] = demoTrips[0] ?? expect.fail('no trips');
    const [start, end] = [demo.parcels[from], demo.parcels[to]];
    const route = routeBetween(demo, clearance, from, to);
    if (!start || !end || !route) return expect.fail('no route');
    const camera = new PerspectiveCamera();
    const rig = new CameraRig(camera);
    rig.setCity(demo, clearance);
    rig.cut(thresholdPose(start));
    let arrivals = 0;
    rig.follow(new Courier(route), thresholdPose(end), () => arrivals++);
    for (let i = 0; i < 90; i++) rig.update(1 / 60, 1.6, 1440, 900);
    const before = camera.position.clone();
    expect(rig.release()).toBe(true);
    rig.update(1 / 60, 1.6, 1440, 900);
    expect(camera.position.distanceTo(before)).toBeLessThan(0.05);
    for (let i = 0; i < 600; i++) rig.update(1 / 60, 1.6, 1440, 900);
    expect(arrivals).toBe(0);
    rig.resume();
    for (let i = 0; i < 900; i++) rig.update(1 / 60, 1.6, 1440, 900);
    expect(arrivals).toBe(1);
    expect(rig.pose).toEqual(thresholdPose(end));
  });

  it('has long routes to rise over', () => {
    const clearance = new Clearance(large);
    const longest = Math.max(...largeTrips.map(([from, to]) => routeBetween(large, clearance, from, to)?.length ?? 0));
    expect(longest).toBeGreaterThan(LONG_ROUTE);
  });
});

function onGround(layout: CityLayout, { x, z }: { x: number; z: number }): boolean {
  return (
    layout.islands.some(({ rect }) => x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ) ||
    layout.bridges.some(({ a, b, axis, width }) => {
      const half = width / 2;
      return axis === 'x' ? x >= a.x && x <= b.x && Math.abs(z - a.z) <= half : z >= a.z && z <= b.z && Math.abs(x - a.x) <= half;
    })
  );
}
