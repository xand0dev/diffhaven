import { BufferAttribute, BufferGeometry, Group, Mesh, Sphere, Vector3, type Material } from 'three';

/** Pieces along the longer side of a city at most, and the least length of one in metres. */
const MOST = 3;
const LEAST = 80;

/** Cuts a large thing along a grid. The vertices are shared, so only the order in which they are drawn is new, and every piece knows its bounds. */
export function cut(whole: BufferGeometry): BufferGeometry[] {
  const [index, position] = [whole.getIndex(), whole.getAttribute('position')];
  const count = index ? index.count : position.count;
  const vertex = (i: number) => (index ? index.getX(i) : i);
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox ?? { min: new Vector3(), max: new Vector3() };
  const side = Math.max(LEAST, (Math.max(max.x - min.x, max.z - min.z) + 0.01) / MOST);
  const cells = new Map<number, number[]>();
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = [vertex(i), vertex(i + 1), vertex(i + 2)];
    const column = Math.floor(((position.getX(a) + position.getX(b) + position.getX(c)) / 3 - min.x) / side);
    const row = Math.floor(((position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3 - min.z) / side);
    const cell = cells.get(row * (MOST + 1) + column);
    if (cell) cell.push(a, b, c);
    else cells.set(row * (MOST + 1) + column, [a, b, c]);
  }
  const at = new Vector3();
  return [...cells.values()].map((corners) => {
    const piece = new BufferGeometry();
    for (const [name, attribute] of Object.entries(whole.attributes)) piece.setAttribute(name, attribute);
    piece.setIndex(new BufferAttribute(new Uint32Array(corners), 1));
    const sphere = new Sphere();
    const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
    for (const i of corners) {
      at.fromBufferAttribute(position, i);
      low.min(at);
      high.max(at);
    }
    sphere.center.addVectors(low, high).multiplyScalar(0.5);
    sphere.radius = low.distanceTo(high) / 2;
    piece.boundingSphere = sphere;
    return piece;
  });
}

/** Meshes for pieces. A camera draws only those that it can see. */
export function laidOut(pieces: readonly BufferGeometry[], material: Material): Group {
  const root = new Group();
  for (const piece of pieces) root.add(new Mesh(piece, material));
  return root;
}
