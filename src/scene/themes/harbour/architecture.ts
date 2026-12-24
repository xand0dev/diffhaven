import type { BufferGeometry } from 'three';
import type { BuildingKind } from '../../../domain/types.ts';
import { Mold, PART } from './mold.ts';

/**
 * Buildings on a unit plot. x and z run from -0.5 to 0.5 and scale with the plot; the front faces +z.
 * Heights use shares of the building or metres from the ground and the roof, so doors stay human in any tower.
 */
export const ARCHITECTURE: Readonly<Record<BuildingKind, readonly (() => BufferGeometry)[]>> = {
  tower: [ribbedTower, steppedTower],
  library: [library],
  workshop: [workshop],
  warehouse: [warehouse],
  group: [group],
};

const DOOR = 0.13;

/** An entrance deep enough to hold light. */
function portal(mold: Mold, front: number, head = 3.1): void {
  mold.quad([-DOOR, { up: 0 }, front], [DOOR, { up: 0 }, front], [DOOR, { up: head }, front], [-DOOR, { up: head }, front], [0, 0, 1], PART.portal);
}

const SIGN = [3.3, 3.86] as const;

/** A board for the name of the file. Only its front is lettered. */
function sign(mold: Mold, half: number, front: number): void {
  mold.quad([-half, { up: SIGN[0] }, front], [half, { up: SIGN[0] }, front], [half, { up: SIGN[1] }, front], [-half, { up: SIGN[1] }, front], [0, 0, 1], PART.sign);
}

const F = 0.485;

/** Source files, first design: slim and vertical, ribs from the canopy to a calm parapet. */
function ribbedTower(): BufferGeometry {
  const mold = new Mold();
  mold.box([-0.43, 0.43], [{ up: 0 }, { down: 0.5 }], [-0.43, 0.43], PART.wall, PART.roof);
  plinth(mold);
  for (const x of [-F, -0.31, -0.16, 0.11, 0.26, F - 0.05]) {
    mold.box([x, x + 0.05], [{ up: 3.9 }, { down: 1.3 }], [0.42, F], PART.concrete);
    mold.box([x, x + 0.05], [{ up: 0 }, { down: 1.3 }], [-F, -0.42], PART.concrete);
  }
  for (const z of [-0.26, -0.02, 0.21]) {
    mold.box([0.42, F], [{ up: 0 }, { down: 1.3 }], [z, z + 0.05], PART.concrete);
    mold.box([-F, -0.42], [{ up: 0 }, { down: 1.3 }], [z, z + 0.05], PART.concrete);
  }
  mold.box([-F, F], [{ down: 1.3 }, { down: 0 }], [0.41, F], PART.concrete, PART.metal);
  mold.box([-F, F], [{ down: 1.3 }, { down: 0 }], [-F, -0.41], PART.concrete, PART.metal);
  mold.box([-F, -0.41], [{ down: 1.3 }, { down: 0 }], [-0.41, 0.41], PART.concrete, PART.metal);
  mold.box([0.41, F], [{ down: 1.3 }, { down: 0 }], [-0.41, 0.41], PART.concrete, PART.metal);
  return mold.build();
}

/** Second design: a slab that steps back once, with a glazed corner and a thin crown. */
function steppedTower(): BufferGeometry {
  const mold = new Mold();
  const step = 0.64;
  mold.box([-0.45, 0.45], [{ up: 0 }, step], [-0.44, 0.44], PART.wall, PART.roof);
  mold.box([-0.45, 0.2], [step, { down: 0.35 }], [-0.44, 0.3], PART.wall, PART.roof);
  plinth(mold);
  mold.box([-F, F], [step - 0.012, step + 0.012], [-0.47, 0.47], PART.metal, PART.roof);
  mold.box([-0.48, 0.23], [{ down: 0.35 }, { down: 0 }], [-0.47, 0.33], PART.metal, PART.roof);
  for (const x of [-F, F - 0.07]) mold.box([x, x + 0.07], [{ up: 3.9 }, step], [0.4, F], PART.concrete);
  mold.box([-F, -0.415], [step, { down: 0.35 }], [0.24, 0.32], PART.concrete);
  mold.box([-F, F], [{ up: 0 }, step], [-F, -0.43], PART.wall, PART.roof);
  return mold.build();
}

/** Slim columns carry a canopy with the name of the file. Behind them the ground floor is all glass. */
function plinth(mold: Mold): void {
  for (const x of [-F, -DOOR - 0.045, DOOR + 0.015, F - 0.03]) mold.box([x, x + 0.03], [{ up: 0 }, { up: SIGN[0] }], [0.44, F], PART.concrete);
  mold.box([-0.5, 0.5], [{ up: SIGN[0] }, { up: SIGN[1] + 0.06 }], [0.3, 0.5], PART.metal);
  mold.soffit([-0.5, 0.5], { up: SIGN[0] }, [0.3, 0.5], PART.light);
  sign(mold, 0.5, 0.503);
  portal(mold, 0.446);
}

