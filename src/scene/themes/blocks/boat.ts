import { Euler, Group, Matrix4, Vector3 } from 'three';
import type { BoatView } from '../types.ts';
import { deckAt, DRAUGHT, skinAt } from '../harbour/hull.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { pile, steelMaterial, type Cube } from './cubes.ts';
import type { SharedUniforms } from './light.ts';

export interface BlockBoat extends Layer {
  set(boat: Readonly<BoatView> | null): void;
}

const EDGE = 0.235;
const [ACROSS, FROM, TO] = [6, -17, 18];
/** The cockpit, from stern to bow. */
const COCKPIT = [-1.75, 1.15] as const;
const EYE = [0, 0.72, 3.3] as const;

/** Half width of the hull at a height and a place along it, or zero outside. */
function halfAt(z: number, y: number): number {
  let [best, nearest] = [0, Infinity];
  for (let i = 0; i <= 40; i++) {
    for (let j = 0; j <= 24; j++) {
      const [x, py, pz] = skinAt(i / 40, j / 24);
      const off = Math.hypot(pz - z, (py - y) * 1.4);
      if (off < nearest) [best, nearest] = [x, off];
    }
  }
  return nearest < EDGE * 0.95 ? best : 0;
}

/** The runabout of the harbour, on the same lines, put together from cubes. Its pilot is one red cube. */
export function boatCubes(): Cube[] {
  const cubes: Cube[] = [];
  const size = EDGE * 0.95;
  const put = (x: number, y: number, z: number, look: Partial<Cube>, scale = size) =>
    cubes.push({ x, y, z, width: scale, height: scale, depth: scale, tone: 0.2, flight: 5, ...look });
  const rows = Array.from({ length: 8 }, (_, j) => -DRAUGHT + (j + 0.5) * EDGE);
  for (let k = FROM; k <= TO; k++) {
    const z = k * EDGE;
    const { up, half } = deckAt(z);
    const inside = z > COCKPIT[0] && z < COCKPIT[1];
    for (const y of rows) {
      const top = y + EDGE > up;
      if (y - EDGE * 0.4 > up) continue;
      const wide = top ? half : halfAt(z, y);
      const reach = Math.min(ACROSS, Math.floor(wide / EDGE + 0.35));
      for (let i = -reach; i <= reach; i++) {
        const side = Math.abs(i) === reach;
        if (inside && !side && y > 0.02) continue;
        if (!side && !top && !(inside && y < 0.1)) continue;
        // One red line runs around the hull under the deck.
        const line = side && !top && y + 2 * EDGE > up;
        const chance = Math.abs(Math.sin(i * 12.9 + k * 78.2 + y * 37.7));
        put(i * EDGE, y, z, line ? { tone: 0.2, red: 0.3 } : { tone: top ? 0.4 + 0.1 * chance : 0.12 + 0.1 * chance });
      }
    }
  }
  const bench = (z: number, y: number, rows1: number) => {
    for (let i = -3; i <= 3; i++) {
      for (let k = 0; k < rows1; k++) put(i * EDGE, y, z + k * EDGE, { tone: 0.95 });
      put(i * EDGE, y + EDGE, z - EDGE, { tone: 0.85 });
    }
  };
  bench(-1.3, 0.36, 2);
  bench(-0.05, 0.36, 2);
  for (let i = -3; i <= 3; i++) for (let k = 0; k < 5; k++) put(i * EDGE, 0.83, -3.2 + k * EDGE, { tone: 0.92 });
  // Windscreen, wheel and pilot.
  for (let i = -4; i <= 4; i++) {
    const z = 1.45 - Math.abs(i) * 0.09;
    put(i * EDGE, 1.0, z, { tone: 1, white: 0.1, height: 0.3, depth: 0.05 });
    put(i * EDGE, 1.17, z - 0.02, { tone: 1, height: 0.05, depth: 0.07 });
  }
  put(0.47, 0.86, 0.62, { tone: 0.6, width: 0.38, height: 0.38, depth: 0.06 });
  put(0.47, 0.79, 0.16, { red: 0.42, tone: 0.5 }, 0.44);
  put(0.47, 1.2, 0.2, { red: 0.62, tone: 0.5 }, 0.29);
  put(...EYE, { white: 1.6 }, 0.17);
  put(0, 1.5, -3.45, { tone: 0.5, width: 0.05, height: 1.4, depth: 0.05 });
  put(0, 2.2, -3.45, { red: 1.6 }, 0.16);
  for (const side of [-1, 1]) put(side * 0.72, 0.1, -4.06, { red: 1.1 }, 0.17);
  return cubes;
}

export function createBoat(shared: SharedUniforms): BlockBoat {
  const root = new Group();
  root.visible = false;
  const material = steelMaterial(shared);
  const mesh = pile(boatCubes(), material);
  root.add(mesh);
  const turn = new Euler(0, 0, 0, 'YXZ');
  const matrix = new Matrix4();
  const eye = new Vector3();
  return {
    ...layer(root, mesh.geometry, material),
    set(boat) {
      root.visible = boat !== null;
      shared.uBoat.value.w = boat ? 1 : 0;
      if (!boat) return;
      turn.set(-boat.pitch, boat.heading, boat.roll);
      root.position.set(boat.x, boat.y, boat.z);
      root.setRotationFromEuler(turn);
      root.updateMatrixWorld();
      matrix.copy(root.matrixWorld);
      shared.uAboard.value.copy(matrix).invert();
      eye.set(0, 0.4, 0).applyMatrix4(matrix);
      shared.uBoat.value.set(eye.x, eye.y, eye.z, 1);
      shared.uBeam.value.set(0, -0.06, 1).transformDirection(matrix);
    },
  };
}
