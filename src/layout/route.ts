import type { CityLayout, StreetGraph, Vec3 } from '../domain/types.ts';
import type { Clearance } from './clearance.ts';

/** A walkable line, sampled finely enough to be followed directly. */
export interface Route {
  readonly points: readonly Vec3[];
  /** Distance from the start to each point. */
  readonly distances: readonly number[];
  readonly length: number;
}

const CORNER_RADIUS = 3.2;
const STEP = 0.8;

/** Shortest walk between two buildings, door to door. `null` only when one of them does not exist. */
export function routeBetween(layout: CityLayout, clearance: Clearance, from: number, to: number): Route | null {
  const start = layout.parcels[from];
  const end = layout.parcels[to];
  if (!start || !end) return null;
  const nodes = shortestPath(layout.graph, start.doorNode, end.doorNode);
  return nodes && routeThrough(layout.graph, clearance, nodes);
}

/** `tail` continues past the last node, for example onto a pier. */
export function routeThrough(
  graph: StreetGraph,
  clearance: Clearance,
  nodes: readonly number[],
  tail: readonly Vec3[] = [],
): Route {
  const corners = [...nodes.map((node) => graph.nodes[node]).filter((point) => point !== undefined), ...tail];
  return toRoute(roundCorners(corners), clearance);
}

/** A* with a binary heap. Ties are broken by node index to stay deterministic. */
export function shortestPath(graph: StreetGraph, from: number, to: number): number[] | null {
  const goal = graph.nodes[to];
  if (!goal || !graph.nodes[from]) return null;
  const cost = new Map<number, number>([[from, 0]]);
  const previous = new Map<number, number>();
  const closed = new Set<number>();
  const heap: [priority: number, node: number][] = [[0, from]];
  const less = (a: number, b: number) => {
    const [pa, na] = heap[a] ?? [Infinity, 0];
    const [pb, nb] = heap[b] ?? [Infinity, 0];
    return pa < pb || (pa === pb && na < nb);
  };
  const swap = (a: number, b: number) => {
    const x = heap[a];
    const y = heap[b];
    if (x && y) [heap[a], heap[b]] = [y, x];
  };
  const push = (entry: [number, number]) => {
    let i = heap.push(entry) - 1;
    while (i > 0 && less(i, (i - 1) >> 1)) {
      swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  };
  const pop = (): number | undefined => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const left = 2 * i + 1;
        const child = left + 1 < heap.length && less(left + 1, left) ? left + 1 : left;
        if (child >= heap.length || !less(child, i)) break;
        swap(i, child);
        i = child;
      }
    }
    return top?.[1];
  };

  for (let node = pop(); node !== undefined; node = pop()) {
    if (node === to) {
      const path = [to];
      for (let at = previous.get(to); at !== undefined; at = previous.get(at)) path.push(at);
      return path.reverse();
    }
    if (closed.has(node)) continue;
    closed.add(node);
    const base = cost.get(node) ?? 0;
    for (const edge of graph.edges[node] ?? []) {
      const next = base + edge.length;
      if (next >= (cost.get(edge.to) ?? Infinity) - 1e-9) continue;
      const point = graph.nodes[edge.to];
      if (!point) continue;
      cost.set(edge.to, next);
      previous.set(edge.to, node);
      push([next + Math.hypot(point.x - goal.x, point.z - goal.z), edge.to]);
    }
  }
  return null;
}

function roundCorners(points: readonly Vec3[]): Vec3[] {
  const corners = points.filter((point, i) => {
    const a = points[i - 1];
    const b = points[i + 1];
    // Drop nodes in the middle of a straight street.
    return !a || !b || Math.abs((point.x - a.x) * (b.z - point.z) - (point.z - a.z) * (b.x - point.x)) > 1e-6;
  });
  const result: Vec3[] = [];
  corners.forEach((corner, i) => {
    const before = corners[i - 1];
    const after = corners[i + 1];
    if (!before || !after) {
      result.push(corner);
      return;
    }
    const lengthIn = Math.hypot(corner.x - before.x, corner.z - before.z);
    const lengthOut = Math.hypot(after.x - corner.x, after.z - corner.z);
    const radius = Math.min(CORNER_RADIUS, lengthIn / 2, lengthOut / 2);
    const enter = towards(corner, before, radius / lengthIn);
    const leave = towards(corner, after, radius / lengthOut);
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      result.push(towards(towards(enter, corner, t), towards(corner, leave, t), t));
    }
  });
  return result;
}

const towards = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

function toRoute(line: readonly Vec3[], clearance: Clearance): Route {
  const points: Vec3[] = [];
  const distances: number[] = [];
  let length = 0;
  const add = (x: number, z: number) => {
    const last = points.at(-1);
    if (last) {
      const step = Math.hypot(x - last.x, z - last.z);
      if (step < 1e-6) return;
      length += step;
    }
    points.push({ x, y: clearance.groundAt(x, z), z });
    distances.push(length);
  };
  line.forEach((point, i) => {
    const next = line[i + 1];
    if (!next) {
      add(point.x, point.z);
      return;
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(next.x - point.x, next.z - point.z) / STEP));
    for (let k = 0; k < steps; k++) {
      add(point.x + ((next.x - point.x) * k) / steps, point.z + ((next.z - point.z) * k) / steps);
    }
  });
  return { points, distances, length };
}

export interface MutablePoint {
  x: number;
  y: number;
  z: number;
}

/** Writes the place `distance` metres along the route into `out`. Allocation-free for use inside a frame. */
export function pointAlong(route: Route, distance: number, out: MutablePoint): MutablePoint {
  const { points, distances, length } = route;
  const at = Math.min(length, Math.max(0, distance));
  let low = 0;
  let high = distances.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((distances[middle] ?? 0) <= at) low = middle;
    else high = middle - 1;
  }
  const a = points[low];
  const b = points[Math.min(low + 1, points.length - 1)];
  if (!a || !b) return out;
  const span = (distances[Math.min(low + 1, distances.length - 1)] ?? 0) - (distances[low] ?? 0);
  const t = span > 0 ? (at - (distances[low] ?? 0)) / span : 0;
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  return out;
}

export function reverseRoute(route: Route): Route {
  return {
    points: [...route.points].reverse(),
    distances: route.distances.map((distance) => route.length - distance).reverse(),
    length: route.length,
  };
}

/** Direction of travel in radians: 0 looks along +z, a quarter turn along +x. */
export function headingAlong(route: Route, distance: number): number {
  const a = pointAlong(route, distance - 0.6, { x: 0, y: 0, z: 0 });
  const b = pointAlong(route, distance + 0.6, { x: 0, y: 0, z: 0 });
  return Math.atan2(b.x - a.x, b.z - a.z);
}
