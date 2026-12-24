import { Group, MathUtils, Vector3, Vector4 } from 'three';
import { Waterway } from '../../../layout/waterway.ts';
import type { CityTheme } from '../types.ts';
import { createBuildings } from './buildings.ts';
import { createCourse } from './course.ts';
import { createDressing } from './dressing.ts';
import { createFjord } from './fjord.ts';
import { createGround } from './ground.ts';
import { Heaven } from './heaven.ts';
import { placeLamps } from './lamps.ts';
import { createLaunch } from './launch.ts';
import { Mirror } from './mirror.ts';
import { Moods } from './moods.ts';
import { createPeople } from './people.ts';
import { drawPlan } from './plan-texture.ts';
import { createRain } from './rain.ts';
import { Ripples } from './ripples.ts';
import type { SharedUniforms } from './shading.ts';
import { createSky } from './sky.ts';
import { createSpray } from './spray.ts';
import { createThread } from './thread.ts';
import { createTraffic } from './traffic.ts';
import { Wake } from './wake.ts';
import { createWater } from './water.ts';

/** Above this height the eye is too far from the water for its mirror to be worth a second look at the whole city. */
const HIGH = 260;

/** The base look of Diffhaven: a northern harbour at night, before sunrise or in the rain. */
export const harbour: CityTheme = {
  id: 'harbour',
  create({ layout, marks, quality: first, mood }) {
    const root = new Group();
    const lamps = placeLamps(layout);
    const plan = drawPlan(layout, lamps);
    const { bounds } = layout;
    const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
    const haze = 1 / (Math.min(420, Math.max(110, reach)) * 3.4);
    const moods = new Moods(mood);
    const shared: SharedUniforms = {
      ...moods.uniforms,
      uTime: { value: 0 },
      uHaze: { value: haze },
      uPlan: { value: plan.texture },
      uPlanRect: { value: plan.rect },
      uSteps: { value: first.reflectionSteps },
      uHeaven: { value: null },
      uBoat: { value: new Vector4() },
      uBeam: { value: new Vector3(0, 0, 1) },
    };
    let quality = first;
    let boat: Parameters<ReturnType<typeof createLaunch>['set']>[0] = null;
    let sinceLast = 0;
    const pixels = { value: 900 };
    const waterway = new Waterway(layout);
    const heaven = new Heaven(shared);
    shared.uHeaven.value = heaven.texture;
    const ripples = new Ripples(quality.ripples);
    const mirror = new Mirror();
    const wake = new Wake(quality.wake, shared);
    const sky = createSky(shared);
    const water = createWater(bounds, shared);
    const buildings = createBuildings(layout, shared);
    const people = createPeople(shared);
    const thread = createThread(shared, pixels);
    const launch = createLaunch(shared);
    const course = createCourse(bounds, (x, z) => waterway.clear(x, z), shared, pixels);
    const rain = createRain(shared);
    const spray = createSpray(shared, pixels);
    const traffic = createTraffic(layout, shared);
    const dressing = createDressing(layout, marks, lamps, shared, pixels);
    const layers = [
      sky, water, createFjord(layout, shared), traffic, createGround(layout, shared), buildings, ...dressing.layers, people, thread, launch, course, spray, rain,
    ];
    for (const { object } of layers) root.add(object);

    return {
      root,
      get exposure() {
        return moods.exposure;
      },
      get wind() {
        return moods.wind;
      },
      setQuality(next) {
        quality = next;
        shared.uSteps.value = next.reflectionSteps;
        ripples.resize(next.ripples);
        wake.resize(next.wake);
      },
      setSelection: buildings.setSelection,
      setThread: thread.set,
      setPeople: people.set,
      setMood(next, cut) {
        moods.set(next);
        if (cut) moods.update(1000);
      },
      setBoat(next) {
        boat = next;
        launch.set(next);
      },
      setCourse: course.set,
      update({ time, delta, eye, pixelsPerRadian }) {
        moods.update(delta);
        shared.uTime.value = time;
        // Mist lies on the water. From above the harbour is seen through less of it.
        shared.uHaze.value = haze * moods.haze * (1 - 0.62 * MathUtils.smoothstep(eye.y, 18, 120));
        rain.object.visible = (moods.uniforms.uRain?.value as number) > 0.01;
        pixels.value = pixelsPerRadian;
        sinceLast = delta;
        buildings.update(delta, time);
        traffic.update(time);
        dressing.update(eye);
        course.update(delta);
        spray.update(delta, boat);
      },
      prepare({ renderer, scene, camera, width, height }) {
        heaven.draw(renderer, quality.tier === 0);
        ripples.draw(renderer, shared.uTime.value);
        wake.advance(renderer, sinceLast, boat);
        const mirrored = quality.mirror > 0 && camera.position.y < HIGH;
        if (mirrored) {
          mirror.resize(width * quality.mirror, height * quality.mirror);
          const seen = pixels.value;
          pixels.value = seen * quality.mirror;
          mirror.draw(renderer, scene, camera, 0, [water.object, rain.object, ...dressing.small]);
          pixels.value = seen;
        }
        water.prepare(camera.position, {
          ripples: ripples.texture, mirror: mirrored ? mirror.texture : null, mirrorMatrix: mirror.matrix, wake: wake.texture, wakeRect: wake.rect,
        });
      },
      dispose() {
        for (const item of [...layers, heaven, ripples, mirror, wake]) item.dispose();
        plan.texture.dispose();
        root.removeFromParent();
      },
    };
  },
};
