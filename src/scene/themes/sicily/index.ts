import { Group, MathUtils, Matrix4, Vector3, Vector4, type Scene, type WebGLRenderer } from 'three';
import { Waterway } from '../../../layout/waterway.ts';
import { Around } from '../harbour/around.ts';
import { createCourse } from '../harbour/course.ts';
import { FoamTile } from '../harbour/foam.ts';
import { createHalos } from '../harbour/glow.ts';
import { freeSpots, placeLamps } from '../harbour/lamps.ts';
import { createLaunch } from '../harbour/launch.ts';
import { Mirror } from '../harbour/mirror.ts';
import { Ocean } from '../harbour/ocean.ts';
import { createPeople } from '../harbour/people.ts';
import { drawPlan } from '../harbour/plan-texture.ts';
import { createRain } from '../harbour/rain.ts';
import { createSpray } from '../harbour/spray.ts';
import { createStrings } from '../harbour/strings.ts';
import { Wake } from '../harbour/wake.ts';
import { createWater } from '../harbour/water.ts';
import { highestOf, Sight } from '../flock.ts';
import { createSignals } from '../signals.ts';
import type { CityTheme } from '../types.ts';
import { createBay } from './bay.ts';
import { createBloom } from './bloom.ts';
import { createBuildings } from './buildings.ts';
import { Caustics } from './caustics.ts';
import { Clouds } from './clouds.ts';
import { createCoast } from './coast.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { furnish } from './dressing.ts';
import { createFlags } from './flags.ts';
import { plantGardens } from './gardens.ts';
import { createGreenery } from './greenery.ts';
import { createGround } from './ground.ts';
import { createHour } from './hours.ts';
import { createInfiorata } from './infiorata.ts';
import { Openness } from './openness.ts';
import { PALETTE } from './palette.ts';
import { SEA } from './sea.ts';
import { casterOf, casting, Shadows } from './shadows.ts';
import { measureShoals } from './shoals.ts';
import { createSilhouettes } from './silhouettes.ts';
import { createSky } from './sky.ts';
import { FESTA, FOLK, JULY } from './summer.ts';
import { createWares } from './wares.ts';
import { Yard } from './yard.ts';

/** Above this height the eye is too far from the water for its mirror to be worth a second look at the whole city. */
const HIGH = 260;
const AWAY = 130;

