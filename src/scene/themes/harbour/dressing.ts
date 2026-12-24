import type { BufferGeometry } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { CityLayout } from '../../../domain/types.ts';
import { PIER_LENGTH, QUAY_EDGE, QUAY_Y } from '../../../layout/metrics.ts';
import { createHalos, createPools, type Halo } from './glow.ts';
import { PIER_WIDTH } from './ground.ts';
import type { Spot } from './lamps.ts';
import type { Layer } from './layer.ts';
import { Mold, PART } from './mold.ts';
import { createProps, type Placement } from './props.ts';
import { createFarShore } from './shore.ts';
import type { SharedUniforms } from './shading.ts';

const LAMP_HEIGHT = 4.6;

/** The small things that tell the eye how large a door is. */
export function createDressing(
  layout: CityLayout,
  marks: ReadonlySet<number>,
  lamps: readonly Spot[],
  shared: SharedUniforms,
  pixels: { value: number },
): Layer[] {
  const random = createRandom(layout.seed ^ 0x51f1);
  const halos: Halo[] = lamps.map((lamp) => ({ x: lamp.x, y: QUAY_Y + LAMP_HEIGHT, z: lamp.z, size: 3.4, strength: 0.62 }));
  const layers: Layer[] = [
    createFarShore(layout, shared),
    createProps(lampPost(), lamps.map((lamp) => ({ ...lamp, y: QUAY_Y, tint: 0.2 })), shared),
    createPools(lamps, shared),
  ];

  const bollards: Placement[] = [];
  for (const { rect } of layout.islands) {
    for (let x = rect.minX + 6; x < rect.maxX - 5; x += 6.5) {
      for (const z of [rect.minZ + QUAY_EDGE * 0.4, rect.maxZ - QUAY_EDGE * 0.4]) bollards.push({ x, y: QUAY_Y, z, tint: 0.1 });
    }
  }
  layers.push(createProps(bollard(), bollards, shared));

  const trees: Placement[] = [];
  for (const { blocks } of layout.islands) {
    for (const { rect } of blocks) {
      if (rect.maxZ - rect.minZ < 20) continue;
      const z = (rect.minZ + rect.maxZ) / 2;
      for (let x = rect.minX + 4; x < rect.maxX - 2; x += 5.5) {
        trees.push({ x: x + random() * 2 - 1, y: QUAY_Y, z: z + random() * 2 - 1, turn: random() * 6, scale: 0.75 + random() * 0.6, tint: random() });
      }
    }
  }
  if (trees.length > 0) layers.push(createProps(tree(), trees, shared));

  const boats: Placement[] = [];
  const shelters: Placement[] = [];
  for (const pier of layout.piers) {
    const { x, z } = pier.position;
    shelters.push({ x: x - PIER_WIDTH / 2 + 0.9, y: QUAY_Y, z: z - 0.4, tint: 0.2 });
    halos.push({ x: x - PIER_WIDTH / 2 + 1, y: QUAY_Y + 2.4, z: z - 0.4, size: 4.6, strength: 0.5 });
    const side = random() < 0.5 ? -1 : 1;
    boats.push({ x: x + side * (PIER_WIDTH / 2 + 2), y: 0, z: z + 0.6, turn: random() * 0.12, tint: random(), float: 0.06 });
    if (random() < 0.6) {
      boats.push({ x: x - side * (PIER_WIDTH / 2 + 1.9), y: 0, z: z + PIER_LENGTH * 0.1, turn: Math.PI + random() * 0.1, tint: random(), scale: 0.8, float: 0.07 });
    }
  }
  layers.push(createProps(shelter(), shelters, shared), createProps(boat(), boats, shared));

  // The harbour light stands outside every island, on its own rock.
  const { bounds } = layout;
  const light = { x: bounds.maxX + 30, z: bounds.maxZ - (bounds.maxZ - bounds.minZ) * 0.22 };
  layers.push(createProps(lighthouse(), [{ ...light, y: 0, tint: 0.8 }], shared));
  halos.push({ ...light, y: 19.4, size: 26, strength: 1.5, beacon: 1 });

  const flags = [...marks].map((index) => layout.parcels[index]).filter((parcel) => parcel !== undefined);
  if (flags.length > 0) {
    layers.push(createProps(marker(), flags.map((p) => ({ x: p.x, y: QUAY_Y + p.height, z: p.z })), shared));
    for (const p of flags) halos.push({ x: p.x, y: QUAY_Y + p.height + 2.2, z: p.z, size: 5, strength: 0.7 });
  }
  layers.push(createHalos(halos, shared, pixels));
  return layers;
}

function lampPost(): BufferGeometry {
  return new Mold()
    .box([-0.13, 0.13], [0, 0.5], [-0.13, 0.13], PART.metal)
    .box([-0.05, 0.05], [0.5, LAMP_HEIGHT], [-0.05, 0.05], PART.metal)
    .box([-0.24, 0.24], [LAMP_HEIGHT + 0.12, LAMP_HEIGHT + 0.2], [-0.24, 0.24], PART.metal)
    .box([-0.17, 0.17], [LAMP_HEIGHT - 0.14, LAMP_HEIGHT + 0.12], [-0.17, 0.17], PART.light)
    .build();
}

function bollard(): BufferGeometry {
  return new Mold()
    .box([-0.17, 0.17], [0, 0.46], [-0.17, 0.17], PART.metal)
    .box([-0.27, 0.27], [0.46, 0.62], [-0.2, 0.2], PART.metal)
    .build();
}

