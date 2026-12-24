import { BoxGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, ShaderMaterial, Vector4 } from 'three';
import type { Rect } from '../../../domain/types.ts';
import { pointAlong, type Route } from '../../../layout/route.ts';
import { PERSON, type PeopleBuffer } from '../../../simulation/people.ts';
import { seaShader } from '../../../simulation/sea.ts';
import type { CourseState, ThreadState } from '../types.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { ink, LIGHT, type SharedUniforms } from './light.ts';

const EMBER = /* glsl */ `
  ${LIGHT}
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vHeat;
  void main() {
    float side = 0.5 + 0.5 * max(vNormalW.y, 0.0) + 0.2 * abs(vNormalW.x);
    vec3 color = ${ink('red')} * side * vHeat;
    gl_FragColor = vec4(sunk(color, vWorld) + color * 0.15, 1.0);
  }
`;

const instanced = (box: BoxGeometry): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(box.getIndex());
  for (const name of ['position', 'normal']) geometry.setAttribute(name, box.getAttribute(name));
  geometry.instanceCount = 0;
  return geometry;
};

export interface Agents extends Layer {
  set(people: PeopleBuffer): void;
}

/** Everybody on the street is a red cube on an errand. It hops, and tips forward with every hop. */
export function createAgents(shared: SharedUniforms): Agents {
  const box = new BoxGeometry(1, 1, 1);
  const geometry = instanced(box);
  const material = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace;
      attribute vec4 aState;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vHeat;
      void main() {
        float courier = step(1.5, aState.w);
        float size = mix(0.42, 0.78, courier) * aState.z;
        // A quarter turn for each hop: the cube rolls over its edge.
        float beat = aState.x / 3.14159;
        float turn = (floor(beat) + smoothstep(0.15, 0.85, fract(beat))) * 1.5708 * step(0.02, aState.y);
        float hop = sin(fract(beat) * 3.14159) * 0.3 * aState.y;
        vec3 p = position * size;
        vec3 n = normal;
        float c = cos(turn);
        float s = sin(turn);
        p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
        n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z);
        c = cos(aPlace.w);
        s = sin(aPlace.w);
        vWorld = aPlace.xyz + vec3(c * p.x + s * p.z, p.y + size * 0.5 + hop + 0.06, -s * p.x + c * p.z);
        vNormalW = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
        vHeat = mix(1.15 + 0.5 * step(0.5, aState.w), 3.0, courier);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: EMBER,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  let source: InstancedInterleavedBuffer | null = null;
  let bound: PeopleBuffer | null = null;
  return {
    ...layer(mesh, geometry, material, box),
    set(people) {
      if (bound !== people) {
        bound = people;
        source = new InstancedInterleavedBuffer(people.data, PERSON.stride, 1);
        source.setUsage(DynamicDrawUsage);
        geometry.setAttribute('aPlace', new InterleavedBufferAttribute(source, 4, PERSON.x));
        geometry.setAttribute('aState', new InterleavedBufferAttribute(source, 4, PERSON.phase));
      }
      geometry.instanceCount = people.count;
      if (source) source.needsUpdate = true;
    },
  };
}

/** Places along a route, each with its distance from the start. */
function beads(route: Route, gap: number, aside: number, from = 0): number[] {
  const out: number[] = [];
  const at = { x: 0, y: 0, z: 0 };
  const [a, b] = [{ ...at }, { ...at }];
  for (let distance = from + gap / 2; distance < route.length; distance += gap) {
    pointAlong(route, distance, at);
    pointAlong(route, Math.max(0, distance - 0.6), a);
    pointAlong(route, Math.min(route.length, distance + 0.6), b);
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(b.z - a.z) / length, -(b.x - a.x) / length];
    for (const side of aside === 0 ? [0] : [-aside, aside]) out.push(at.x + nx * side, at.y, at.z + nz * side, distance);
  }
  return out;
}

export interface Trail extends Layer {
  setThread(thread: Readonly<ThreadState> | null): void;
  setCourse(course: Readonly<CourseState> | null): void;
  update(delta: number): void;
}

