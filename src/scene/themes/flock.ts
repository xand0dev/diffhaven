import {
  BufferGeometry, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3, type Camera, type Material, type PerspectiveCamera,
} from 'three';
import type { CityLayout, Rect } from '../../domain/types.ts';
import { trianglesOf } from './coarse.ts';

/**
 * Who sees what. The eye and its mirror in the water share one choice of the city, but the mirror never needs the fine shapes. The varnish
 * of the boat looks to all sides and has a choice of its own. Everything else is on layer 0 and seen by all of them.
 */
export const SEEN_BY = { eye: 1, mirror: 2, varnish: 3 } as const;

/** Side of a cell in metres. Things are chosen or left out by the cell. */
const CELL = 26;
/** Things reach over the edge of their cell. */
const OVER = 4;
/** The eye may move and turn this much before the choice is made again: the picture it is made for is wider by as much. */
const MOVED = 1.6;
const TURNED = 0.035;
/** The mirror shows a little more than the frame, see `mirror.ts`. */
const WIDER = 1.18;
/** How far the varnish shows things, and the way of the boat after which they are chosen again. */
const VARNISH = 75;
const SAILED = 9;

/** Nothing with a smaller radius is seen in the varnish of a boat, in metres. */
const SHINES = 2.6;
/** The third shape is drawn from so many times the way on up to which the first one is. */
const FARTHER = 3.4;
/** So many triangles may be drawn too finely to save a draw call. */
const LITTLE = 24000;

type Within = (x: number, y: number, z: number, size: number) => boolean;
const of = (numbers: ArrayLike<number>, i: number): number => numbers[i] ?? 0;

interface Place { readonly x: number; readonly z: number }

/** The cells of a city that are in view, nearest first. All flocks of a look share it. */
export class Sight {
  readonly cells: number;
  /** Cells in view in the order of their distance, and that distance. */
  readonly order: Uint16Array;
  readonly away: Float32Array;
  count = 0;
  /** Changes with every new choice. */
  turn = 0;
  /** The same for the varnish of the boat. */
  readonly aboard: Uint16Array;
  aboardCount = 0;
  aboardTurn = 0;
  private readonly bounds: Rect;
  private readonly top: number;
  private readonly wide: number;
  private readonly deep: number;
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly eye = new Vector3(Infinity, 0, 0);
  private readonly look = new Vector3();
  private readonly lastLook = new Vector3();
  private lens = 0;
  private readonly far: Float32Array;
  private readonly boat = { x: Infinity, z: 0 };