/** Clipped courtyard trees: a round crown on a thin stem. */
function tree(): BufferGeometry {
  const mold = new Mold().box([-0.08, 0.08], [0, 2.2], [-0.08, 0.08], PART.dark);
  const [around, up] = [9, 5];
  const at = (i: number, j: number): [number, number, number] => {
    const [a, b] = [(i / around) * 2 * Math.PI, (j / up) * Math.PI];
    // A slightly uneven sphere, the same for every tree; size and turn make them differ.
    const r = 1.25 * (1 + 0.1 * Math.sin(i * 2.4 + j * 1.7));
    return [Math.cos(a) * Math.sin(b) * r, 3.4 - Math.cos(b) * r * 1.2, Math.sin(a) * Math.sin(b) * r];
  };
  for (let j = 0; j < up; j++) {
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [at(i, j), at((i + 1) % around, j), at((i + 1) % around, j + 1), at(i, j + 1)];
      const [mx, my, mz] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 3.4, (a[2] + c[2]) / 2];
      const length = Math.hypot(mx, my, mz) || 1;
      mold.quad(a, b, c, d, [mx / length, my / length, mz / length], PART.roof);
    }
  }
  return mold.build();
}

/** A waiting place: a back wall, a roof and one lamp under it. */
function shelter(): BufferGeometry {
  return new Mold()
    .box([-0.55, -0.45], [0, 2.6], [-2.2, 2.2], PART.dark)
    .box([-0.6, 1.1], [2.6, 2.74], [-2.4, 2.4], PART.metal)
    .soffit([-0.45, 0.9], 2.585, [-1.8, 1.8], PART.glass)
    .box([-0.4, 0.05], [0.42, 0.5], [-1.7, 1.7], PART.metal)
    .build();
}

function boat(): BufferGeometry {
  const mold = new Mold();
  const hull = (y0: number, y1: number, w0: number, w1: number, part: 0 | 7) => {
    const [stern, bow] = [-2.9, 3.6];
    mold.quad([w0, y0, stern], [w0, y0, 1.4], [w1, y1, 1.4], [w1, y1, stern], [0.95, 0.3, 0], part);
    mold.quad([-w0, y0, stern], [-w0, y0, 1.4], [-w1, y1, 1.4], [-w1, y1, stern], [-0.95, 0.3, 0], part);
    mold.quad([w0, y0, 1.4], [0, y0, bow - 0.4], [0, y1, bow], [w1, y1, 1.4], [0.8, 0.2, 0.55], part);
    mold.quad([-w0, y0, 1.4], [0, y0, bow - 0.4], [0, y1, bow], [-w1, y1, 1.4], [-0.8, 0.2, 0.55], part);
    mold.quad([-w0, y0, stern], [w0, y0, stern], [w1, y1, stern], [-w1, y1, stern], [0, 0, -1], part);
  };
  hull(-0.3, 0.35, 0.9, 1.15, PART.dark);
  hull(0.35, 0.8, 1.15, 1.25, PART.wall);
  mold.quad([-1.2, 0.72, -2.9], [1.2, 0.72, -2.9], [1.2, 0.72, 1.4], [-1.2, 0.72, 1.4], [0, 1, 0], PART.metal);
  mold.quad([-1.2, 0.72, 1.4], [1.2, 0.72, 1.4], [0, 0.72, 3.5], [0, 0.72, 3.5], [0, 1, 0], PART.metal);
  mold.box([-0.8, 0.8], [0.72, 1.35], [-1.6, 0.7], PART.wall);
  mold.box([-0.72, 0.72], [1.35, 1.95], [-1.5, 0.6], PART.glass);
  mold.box([-0.9, 0.9], [1.95, 2.07], [-1.8, 0.8], PART.wall);
  mold.box([-0.04, 0.04], [2.07, 4.1], [-0.6, -0.52], PART.metal);
  return mold.build();
}

function lighthouse(): BufferGeometry {
  const mold = new Mold();
  mold.box([-7, 7], [-2, 0.7], [-6, 6], PART.dark);
  mold.box([-5, 5], [0.7, 1.5], [-4.4, 4.4], PART.dark);
  const sides = 12;
  const ring = (y0: number, r0: number, y1: number, r1: number, part: 0 | 1 | 2 | 5) => {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * 2 * Math.PI, ((i + 1) / sides) * 2 * Math.PI];
      const m = (a + b) / 2;
      mold.quad(
        [Math.cos(b) * r0, y0, Math.sin(b) * r0],
        [Math.cos(a) * r0, y0, Math.sin(a) * r0],
        [Math.cos(a) * r1, y1, Math.sin(a) * r1],
        [Math.cos(b) * r1, y1, Math.sin(b) * r1],
        [Math.cos(m), 0.08, Math.sin(m)],
        part,
      );
    }
  };
  ring(1.5, 2.3, 17.6, 1.5, PART.wall);
  ring(17.6, 2.1, 18, 2.1, PART.metal);
  ring(18, 1.05, 20.2, 1.05, PART.light);
  ring(20.2, 1.4, 21.8, 0.1, PART.metal);
  return mold.build();
}

/** A paper-white lantern on the roof of a building that changed in the last commit. */
function marker(): BufferGeometry {
  return new Mold()
    .box([-0.05, 0.05], [0, 1.9], [-0.05, 0.05], PART.metal)
    .box([-0.3, 0.3], [1.9, 2.5], [-0.3, 0.3], PART.light)
    .build();
}
