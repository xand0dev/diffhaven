import { Group, MathUtils, Matrix4, Vector3, Vector4 } from 'three';
import { Waterway } from '../../../layout/waterway.ts';
import { placeLamps } from '../harbour/lamps.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { Mirror } from '../harbour/mirror.ts';
import { drawPlan } from '../harbour/plan-texture.ts';
import { Wake } from '../harbour/wake.ts';
import type { BoatView, CityTheme } from '../types.ts';
import { createAgents, createTrail } from './agents.ts';
import { createDigitRain, createSigns, createVoid } from './air.ts';
import { createBoat } from './boat.ts';
import { piles, steelMaterial, type Cube } from './cubes.ts';
import { createHour, PALETTE, type SharedUniforms } from './light.ts';
import { Parcels } from './parcels.ts';
import { buildingCubes, groundCubes } from './plan.ts';
import { createSea } from './sea.ts';
import { createSignals } from '../signals.ts';
import { createSplash } from './splash.ts';

/** Radius of the light around the foot of a lamp. */
const POOL = 7.5;
const HIGH = 260;
const AWAY = 130;

/** The same city in black steel: every building a stack of cubes, every red cube somebody on an errand. */
export const blocks: CityTheme = {
  id: 'blocks',
  accent: PALETTE.red,
  *build({ layout, marks, quality: first, mood }) {
    const root = new Group();
    const { bounds } = layout;
    const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
    const haze = 1 / (Math.min(420, Math.max(120, reach)) * 2.6);
    const hour = createHour(mood);
    const plan = drawPlan(layout, placeLamps(layout), POOL);
    const parcels = new Parcels(layout);
    const shared: SharedUniforms = {
      ...hour.uniforms,
      uTime: { value: 0 },
      uHaze: { value: haze },
      uPlan: { value: plan.texture },
      uPlanRect: { value: plan.rect },
      uParcels: { value: parcels.texture },
      uBoat: { value: new Vector4() },
      uBeam: { value: new Vector3(0, 0, 1) },
      uFront: { value: new Vector4(0, 0, 0, 0) },
      uAboard: { value: new Matrix4() },
    };
    let quality = first;
    let boat: Readonly<BoatView> | null = null;
    let sinceLast = 0;
    yield;
    const waterway = new Waterway(layout);
    const mirror = new Mirror();
    const wake = new Wake(quality.wake, shared, quality.turns > 1 ? 16 : 4);
    const steel = (cubes: readonly Cube[]): Layer => {
      const material = steelMaterial(shared);
      const { root: parts, geometries } = piles(cubes, material);
      return layer(parts, ...geometries, material);
    };
    yield;
    const agents = createAgents(shared);
    const trail = createTrail(bounds, (x, z) => waterway.clear(x, z), shared);
    const runabout = createBoat(shared);
    const sea = createSea(bounds, shared);
    const splash = createSplash(shared);
    yield;
    const digits = createDigitRain(shared);
    const signals = createSignals(layout, PALETTE.red, shared);
    yield;
    const buildings = steel(buildingCubes(layout, marks));
    yield;
    const ground = steel(groundCubes(layout));
    yield;
    const layers = [
      createVoid(shared), buildings, ground, createSigns(layout, shared), agents, trail, runabout, sea, splash, digits, signals,
    ];
    for (const { object } of layers) root.add(object);

    const economise = () => {
      const weak = quality.tier === 0;
      sea.refine(quality.mesh < 2);
      digits.object.visible = !weak;
    };
    economise();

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
        wake.resize(next.wake);
        economise();
      },
      setSelection: (selection) => parcels.select(selection),
      setEmphasis(emphasis) {
        parcels.emphasise(emphasis);
        signals.set(emphasis);
      },
      setThread: trail.setThread,
      setPeople: agents.set,
      setMood(next, cut) {
        hour.set(next);
        if (cut) hour.update(1000);
      },
      setBoat(next) {
        boat = next;
        runabout.set(next);
      },
      setCourse: trail.setCourse,
      setFront(front) {
        if (front) shared.uFront.value.copy(front.at).setW(front.arriving ? 1 : -1);
        else shared.uFront.value.setW(0);
      },
      update({ time, delta, eye, pixelsPerRadian }) {
        hour.update(delta);
        shared.uTime.value = time;
        // From above the dark is thinner.
        shared.uHaze.value = haze * hour.haze * (1 - 0.72 * MathUtils.smoothstep(eye.y, 18, 120));
        sinceLast = delta;
        parcels.update(delta, time);
        signals.update(delta, pixelsPerRadian);
        trail.update(delta);
        splash.update(delta, boat);
      },
      *prepare({ renderer, scene, camera, width, height }) {
        const near = boat !== null && camera.position.distanceTo(runabout.object.position) < AWAY;
        wake.advance(renderer, sinceLast, near ? boat : null, quality.turns);
        yield;
        const mirrored = quality.mirror > 0 && camera.position.y < HIGH;
        if (mirrored) {
          mirror.resize(width * quality.mirror, height * quality.mirror);
          mirror.draw(renderer, scene, camera, 0, [sea.object, digits.object, splash.object]);
        }
        sea.prepare(camera.position, { mirror: mirrored ? mirror : null, wake: wake.texture, wakeRect: wake.rect });
      },
      dispose() {
        for (const item of [...layers, mirror, wake, parcels]) item.dispose();
        plan.texture.dispose();
        root.removeFromParent();
      },
    };
  },
};
