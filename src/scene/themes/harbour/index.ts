import { Group, MathUtils, Matrix4, Vector3, Vector4, type Scene, type WebGLRenderer } from 'three';
import { Waterway } from '../../../layout/waterway.ts';
import type { CityTheme } from '../types.ts';
import { Around } from './around.ts';
import { highestOf, Sight } from '../flock.ts';
import { createSignals } from '../signals.ts';
import { createBuildings } from './buildings.ts';
import { createCourse } from './course.ts';
import { createDressing } from './dressing.ts';
import { createFjord } from './fjord.ts';
import { FoamTile } from './foam.ts';
import { createGround } from './ground.ts';
import { Heaven } from './heaven.ts';
import { placeLamps } from './lamps.ts';
import { createLaunch } from './launch.ts';
import { Mirror } from './mirror.ts';
import { createHour } from './moods.ts';
import { Ocean } from './ocean.ts';
import { PALETTE } from './palette.ts';
import { createPeople } from './people.ts';
import { drawPlan } from './plan-texture.ts';
import { createCopies, propMaterial } from './props.ts';
import { createRain } from './rain.ts';
import type { SharedUniforms } from './shading.ts';
import { createSky } from './sky.ts';
import { createSpray } from './spray.ts';
import { createThread } from './thread.ts';
import { createGulls, createTraffic, crewed, FERRIES, steamer } from './traffic.ts';
import { Wake } from './wake.ts';
import { createWater } from './water.ts';

/** Above this height the eye is too far from the water for its mirror to be worth a second look at the whole city. */
const HIGH = 260;
/** Farther away than this nobody sees the waves of the boat or what its varnish mirrors. */
const AWAY = 130;

