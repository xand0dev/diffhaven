import type { InstancedBufferAttribute } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { BoatView } from '../types.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { pile, steelMaterial, type Cube } from './cubes.ts';
import type { SharedUniforms } from './light.ts';

const PIECES = 190;

export interface Splash extends Layer {
  update(delta: number, boat: Readonly<BoatView> | null): void;
}

/** What the bow and the screw throw up: small cubes, some of them glowing. */
export function createSplash(shared: SharedUniforms): Splash {
  const random = createRandom(0xb10c);
  const cubes: Cube[] = Array.from({ length: PIECES }, () => ({
    x: 0, y: -50, z: 0, width: 0, height: 0, depth: 0, tone: 0.45 + random() * 0.55, red: random() < 0.22 ? 1.2 : 0,
  }));
  const material = steelMaterial(shared);
  const mesh = pile(cubes, material);
  const [places, sizes] = ['aAt', 'aSize'].map((name) => mesh.geometry.getAttribute(name) as InstancedBufferAttribute);
  const speed = new Float32Array(PIECES * 3);
  const state = Array.from({ length: PIECES }, () => ({ left: 0, size: 0 }));
  let [next, debt] = [0, 0];
  return {
    ...layer(mesh, mesh.geometry, material),
    update(delta, boat) {
      if (!places || !sizes) return;
      state.forEach((piece, i) => {
        if (piece.left <= 0) return;
        piece.left -= delta;
        speed[i * 3 + 1] = (speed[i * 3 + 1] ?? 0) - 9 * delta;
        places.setXYZ(i, places.getX(i) + (speed[i * 3] ?? 0) * delta, places.getY(i) + (speed[i * 3 + 1] ?? 0) * delta, places.getZ(i) + (speed[i * 3 + 2] ?? 0) * delta);
        const size = places.getY(i) < -0.4 ? 0 : piece.size * Math.min(1, Math.max(0, piece.left) * 3);
        if (size === 0) piece.left = 0;
        sizes.setXYZ(i, size, size, size);
      });
      const way = boat ? Math.max(0, Math.abs(boat.speed) - 3) : 0;
      debt = boat && delta > 0 ? Math.min(12, debt + way * delta * 13) : 0;
      if (boat) {
        const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
        for (; debt >= 1; debt--) {
          const i = next++ % PIECES;
          const bow = random() < 0.55;
          const side = random() < 0.5 ? 1 : -1;
          const [x, z] = bow ? [side * (0.5 + random() * 0.6), 2.8 - random() * 1.8] : [side * random() * 0.8, -4.1];
          places.setXYZ(i, boat.x + cos * x + sin * z, boat.y + 0.1, boat.z - sin * x + cos * z);
          const out = side * (bow ? 1 + random() * 0.2 * boat.speed : random() * 1.4);
          const along = boat.speed * (bow ? 0.45 + random() * 0.3 : 0.1 + random() * 0.25);
          speed.set([cos * out + sin * along, 1.2 + random() * 0.26 * boat.speed, -sin * out + cos * along], i * 3);
          state[i] = { left: 0.7 + random() * 0.7, size: 0.05 + random() ** 2 * 0.17 };
        }
      }
      places.needsUpdate = true;
      sizes.needsUpdate = true;
    },
  };
}