  /** `top` is the height of the tallest thing. */
  constructor(bounds: Rect, top: number) {
    this.bounds = bounds;
    this.top = top;
    this.wide = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / CELL));
    this.deep = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / CELL));
    this.cells = this.wide * this.deep;
    this.order = new Uint16Array(this.cells);
    this.aboard = new Uint16Array(this.cells);
    this.away = new Float32Array(this.cells);
    this.far = new Float32Array(this.cells);
  }

  cellOf({ x, z }: Place): number {
    const column = Math.min(this.wide - 1, Math.max(0, Math.floor((x - this.bounds.minX) / CELL)));
    const row = Math.min(this.deep - 1, Math.max(0, Math.floor((z - this.bounds.minZ) / CELL)));
    return row * this.wide + column;
  }

  /** Puts things in the order of their cells, which a flock needs. */
  sorted<T extends Place>(things: readonly T[]): T[] {
    return things.map((thing) => ({ thing, cell: this.cellOf(thing) })).sort((a, b) => a.cell - b.cell).map(({ thing }) => thing);
  }

  /** Chooses for an eye. Costs nothing while the eye stays about where it was. */
  see(camera: PerspectiveCamera): void {
    const { eye, look, lastLook, frustum, matrix } = this;
    camera.getWorldDirection(look);
    const at = camera.position;
    const [across = 1, , , , , up = 1] = camera.projectionMatrix.elements;
    const lens = across + up * 3;
    if (eye.distanceToSquared(at) < MOVED ** 2 && look.angleTo(lastLook) < TURNED && Math.abs(lens - this.lens) < 0.01) return;
    eye.copy(at);
    lastLook.copy(look);
    this.lens = lens;
    this.turn++;
    // A little more than the picture on every side, for the mirror and for the way until the next choice.
    matrix.copy(camera.projectionMatrix);
    const e = matrix.elements;
    for (const k of [0, 5]) e[k] = 1 / (WIDER / (e[k] ?? 1) + TURNED * 1.6);
    frustum.setFromProjectionMatrix(matrix.multiply(camera.matrixWorldInverse));
    const { planes } = frustum;
    this.count = 0;
    for (let cell = 0; cell < this.cells; cell++) {
      const minX = this.bounds.minX + (cell % this.wide) * CELL - OVER;
      const minZ = this.bounds.minZ + Math.floor(cell / this.wide) * CELL - OVER;
      const [maxX, maxZ] = [minX + CELL + 2 * OVER, minZ + CELL + 2 * OVER];
      let inside = true;
      // The last plane is the far one. Below the water stands the mirrored city.
      for (let p = 0; p < 4 && inside; p++) {
        const plane = planes[p];
        if (!plane) break;
        const { normal, constant } = plane;
        inside = normal.x * (normal.x > 0 ? maxX : minX) + normal.y * (normal.y > 0 ? this.top : -this.top) + normal.z * (normal.z > 0 ? maxZ : minZ) + constant > -MOVED;
      }
      if (!inside) continue;
      this.far[cell] = Math.hypot(Math.max(minX - at.x, 0, at.x - maxX), Math.max(at.y - this.top, 0), Math.max(minZ - at.z, 0, at.z - maxZ));
      this.order[this.count++] = cell;
    }
    this.order.subarray(0, this.count).sort((a, b) => (this.far[a] ?? 0) - (this.far[b] ?? 0));
    for (let i = 0; i < this.count; i++) this.away[i] = this.far[this.order[i] ?? 0] ?? 0;
  }

  /** Chooses for the varnish of a boat. */
  sail({ x, z }: Place): void {
    if (Math.hypot(x - this.boat.x, z - this.boat.z) < SAILED) return;
    this.boat.x = x;
    this.boat.z = z;
    this.aboardTurn++;
    this.aboardCount = 0;
    for (let cell = 0; cell < this.cells; cell++) {
      const cx = this.bounds.minX + ((cell % this.wide) + 0.5) * CELL;
      const cz = this.bounds.minZ + (Math.floor(cell / this.wide) + 0.5) * CELL;
      if (Math.hypot(cx - x, cz - z) < VARNISH + CELL * 0.7) this.aboard[this.aboardCount++] = cell;
    }
  }
}

/** Height of the tallest thing, with whatever stands on its roof. */
export const highestOf = ({ parcels }: CityLayout): number => parcels.reduce((most, { height }) => Math.max(most, height), 6) + 6;

/** Lets a camera see what was chosen for it. */
export function seesAs(camera: Camera, who: keyof typeof SEEN_BY): void {
  camera.layers.set(0);
  camera.layers.enable(SEEN_BY[who]);
}

export interface FlockInput {
  readonly fine: BufferGeometry;
  /** The same thing with fewer triangles, for the mirror and from afar. */
  readonly coarse?: BufferGeometry;
  /** A handful of triangles for copies that are a few pixels high. Only together with `coarse`. */
  readonly distant?: BufferGeometry;
  readonly material: Material;
  /** In the order of `Sight.sorted`, as everything below. */
  readonly places: readonly Place[];
  readonly matrices: Float32Array;
  /** What else a copy brings along. One that changes later has to say so with `needsUpdate`. */
  readonly own: Readonly<Record<string, InstancedBufferAttribute>>;
  /** Metres from which it can still be made out. */
  readonly reach?: number;
}

/** Copies that are drawn together. It holds some of the copies of a flock, one after the other. */
class Row {
  readonly mesh: InstancedMesh;
  readonly geometry: BufferGeometry;
  private readonly pairs: { readonly from: InstancedBufferAttribute; readonly to: InstancedBufferAttribute }[];
  private count = 0;