/** The base look of Diffhaven: a northern harbour at night, at sunrise or in the rain. */
export const harbour: CityTheme = {
  id: 'harbour',
  accent: PALETTE.amber,
  *build({ layout, marks, quality: first, mood }) {
    const root = new Group();
    const lamps = placeLamps(layout);
    const plan = drawPlan(layout, lamps);
    const { bounds } = layout;
    const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
    const haze = 1 / (Math.min(420, Math.max(110, reach)) * 3.4);
    const hour = createHour(mood);
    const shared: SharedUniforms = {
      ...hour.uniforms,
      uTime: { value: 0 },
      uHaze: { value: haze },
      uPlan: { value: plan.texture },
      uPlanRect: { value: plan.rect },
      uSteps: { value: first.reflectionSteps },
      uHeaven: { value: null },
      uBoat: { value: new Vector4() },
      uBeam: { value: new Vector3(0, 0, 1) },
      uAfloat: { value: new Matrix4() },
      uAboard: { value: new Matrix4() },
      uAboardOn: { value: 0 },
      uAround: { value: null },
      uAroundOn: { value: 0 },
    };
    let quality = first;
    let boat: Parameters<ReturnType<typeof createLaunch>['set']>[0] = null;
    let sinceLast = 0;
    const pixels = { value: 900 };
    const waterway = new Waterway(layout);
    yield;
    const heaven = new Heaven(shared);
    shared.uHeaven.value = heaven.texture;
    const most = quality.turns > 1 ? 16 : 4;
    const ocean = new Ocean(quality.waves, most);
    const foam = new FoamTile();
    const around = new Around();
    const mirror = new Mirror();
    const wake = new Wake(quality.wake, shared, most);
    const sky = createSky(shared);
    const water = createWater(bounds, shared);
    yield;
    const sight = new Sight(layout.bounds, highestOf(layout));
    const buildings = createBuildings(layout, sight, shared);
    const signals = createSignals(layout, PALETTE.amber, shared);
    yield;
    const people = createPeople(shared);
    const thread = createThread(shared, pixels);
    const launch = createLaunch(shared);
    const course = createCourse(bounds, (x, z) => waterway.clear(x, z), shared, pixels);
    const rain = createRain(shared);
    const spray = createSpray(shared, pixels);
    yield;
    const stuff = propMaterial(shared);
    const ferries = { ships: createCopies(steamer().build(), stuff, crewed(FERRIES)), rounds: FERRIES };
    const traffic = createTraffic(layout, [ferries], createGulls(layout, shared));
    yield;
    const dressing = createDressing(layout, marks, lamps, sight, stuff, shared, pixels);
    yield;
    const layers = [
      sky, water, createFjord(layout, shared), traffic, createGround(layout, shared), buildings, ...dressing.layers, people, thread, launch, course, spray, rain, signals,
    ];
    for (const { object } of layers) root.add(object);

    /** The weakest devices do without small things. */
    const economise = () => {
      const weak = quality.tier === 0;
      water.refine(quality.mesh);
      dressing.thin(weak);
      traffic.object.visible = !weak;
    };
    economise();
    const withPixels = (count: number, draw: () => void) => {
      const seen = pixels.value;
      pixels.value = count;
      draw();
      pixels.value = seen;
    };
    /** Varnish and chrome show the harbour around the boat. */
    const lookAround = (renderer: WebGLRenderer, scene: Scene, near: boolean) => {
      const on = near && quality.varnish;
      shared.uAround.value = on ? around.texture : null;
      shared.uAroundOn.value = 0;
      if (!on || !boat) return around.forget();
      const { x, y, z } = boat;
      withPixels(Around.PIXELS, () => around.draw(renderer, scene, x, y + 1.3, z, [water.object, launch.object, rain.object, spray.object, ...dressing.small]));
      shared.uAroundOn.value = around.ready ? 1 : 0;
    };

    return {
      root,
      get exposure() {
        return hour.exposure;
      },
      get wind() {
        return hour.wind;
      },
      setQuality(next) {
        quality = next;
        shared.uSteps.value = next.reflectionSteps;
        ocean.resize(next.waves);
        wake.resize(next.wake);
        economise();
      },
      setSelection: buildings.setSelection,
      setEmphasis(emphasis) {
        hour.hush(emphasis !== null);
        buildings.setEmphasis(emphasis);
        signals.set(emphasis);
      },
      setThread: thread.set,
      setPeople: people.set,
      setMood(next, cut) {
        hour.set(next);
        if (cut) hour.update(1000);
      },
      setBoat(next) {
        boat = next;
        launch.set(next);
      },
      setCourse: course.set,
      update({ time, delta, eye, pixelsPerRadian }) {
        hour.update(delta);
        shared.uTime.value = time;
        // Mist lies on the water. From above the harbour is seen through less of it.
        shared.uHaze.value = haze * hour.haze * (1 - 0.62 * MathUtils.smoothstep(eye.y, 18, 120));
        rain.object.visible = (hour.uniforms.uRain?.value as number) > 0.01;
        pixels.value = pixelsPerRadian;
        sinceLast = delta;
        buildings.update(delta, time);
        signals.update(delta, pixelsPerRadian);
        traffic.update(time);
        course.update(delta);
        spray.update(delta, boat);
      },
      *prepare({ renderer, scene, camera, width, height }) {
        sight.see(camera);
        if (boat) sight.sail(boat);
        buildings.choose(quality.detail);
        dressing.choose(quality.detail);
        heaven.draw(renderer, quality.light);
        yield;
        ocean.draw(renderer, shared.uTime.value, quality.turns);
        yield;
        foam.draw(renderer);
        yield;
        const near = boat !== null && camera.position.distanceTo(launch.object.position) < AWAY;
        wake.advance(renderer, sinceLast, near ? boat : null, quality.turns);
        yield;
        lookAround(renderer, scene, near);
        yield;
        const mirrored = quality.mirror > 0 && camera.position.y < HIGH;
        if (mirrored) {
          mirror.resize(width * quality.mirror, height * quality.mirror);
          withPixels(pixels.value * quality.mirror, () => mirror.draw(renderer, scene, camera, 0, [water.object, rain.object, ...dressing.small]));
        }
        water.prepare(camera.position, { sea: ocean, mirror: mirrored ? mirror : null, wake: wake.texture, wakeRect: wake.rect, foam: foam.texture });
      },
      dispose() {
        for (const item of [...layers, stuff, heaven, ocean, foam, around, mirror, wake]) item.dispose();
        plan.texture.dispose();
        root.removeFromParent();
      },
    };
  },
};
