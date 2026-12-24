import type { EdgeKind, StreetEdge, StreetGraph, Vec3 } from '../domain/types.ts';
import { QUAY_Y } from './metrics.ts';

/** A straight street that collects the places where something joins it. */
export class StreetLine {
  readonly axis: 'x' | 'z';
  readonly fixed: number;
  readonly kind: EdgeKind;
  private readonly stops = new Set<number>();

  constructor(axis: 'x' | 'z', fixed: number, from: number, to: number, kind: EdgeKind) {
    this.axis = axis;
    this.fixed = fixed;
    this.kind = kind;
    this.stops.add(round(from)).add(round(to));
  }

  stop(at: number): Vec3 {
    this.stops.add(round(at));
    return this.point(at);
  }

  point(at: number): Vec3 {
    return this.axis === 'x' ? { x: at, y: QUAY_Y, z: this.fixed } : { x: this.fixed, y: QUAY_Y, z: at };
  }

  ordered(): number[] {
    return [...this.stops].sort((a, b) => a - b);
  }
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Collects nodes and edges. Points closer than a millimetre are one node. */
export class GraphBuilder {
  private readonly nodes: Vec3[] = [];
  private readonly edges: StreetEdge[][] = [];
  private readonly byPlace = new Map<string, number>();

  node(point: Vec3): number {
    const key = `${round(point.x)}:${round(point.z)}`;
    const known = this.byPlace.get(key);
    if (known !== undefined) return known;
    const index = this.nodes.length;
    this.nodes.push({ x: round(point.x), y: point.y, z: round(point.z) });
    this.edges.push([]);
    this.byPlace.set(key, index);
    return index;
  }

  connect(a: number, b: number, kind: EdgeKind): void {
    const from = this.nodes[a];
    const to = this.nodes[b];
    if (!from || !to || a === b) return;
    const length = Math.hypot(from.x - to.x, from.z - to.z);
    if (!this.edges[a]?.some((edge) => edge.to === b)) this.edges[a]?.push({ to: b, length, kind });
    if (!this.edges[b]?.some((edge) => edge.to === a)) this.edges[b]?.push({ to: a, length, kind });
  }

  addLine(line: StreetLine): void {
    let previous: number | null = null;
    for (const at of line.ordered()) {
      const node = this.node(line.point(at));
      if (previous !== null) this.connect(previous, node, line.kind);
      previous = node;
    }
  }

  build(): StreetGraph {
    return { nodes: this.nodes, edges: this.edges };
  }
}