  constructor(shape: BufferGeometry, material: Material, matrices: InstancedBufferAttribute, own: FlockInput['own']) {
    this.geometry = sameShape(shape);
    this.mesh = new InstancedMesh(this.geometry, material, 0);
    this.mesh.frustumCulled = false;
    const copy = (from: InstancedBufferAttribute) => ({
      from, to: new InstancedBufferAttribute(new Float32Array(from.array.length), from.itemSize).setUsage(DynamicDrawUsage),
    });
    const placed = copy(matrices);
    this.mesh.instanceMatrix = placed.to;
    this.pairs = [placed];
    for (const [name, attribute] of Object.entries(own)) {
      const pair = copy(attribute);
      this.geometry.setAttribute(name, pair.to);
      this.pairs.push(pair);
    }
  }

  clear(): void {
    this.count = 0;
  }

  take(from: number, to: number): void {
    for (const pair of this.pairs) {
      const { itemSize } = pair.to;
      pair.to.array.set(pair.from.array.subarray(from * itemSize, to * itemSize), this.count * itemSize);
    }
    this.count += to - from;
  }

  show(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    for (const { to } of this.pairs) {
      to.clearUpdateRanges();
      to.addUpdateRange(0, this.count * to.itemSize);
      to.needsUpdate = true;
    }
  }

  /** The same copies in another shape. */
  alike(shape: BufferGeometry): InstancedMesh {
    const geometry = sameShape(shape);
    for (const [name, attribute] of Object.entries(this.geometry.attributes)) if (attribute instanceof InstancedBufferAttribute) geometry.setAttribute(name, attribute);
    const mesh = new InstancedMesh(geometry, this.mesh.material, 0);
    mesh.instanceMatrix = this.mesh.instanceMatrix;
    mesh.frustumCulled = false;
    return mesh;
  }
}

/** Shares the vertices, which are large, and not the copies. */
function sameShape(shape: BufferGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setIndex(shape.getIndex());
  for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
  return geometry;
}

/** Many copies of one thing. Only those in view are drawn, the near ones finely and the others coarsely. */
export class Flock {
  /** Everything to be added to the scene. */
  readonly meshes: readonly InstancedMesh[];
  readonly fine: BufferGeometry;
  readonly coarse: BufferGeometry;
  readonly matrices: InstancedBufferAttribute;
  readonly own: FlockInput['own'];
  private readonly sight: Sight;
  /** Where the copies of each cell begin; one number more than there are cells. */
  private readonly starts: Uint32Array;
  private readonly reach: number;
  private readonly near: Row;
  private readonly reflected: InstancedMesh | null;
  private readonly rest: Row | null;
  private readonly third: Row | null;
  private readonly aboard: Row;
  /** Whether it is large enough to be seen in the varnish of the boat. */
  private readonly shines: boolean;
  /** Triangles of a fine copy. */
  private readonly weight: number;
  private omitted = false;
  private last = { turn: -1, aboard: -1, key: -1, version: 0, detail: 0 };

  constructor(sight: Sight, { fine, coarse, distant, material, places, matrices, own, reach = Infinity }: FlockInput) {
    this.sight = sight;
    this.fine = fine;
    this.coarse = coarse ?? fine;
    this.own = own;
    this.reach = reach;
    this.weight = trianglesOf(fine);
    this.matrices = new InstancedBufferAttribute(matrices, 16);
    this.starts = new Uint32Array(sight.cells + 1);
    for (const place of places) this.starts[sight.cellOf(place) + 1] = of(this.starts, sight.cellOf(place) + 1) + 1;
    for (let i = 0; i < sight.cells; i++) this.starts[i + 1] = of(this.starts, i) + of(this.starts, i + 1);
    this.near = new Row(fine, material, this.matrices, own);
    this.aboard = new Row(this.coarse, material, this.matrices, own);
    this.aboard.mesh.layers.set(SEEN_BY.varnish);
    this.coarse.computeBoundingSphere();
    this.shines = (this.coarse.boundingSphere?.radius ?? 0) > SHINES;
    if (coarse) {
      this.near.mesh.layers.set(SEEN_BY.eye);
      this.reflected = this.near.alike(coarse);
      this.reflected.layers.set(SEEN_BY.mirror);
      this.rest = new Row(coarse, material, this.matrices, own);
      this.rest.mesh.layers.set(SEEN_BY.eye);
      this.rest.mesh.layers.enable(SEEN_BY.mirror);
    } else {
      // Few triangles: one shape does for both.
      this.near.mesh.layers.set(SEEN_BY.eye);
      this.near.mesh.layers.enable(SEEN_BY.mirror);
      this.reflected = this.rest = null;
    }
    this.third = coarse && distant ? new Row(distant, material, this.matrices, own) : null;
    this.third?.mesh.layers.set(SEEN_BY.eye);
    this.third?.mesh.layers.enable(SEEN_BY.mirror);
    this.meshes = [this.near.mesh, ...(this.reflected ? [this.reflected] : []), ...(this.rest ? [this.rest.mesh] : []), ...(this.third ? [this.third.mesh] : []), this.aboard.mesh];
    for (const mesh of this.meshes) mesh.visible = false;
  }

