import { BufferAttribute, type BufferGeometry } from 'three';

const CELL = 0.05;
const RAYS = 22;
const REACH = 1.1;

/**
 * How much of the sky each vertex sees, as the attribute `aOpen` from 0 to 1. The object is poured into a grid of small
 * cells and rays walk through it. This gives corners, footwells and the underside of a rail their depth.
 */
export function bakeShade(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return;
  const origin = box.min.clone().addScalar(-2 * CELL);
  const [nx, ny, nz] = box.max.clone().sub(origin).divideScalar(CELL).addScalar(3).floor().toArray();
  const solid = new Uint8Array(nx * ny * nz);
  const index = (x: number, y: number, z: number) => {
    const [i, j, k] = [Math.floor((x - origin.x) / CELL), Math.floor((y - origin.y) / CELL), Math.floor((z - origin.z) / CELL)];
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i;
  };

  for (let t = 0; t < position.count; t += 3) {
    const at = [0, 1, 2].map((i) => [position.getX(t + i), position.getY(t + i), position.getZ(t + i)] as const);
    const [a, b, c] = at;
    if (!a || !b || !c) continue;
    const longest = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]));
    const steps = Math.max(1, Math.ceil(longest / (CELL * 0.6)));
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const [u, v] = [i / steps, j / steps];
        const w = 1 - u - v;
        const cell = index(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v);
        if (cell >= 0) solid[cell] = 1;
      }
    }
  }

  // Directions spread evenly over a sphere; those behind the surface are turned round.
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / RAYS;
    const [r, angle] = [Math.sqrt(1 - y * y), i * 2.39996];
    return [Math.cos(angle) * r, y, Math.sin(angle) * r] as const;
  });
  const known = new Map<string, number>();
  const open = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [a, b, c] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    const key = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)},${Math.round(a * 4)},${Math.round(b * 4)},${Math.round(c * 4)}`;
    let seen = known.get(key);
    if (seen === undefined) {
      let [sum, weights] = [0, 0];
      for (const ray of rays) {
        let facing = ray[0] * a + ray[1] * b + ray[2] * c;
        const turn = facing < 0 ? -1 : 1;
        facing *= turn;
        if (facing < 0.08) continue;
        weights += facing;
        let free = 1;
        for (let far = CELL * 2.1; far < REACH; far += CELL) {
          const cell = index(x + a * CELL * 0.8 + ray[0] * turn * far, y + b * CELL * 0.8 + ray[1] * turn * far, z + c * CELL * 0.8 + ray[2] * turn * far);
          if (cell >= 0 && solid[cell]) {
            free = (far / REACH) ** 1.5 * 0.6;
            break;
          }
        }
        sum += facing * free;
      }
      seen = weights > 0 ? sum / weights : 1;
      known.set(key, seen);
    }
    open[i] = seen;
  }
  geometry.setAttribute('aOpen', new BufferAttribute(open, 1));
}