/** A town in the south of Italy, in full sun: limestone, lime wash, bougainvillea, and a sea one can see the bottom of. */
export const sicily: CityTheme = {
  id: 'sicily',
  accent: PALETTE.bloom,
  *build({ layout, marks, quality: first, mood }) {
    const root = new Group();
    const lamps = placeLamps(layout);
    const plan = drawPlan(layout, lamps);
    const { bounds } = layout;
    const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
    const haze = 1 / (Math.min(420, Math.max(110, reach)) * 3.4);
    yield;
    const hour = createHour(mood);
    const top = highestOf(layout);
    const shadows = new Shadows(bounds, top);
    yield;
    const shoals = measureShoals(layout);
    const base = { ...hour.uniforms, uPlan: { value: plan.texture }, uPlanRect: { value: plan.rect }, ...shadows.uniforms };
    const openness = new Openness(base, first.light === 0);
    const clouds = new Clouds(hour.uniforms, first.light);
    const caustics = new Caustics(0);
    const glints = { uCaustics: { value: caustics.texture }, uCausticsOn: { value: 0 } };
    const shared: SunUniforms = {
      ...base,
      ...glints,
      ...openness.uniforms,
      uTime: { value: 0 },
      uHaze: { value: haze },
      uSteps: { value: first.reflectionSteps },
      uHeaven: { value: clouds.texture },
      uBoat: { value: new Vector4() },
      uBeam: { value: new Vector3(0, 0, 1) },
      uAfloat: { value: new Matrix4() },
      uAboard: { value: new Matrix4() },
      uAboardOn: { value: 0 },
      uAround: { value: null },
      uAroundOn: { value: 0 },
      uShoals: { value: shoals.texture },
      uShoalsRect: { value: shoals.rect },
    };
    let quality = first;
    let boat: Parameters<ReturnType<typeof createLaunch>['set']>[0] = null;
    let sinceLast = 0;
    let frame = 0;
    let cutSky = true;
    const pixels = { value: 900 };
    yield;
    const waterway = new Waterway(layout);
    const most = quality.turns > 1 ? 16 : 4;
    const ocean = new Ocean(quality.waves, most);
    const foam = new FoamTile();
    const around = new Around();
    const mirror = new Mirror();
    const wake = new Wake(quality.wake, shared, most);
    const sky = createSky(shared);
    yield;
    const water = createWater(bounds, shared, SEA);
    const ground = createGround(layout, shared);
    yield;
    const sight = new Sight(bounds, top);
    const buildings = createBuildings(layout, sight, shared);
    yield;
    const open = freeSpots(layout);
    const yards = layout.islands.map((island) => new Yard(layout, island, open, lamps));
    const furniture = furnish(layout, yards, lamps);
    yield;
    const wares = createWares(furniture.wares, sight, shared);
    yield;
    const greenery = createGreenery(plantGardens(layout, yards), sight, shared);
    yield;
    const signals = createSignals(layout, PALETTE.bloom, shared, true);
    const people = createPeople(shared, FOLK);
    const silhouettes = createSilhouettes(shared);
    yield;
    const bloom = createBloom(layout, greenery.material, pixels);
    yield;
    const flags = createFlags(layout, marks, shared, pixels);
    const path = createInfiorata(shared, pixels);
    const launch = createLaunch(shared, JULY);
    const course = createCourse(bounds, (x, z) => waterway.clear(x, z), shared, pixels, FESTA);
    yield;
    const rain = createRain(shared);
    const spray = createSpray(shared, pixels, DAYLIGHT);
    const bay = createBay(layout, wares, shared);
    yield;
    const evening = [createHalos(furniture.halos, shared, pixels), createStrings(furniture.spans, [], layout.seed, shared, pixels, DAYLIGHT)];
    yield;
    const layers = [
      sky, water, createCoast(layout, shared), bay, ground, buildings, greenery, bloom, wares, flags, silhouettes, people, path, launch, course, spray, rain, ...evening, signals,
    ];
    for (const { object } of layers) root.add(object);
    shadows.add(ground, ...buildings.solids, ...greenery.solids, ...wares.solids);
    const hull = casterOf(launch.hull.geometry, casting(launch.hull.material));
    hull.matrixAutoUpdate = false;
    shadows.launch({ casters: [hull] });

    /** The weakest devices do without small things. */
    const economise = () => {
      const { tier, light, mesh } = quality;
      water.refine(mesh);
      for (const { thin } of [wares, greenery]) thin(tier === 0);
      bay.object.visible = tier > 0;
      shadows.resize(light);
      clouds.resize(light);
      caustics.resize([0, 96, 128, 176][light] ?? 0);
      glints.uCaustics.value = caustics.texture;
      glints.uCausticsOn.value = light === 0 ? 0 : 1;
    };
    economise();
    /** What the water does without, and what the varnish of the boat does without besides. */
    const slight = [water, rain, silhouettes].map(({ object }) => object).concat(wares.small, greenery.small);
    const tiny = [launch, spray, people, bloom, flags, course, signals, ...evening].map(({ object }) => object).concat(slight);
    const withPixels = (count: number, draw: () => void) => {
      const seen = pixels.value;
      pixels.value = count;
      draw();
      pixels.value = seen;
    };
    const lookAround = (renderer: WebGLRenderer, scene: Scene, near: boolean, free: boolean) => {
      const on = near && quality.varnish;
      shared.uAround.value = on ? around.texture : null;
      shared.uAroundOn.value = 0;
      if (!on || !boat) return around.forget();
      const { x, y, z } = boat;
      if (free) withPixels(Around.PIXELS, () => around.draw(renderer, scene, x, y + 1.3, z, tiny));
      shared.uAroundOn.value = around.ready ? 1 : 0;
    };
    const look = new Vector3();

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
      setThread: path.set,
      setPeople(buffer) {
        people.set(buffer);
        silhouettes.set(buffer);
      },
      setMood(next, cut) {
        hour.set(next);
        if (!cut) return;
        hour.update(1000);
        cutSky = true;
      },
      setBoat(next) {
        boat = next;
        launch.set(next);
        hull.matrix.copy(launch.object.matrixWorld);
        shared.uBoat.value.w *= Math.min(1, hour.uniforms.uLamps?.value as number);
      },
      setCourse: course.set,
      update({ time, delta, eye, pixelsPerRadian }) {
        hour.update(delta);
        shared.uTime.value = time;
        // From above the town is seen through less of the moisture that lies on the sea.
        shared.uHaze.value = haze * hour.haze * (1 - 0.72 * MathUtils.smoothstep(eye.y, 14, 110));
        rain.object.visible = (hour.uniforms.uRain?.value as number) > 0.01;
        for (const { object } of evening) object.visible = (hour.uniforms.uLamps?.value as number) > 0.01;
        pixels.value = pixelsPerRadian;
        sinceLast = delta;
        buildings.update(delta, time);
        bloom.update(buildings.shown(), delta);
        bay.update(time);
        signals.update(delta, pixelsPerRadian);
        course.update(delta);
        spray.update(delta, boat);
      },
      *prepare({ renderer, scene, camera, width, height }) {
        sight.see(camera);
        if (boat) sight.sail(boat);
        buildings.choose(quality.detail);
        for (const crowd of [greenery, wares]) crowd.update(quality.detail);
        const near = boat !== null && camera.position.distanceTo(launch.object.position) < AWAY;
        camera.getWorldDirection(look);
        // Apart from its mirror the town is drawn once more in a frame: for the sun if light or place have changed, else for the varnish, whose turn comes at least every fifth time.
        const lit = shadows.draw(renderer, hour.key, camera.position, look, near ? boat : null, near && ++frame % 5 === 0);
        yield;
        openness.draw(renderer, lit === 'far');
        yield;
        clouds.draw(renderer, shared.uTime.value, cutSky);
        cutSky = false;
        yield;
        ocean.draw(renderer, shared.uTime.value, quality.turns);
        yield;
        caustics.draw(renderer, ocean, hour.wind, quality.turns);
        yield;
        foam.draw(renderer);
        yield;
        wake.advance(renderer, sinceLast, near ? boat : null, quality.turns);
        yield;
        lookAround(renderer, scene, near, lit === null);
        yield;
        const mirrored = quality.mirror > 0 && camera.position.y < HIGH;
        if (mirrored) {
          mirror.resize(width * quality.mirror, height * quality.mirror);
          withPixels(pixels.value * quality.mirror, () => mirror.draw(renderer, scene, camera, 0, slight));
        }
        water.prepare(camera.position, { sea: ocean, mirror: mirrored ? mirror : null, wake: wake.texture, wakeRect: wake.rect, foam: foam.texture });
      },
      dispose() {
        for (const item of [...layers, shadows, openness, clouds, ocean, caustics, foam, around, mirror, wake]) item.dispose();
        for (const texture of [plan.texture, shoals.texture]) texture.dispose();
        root.removeFromParent();
      },
    };
  },
};
