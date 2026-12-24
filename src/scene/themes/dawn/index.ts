import { Group, MathUtils } from 'three';
import type { CityTheme } from '../types.ts';
import { createBuildings } from './buildings.ts';
import { createDressing } from './dressing.ts';
import { createGround } from './ground.ts';
import { placeLamps } from './lamps.ts';
import { createPeople } from './people.ts';
import { drawPlan } from './plan-texture.ts';
import type { SharedUniforms } from './shading.ts';
import { createSky } from './sky.ts';
import { createThread } from './thread.ts';
import { createWater } from './water.ts';

/** The base look of Diffhaven: a northern harbour after rain, before sunrise. */
export const dawn: CityTheme = {
  id: 'dawn',
  create({ layout, marks, quality }) {
    const root = new Group();
    const lamps = placeLamps(layout);
    const plan = drawPlan(layout, lamps);
    const { bounds } = layout;
    const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
    const haze = 1 / (Math.min(420, Math.max(110, reach)) * 3.4);
    const shared: SharedUniforms = {
      uTime: { value: 0 },
      uHaze: { value: haze },
      uPlan: { value: plan.texture },
      uPlanRect: { value: plan.rect },
      uSteps: { value: quality.reflectionSteps },
    };
    const pixels = { value: 900 };
    const buildings = createBuildings(layout, shared);
    const people = createPeople(shared);
    const thread = createThread(shared, pixels);
    const layers = [
      createSky(shared),
      createWater(shared),
      createGround(layout, shared),
      buildings,
      ...createDressing(layout, marks, lamps, shared, pixels),
      people,
      thread,
    ];
    for (const { object } of layers) root.add(object);

    return {
      root,
      setQuality: (next) => (shared.uSteps.value = next.reflectionSteps),
      setSelection: buildings.setSelection,
      setThread: thread.set,
      setPeople: people.set,
      update({ time, delta, eye, pixelsPerRadian }) {
        shared.uTime.value = time;
        // Mist lies on the water. From above the harbour is seen through less of it.
        shared.uHaze.value = haze * (1 - 0.62 * MathUtils.smoothstep(eye.y, 18, 120));
        pixels.value = pixelsPerRadian;
        buildings.update(delta, time);
      },
      dispose() {
        for (const item of layers) item.dispose();
        plan.texture.dispose();
        root.removeFromParent();
      },
    };
  },
};
