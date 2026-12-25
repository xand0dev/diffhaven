import { BufferAttribute, type BufferGeometry, Vector3 } from 'three';

const CELL = 0.05;
const RAYS = 22;
const REACH = 1.1;

/** Directions spread evenly over a sphere. */
const rays = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / RAYS;
  const [r, angle] = [Math.sqrt(1 - y * y), i * 2.39996];
  return [Math.cos(angle) * r, y, Math.sin(angle) * r] as const;
});

/** A box of small cells, each of them empty or solid. */
class Grid {
  private readonly solid: Uint8Array;
  private readonly ox: number;
  private readonly oy: number;
  private readonly oz: number;
  private readonly nx: number;
  private readonly ny: number;
  private readonly nz: number;

  constructor(origin: Vector3, size: Vector3) {
    [this.ox, this.oy, this.oz] = [origin.x, origin.y, origin.z];
    [this.nx, this.ny, this.nz] = [size.x, size.y, size.z];
    this.solid = new Uint8Array(size.x * size.y * size.z);
  }

  /** Number of the cell that holds a place, or -1 outside the box. */
  private at(x: number, y: number, z: number): number {
    const i = Math.floor((x - this.ox) / CELL);
    const j = Math.floor((y - this.oy) / CELL);
    const k = Math.floor((z - this.oz) / CELL);
    return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz ? -1 : (k * this.ny + j) * this.nx + i;
  }

  fill(x: number, y: number, z: number): void {
    const cell = this.at(x, y, z);
    if (cell >= 0) this.solid[cell] = 1;
  }

  /** Share of the sky over a surface at this place, with the normal (a, b, c), that nothing stands in front of. */
  open(x: number, y: number, z: number, a: number, b: number, c: number): number {
    let sum = 0;
    let weights = 0;
    for (const [rx, ry, rz] of rays) {
      // Those behind the surface are turned round.
      let facing = rx * a + ry * b + rz * c;
      const turn = facing < 0 ? -1 : 1;
      facing *= turn;
      if (facing < 0.08) continue;
      weights += facing;
      let free = 1;
      for (let far = CELL * 2.1; far < REACH; far += CELL) {
        const cell = this.at(x + a * CELL * 0.8 + rx * turn * far, y + b * CELL * 0.8 + ry * turn * far, z + c * CELL * 0.8 + rz * turn * far);
        if (cell >= 0 && this.solid[cell]) {
          free = (far / REACH) ** 1.5 * 0.6;
          break;
        }
      }
      sum += facing * free;
    }
    return weights > 0 ? sum / weights : 1;
  }
}

/** One number for a place to the centimetre and a direction to a quarter. Places lie within ten metres of the middle. */
function keyOf(x: number, y: number, z: number, a: number, b: number, c: number): number {
  const place = ((Math.round(x * 100) + 1024) * 2048 + Math.round(y * 100) + 1024) * 2048 + Math.round(z * 100) + 1024;
  return place * 729 + ((Math.round(a * 4) + 4) * 9 + Math.round(b * 4) + 4) * 9 + Math.round(c * 4) + 4;
}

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
  const grid = new Grid(origin, box.max.clone().sub(origin).divideScalar(CELL).addScalar(3).floor());

  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let t = 0; t < position.count; t += 3) {
    a.fromBufferAttribute(position, t);
    b.fromBufferAttribute(position, t + 1);
    c.fromBufferAttribute(position, t + 2);
    const steps = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / (CELL * 0.6)));
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const u = i / steps;
        const v = j / steps;
        const w = 1 - u - v;
        grid.fill(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v);
      }
    }
  }

  // Corners that triangles share are looked at once.
  const known = new Map<number, number>();
  const open = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    const key = keyOf(x, y, z, nx, ny, nz);
    let seen = known.get(key);
    if (seen === undefined) {
      seen = grid.open(x, y, z, nx, ny, nz);
      known.set(key, seen);
    }
    open[i] = seen;
  }
  geometry.setAttribute('aOpen', new BufferAttribute(open, 1));
}