/** Documents: wide terraces with long reading windows. */
function library(): BufferGeometry {
  const mold = new Mold();
  const steps: readonly [number, number, number, number][] = [
    [0.48, 0, 0.42, 0.48],
    [0.4, 0.42, 0.74, 0.36],
    [0.3, 0.74, 1, 0.22],
  ];
  for (const [half, from, to, front] of steps) {
    const base = from === 0 ? { up: 0 } : from;
    mold.box([-half, half], [base, to === 1 ? { down: 0.35 } : to], [-0.46, front], PART.wall, PART.roof);
  }
  // Slabs between the terraces run past the walls and draw the horizontals.
  mold.box([-0.5, 0.5], [0.4, 0.43], [-0.48, 0.5], PART.concrete, PART.roof);
  mold.box([-0.42, 0.42], [0.72, 0.75], [-0.47, 0.39], PART.concrete, PART.roof);
  mold.box([-0.33, 0.33], [{ down: 0.35 }, { down: 0 }], [-0.47, 0.26], PART.metal, PART.roof);
  mold.soffit([-0.5, 0.5], 0.4, [0.4, 0.5], PART.concrete);
  portal(mold, 0.485, 2.9);
  sign(mold, 0.3, 0.502);
  mold.box([-0.2, -DOOR], [{ up: 0 }, { up: 3.1 }], [0.44, 0.5], PART.concrete);
  mold.box([DOOR, 0.2], [{ up: 0 }, { up: 3.1 }], [0.44, 0.5], PART.concrete);
  return mold.build();
}

/** Tests: bright halls under a saw-tooth roof. */
function workshop(): BufferGeometry {
  const mold = new Mold();
  mold.box([-0.49, 0.49], [{ up: 0 }, { down: 1.9 }], [-0.49, 0.47], PART.wall, PART.roof);
  const teeth = 3;
  for (let i = 0; i < teeth; i++) {
    const x0 = -0.49 + (0.98 * i) / teeth;
    const x1 = -0.49 + (0.98 * (i + 1)) / teeth;
    const low = { down: 1.9 };
    const high = { down: 0 };
    mold.quad([x0, low, 0.47], [x1, low, 0.47], [x1, high, 0.47], [x0, low, 0.47], [0, 0, 1], PART.concrete);
    mold.quad([x1, low, -0.49], [x0, low, -0.49], [x1, high, -0.49], [x1, high, -0.49], [0, 0, -1], PART.concrete);
    mold.quad([x0, low, 0.47], [x1, high, 0.47], [x1, high, -0.49], [x0, low, -0.49], [-0.5, 0.86, 0], PART.roof);
    mold.quad([x1, low, 0.47], [x1, low, -0.49], [x1, high, -0.49], [x1, high, 0.47], [1, 0, 0], PART.light);
  }
  for (const x of [-0.5, -0.18, 0.14, 0.46]) {
    mold.box([x, x + 0.04], [{ up: 0 }, { down: 1.9 }], [0.46, 0.5], PART.metal);
  }
  portal(mold, 0.475, 3);
  sign(mold, 0.3, 0.503);
  return mold.build();
}

/** Resources: low sheds with a pitched roof and a sliding door. */
function warehouse(): BufferGeometry {
  const mold = new Mold();
  const eaves = { down: 1.7 };
  const ridge = { down: 0 };
  mold.box([-0.47, 0.47], [{ up: 0 }, eaves], [-0.47, 0.46], PART.wall, PART.roof);
  mold.quad([-0.5, eaves, 0.49], [0, ridge, 0.49], [0, ridge, -0.49], [-0.5, eaves, -0.49], [-0.34, 0.94, 0], PART.metal);
  mold.quad([0, ridge, 0.49], [0.5, eaves, 0.49], [0.5, eaves, -0.49], [0, ridge, -0.49], [0.34, 0.94, 0], PART.metal);
  mold.quad([-0.47, eaves, 0.46], [0.47, eaves, 0.46], [0, ridge, 0.46], [0, ridge, 0.46], [0, 0, 1], PART.concrete);
  mold.quad([0.47, eaves, -0.47], [-0.47, eaves, -0.47], [0, ridge, -0.47], [0, ridge, -0.47], [0, 0, -1], PART.concrete);
  mold.box([-0.36, -DOOR - 0.01], [{ up: 0 }, { up: 2.9 }], [0.46, 0.49], PART.metal);
  mold.box([DOOR + 0.01, 0.36], [{ up: 0 }, { up: 2.9 }], [0.46, 0.49], PART.metal);
  portal(mold, 0.465, 2.7);
  sign(mold, 0.3, 0.495);
  return mold.build();
}

/** Several files under one address: a cluster of blocks on a shared podium. */
function group(): BufferGeometry {
  const mold = new Mold();
  mold.box([-0.5, 0.5], [{ up: 0 }, { up: 3.9 }], [-0.5, 0.5], PART.wall, PART.roof);
  mold.box([-0.46, -0.06], [{ up: 3.9 }, { down: 0 }], [-0.44, 0.02], PART.wall, PART.roof);
  mold.box([0, 0.46], [{ up: 3.9 }, 0.78], [-0.46, -0.04], PART.wall, PART.roof);
  mold.box([-0.44, -0.08], [{ up: 3.9 }, 0.6], [0.08, 0.44], PART.wall, PART.roof);
  mold.box([0.04, 0.44], [{ up: 3.9 }, 0.7], [0.04, 0.42], PART.wall, PART.roof);
  portal(mold, 0.505, 2.8);
  sign(mold, 0.3, 0.508);
  return mold.build();
}