  omit(omitted: boolean): void {
    this.omitted = omitted;
    this.last = { turn: -1, aboard: -1, key: -1, version: 0, detail: 0 };
    if (omitted) for (const mesh of this.meshes) mesh.visible = false;
  }

  /** Follows the choice of the sight. Up to `detail` metres the fine shape is drawn. */
  update(detail: number): void {
    if (this.omitted) return;
    const { sight, starts, last, near, rest, third, aboard } = this;
    let version = 0;
    for (const attribute of Object.values(this.own)) version += attribute.version;
    const changed = version !== last.version;
    last.version = version;
    if (this.shines && (changed || last.aboard !== sight.aboardTurn)) {
      last.aboard = sight.aboardTurn;
      aboard.clear();
      for (let i = 0; i < sight.aboardCount; i++) {
        const cell = of(sight.aboard, i);
        if (of(starts, cell + 1) > of(starts, cell)) aboard.take(of(starts, cell), of(starts, cell + 1));
      }
      aboard.show();
    }
    if (!changed && last.turn === sight.turn && last.detail === detail) return;
    last.turn = sight.turn;
    last.detail = detail;
    // Most turns of the head change nothing for most things.
    let key = 7;
    let distant = 0;
    let split = rest !== null;
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1) {
        // A second shape is a second draw call. For a handful of copies that costs more than their triangles.
        split &&= distant * this.weight > LITTLE;
        key = key * 2 + (split ? 1 : 0);
        if (key === last.key && !changed) return;
        last.key = key;
        near.clear();
        rest?.clear();
        third?.clear();
      }
      for (let i = 0; i < sight.count; i++) {
        const away = of(sight.away, i);
        if (away > this.reach) break;
        const cell = of(sight.order, i);
        const [from, to] = [of(starts, cell), of(starts, cell + 1)];
        if (from === to) continue;
        const far = split && away > detail;
        if (far && pass === 0) distant += to - from;
        const farther = far && third !== null && away > detail * FARTHER;
        if (pass === 0) key = (Math.imul(key, 31) + cell * 3 + (farther ? 2 : far ? 1 : 0)) | 0;
        else (farther ? third : far && rest ? rest : near).take(from, to);
      }
    }
    near.show();
    rest?.show();
    third?.show();
    if (this.reflected) {
      this.reflected.count = near.mesh.count;
      this.reflected.visible = near.mesh.visible;
    }
  }

  /** The copies that stand within, or all of them, as something that throws a shadow. */
  caster(material: Material, size: number): { readonly caster: InstancedMesh[]; choose(within: Within | null): void } {
    const all = new InstancedMesh(sameShape(this.coarse), material, this.matrices.count);
    all.instanceMatrix = this.matrices;
    for (const [name, attribute] of Object.entries(this.own)) all.geometry.setAttribute(name, attribute);
    all.frustumCulled = false;
    const some = new Row(this.fine, material, this.matrices, this.own);
    const at = this.matrices.array;
    return {
      caster: [all, some.mesh],
      choose(within) {
        all.visible = within === null;
        some.mesh.visible = false;
        if (!within) return;
        some.clear();
        const count = at.length / 16;
        for (let i = 0; i < count; i++) if (within(of(at, i * 16 + 12), of(at, i * 16 + 13), of(at, i * 16 + 14), size)) some.take(i, i + 1);
        some.show();
      },
    };
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.fine.dispose();
    this.coarse.dispose();
  }
}