const LANE = 3.1;
const GAP = { thread: 0.62, course: 7.5 } as const;
const KINDLING = 95;

/** The chosen way as a row of red cubes: along the streets for an import, on both sides of the boat's course. */
export function createTrail(shelter: Rect, room: (x: number, z: number) => number, shared: SharedUniforms): Trail {
  const root = new Group();
  const box = new BoxGeometry(1, 1, 1);
  const make = (afloat: boolean, size: number) => {
    const uniforms = {
      ...shared, uLit: { value: 0 }, uPassed: { value: -1e3 }, uSize: { value: size },
      uShelter: { value: new Vector4(shelter.minX, shelter.minZ, shelter.maxX, shelter.maxZ) },
    };
    const material = new ShaderMaterial({
      uniforms,
      defines: afloat ? { AFLOAT: '' } : {},
      vertexShader: /* glsl */ `
        ${seaShader}
        attribute vec4 aBead;
        uniform float uTime;
        uniform float uLit;
        uniform float uPassed;
        uniform float uSize;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        varying float vHeat;
        void main() {
          float lit = smoothstep(aBead.w - 0.2, aBead.w + 0.5, uLit) * smoothstep(aBead.w + 1.5, aBead.w - 1.5, uPassed);
          float head = exp(-max(uLit - aBead.w, 0.0) * 0.12);
          vec3 at = aBead.xyz;
          #ifdef AFLOAT
            at.y = swell(at.xz, uTime, 0.0).x + 0.2 + 0.08 * sin(uTime * 2.0 + aBead.w);
          #else
            at.y += 0.16 + head * 0.22 * (0.5 + 0.5 * sin(uTime * 9.0 - aBead.w * 1.8));
          #endif
          // Seen from high above the way keeps a readable width.
          float away = length(at - cameraPosition);
          vWorld = at + position * uSize * lit * max(1.0, away * 0.011);
          vNormalW = normal;
          vHeat = 1.5 + head * 2.2;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }
      `,
      fragmentShader: EMBER,
    });
    const geometry = instanced(box);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    root.add(mesh);
    const lay = (places: number[]) => {
      geometry.deleteAttribute('aBead');
      geometry.dispose();
      geometry.setAttribute('aBead', new InstancedBufferAttribute(new Float32Array(places), 4));
      geometry.instanceCount = places.length / 4;
    };
    return { mesh, uniforms, lay };
  };
  const [thread, course] = [make(false, 0.24), make(true, 0.46)];
  let [walked, sailed]: [Route | null, Route | null] = [null, null];
  let voyage: Readonly<CourseState> | null = null;
  return {
    ...layer(root, box, thread.mesh.geometry, thread.mesh.material, course.mesh.geometry, course.mesh.material),
    setThread(next) {
      thread.mesh.visible = next !== null;
      if (!next) return;
      if (next.route !== walked) {
        walked = next.route;
        thread.lay(beads(next.route, GAP.thread, 0));
      }
      thread.uniforms.uLit.value = next.lit;
    },
    setCourse(next) {
      voyage = next;
      course.mesh.visible = next !== null;
      if (!next || next.course === sailed) return;
      sailed = next.course;
      const end = pointAlong(next.course, next.course.length, { x: 0, y: 0, z: 0 });
      const places = beads(next.course, GAP.course, LANE, 8);
      const free: number[] = [];
      for (let i = 0; i < places.length; i += 4) {
        const [x = 0, , z = 0] = places.slice(i, i + 4);
        if (room(x, z) > 0.7 && Math.hypot(x - end.x, z - end.z) > 6.5) free.push(...places.slice(i, i + 4));
      }
      course.lay(free);
      course.uniforms.uLit.value = next.progress;
    },
    update(delta) {
      if (!voyage) return;
      const { uLit, uPassed } = course.uniforms;
      uLit.value = Math.min(voyage.course.length + 20, Math.max(uLit.value, voyage.progress) + delta * KINDLING);
      uPassed.value = voyage.progress;
    },
  };
}
