import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Points,
  ShaderMaterial, Vector4, DoubleSide,
} from 'three';
import type { Rect } from '../../../domain/types.ts';
import { pointAlong, type Route } from '../../../layout/route.ts';
import { seaShader } from '../../../simulation/sea.ts';
import type { CourseState } from '../types.ts';
import type { Layer } from './layer.ts';
import { Mold } from './mold.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

export interface CourseLights extends Layer {
  set(course: Readonly<CourseState> | null): void;
  update(delta: number): void;
}

const PAIR = 15;
const HALF_LANE = 3.1;
/** Metres of the course that light up in a second. */
const KINDLING = 95;

/** What a lantern looks like in a climate: the air, the colour of its paper, given `vUp`, `vBurning` and `flame`, and of its halo, given `uLamps`. */
export interface Paper {
  readonly air: string;
  readonly paper: string;
  readonly halo: string;
}

const NIGHT: Paper = { air: AIR, paper: `${ink('amber')} * mix(3.4, 1.3, smoothstep(0.2, 0.75, vUp)) * flame * vBurning`, halo: ink('amber') };

/** `room` is the distance to the nearest wall. Paper lanterns in pairs along the chosen way. They light up from the boat towards the pier and go out behind it. */
export function createCourse(shelter: Rect, room: (x: number, z: number) => number, shared: SharedUniforms, pixels: { value: number }, { air, paper, halo: shine } = NIGHT): CourseLights {
  const root = new Group();
  const uniforms = {
    ...shared,
    uPixels: pixels,
    uShelter: { value: new Vector4(shelter.minX, shelter.minZ, shelter.maxX, shelter.maxZ) },
    uLit: { value: 0 },
    uPassed: { value: 0 },
  };
  const FLOATING = /* glsl */ `
    ${seaShader}
    uniform float uTime;
    uniform float uLit;
    uniform float uPassed;
    float burning(float at) { return smoothstep(at, at + 9.0, uLit) * smoothstep(at + 1.5, at - 1.5, uPassed); }
  `;
  const body = new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      ${FLOATING}
      attribute float aPart;
      attribute vec3 aFloat;
      varying float vPart;
      varying float vBurning;
      varying float vUp;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 sea = swell(aFloat.xy, uTime, 0.0);
        vBurning = burning(aFloat.z);
        vec3 p = position * smoothstep(0.0, 0.25, vBurning);
        p.x += p.y * -sea.y * 1.4;
        p.z += p.y * -sea.z * 1.4;
        vWorld = vec3(aFloat.x, sea.x, aFloat.y) + p;
        vPart = aPart;
        vUp = position.y;
        vNormalW = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${air}
      varying float vPart;
      varying float vBurning;
      varying float vUp;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 color = ${ink('rust')} * 0.4 * domeLight(vNormalW);
        if (vPart > 0.5) {
          float flame = 0.86 + 0.14 * noise2(vec2(uTime * 3.0, vWorld.x + vWorld.z));
          float ribs = 0.8 + 0.2 * smoothstep(0.1, 0.25, abs(fract(vUp * 9.0) - 0.5));
          color = ${paper} * ribs;
        }
        gl_FragColor = graded(throughAir(color, vWorld));
      }
    `,
  });
  const halo = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      ${FLOATING}
      uniform float uPixels;
      uniform float uHaze;
      varying float vStrength;
      void main() {
        vec3 world = vec3(position.x, swell(position.xz, uTime, 0.0).x + 0.42, position.z);
        vec4 seen = viewMatrix * vec4(world, 1.0);
        float away = max(-seen.z, 0.1);
        vStrength = burning(position.y) * smoothstep(1.5, 8.0, away) * exp(-away * uHaze * 0.4);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(5.2 * uPixels / away, 5.0, 300.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLamps;
      varying float vStrength;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float soft = pow(max(1.0 - r, 0.0), 2.6);
        gl_FragColor = vec4(${shine} * (soft * 0.34 + smoothstep(0.2, 0.0, r) * 1.4) * vStrength, 1.0);
      }
    `,
  });

  let owned: (BufferGeometry | InstancedBufferGeometry)[] = [];
  let state: Readonly<CourseState> | null = null;
  let current: Route | null = null;
  const clear = () => {
    root.clear();
    for (const geometry of owned) geometry.dispose();
    owned = [];
    current = null;
  };

  return {
    object: root,
    set(next) {
      state = next;
      if (next?.course === current) return;
      clear();
      if (!next) return;
      current = next.course;
      uniforms.uLit.value = next.progress;
      const places = lanternPlaces(next.course, room);
      const lantern = lanternShape();
      const instanced = new InstancedBufferGeometry();
      for (const name of ['position', 'normal', 'aPart']) instanced.setAttribute(name, lantern.getAttribute(name));
      instanced.setAttribute('aFloat', new InstancedBufferAttribute(new Float32Array(places.flatMap((p) => [p.x, p.z, p.at])), 3).setUsage(DynamicDrawUsage));
      instanced.instanceCount = places.length;
      const points = new BufferGeometry();
      points.setAttribute('position', new BufferAttribute(new Float32Array(places.flatMap((p) => [p.x, p.at, p.z])), 3));
      owned = [lantern, instanced, points];
      const lanterns = new Mesh(instanced, body);
      const halos = new Points(points, halo);
      halos.renderOrder = 3;
      for (const object of [lanterns, halos]) {
        object.frustumCulled = false;
        root.add(object);
      }
    },
    update(delta) {
      if (!state) return;
      uniforms.uLit.value = Math.min(state.course.length + 20, Math.max(uniforms.uLit.value, state.progress) + delta * KINDLING);
      uniforms.uPassed.value = state.progress;
    },
    dispose() {
      clear();
      root.removeFromParent();
      body.dispose();
      halo.dispose();
    },
  };
}

function lanternPlaces(course: Route, room: (x: number, z: number) => number): { x: number; z: number; at: number }[] {
  const places: { x: number; z: number; at: number }[] = [];
  const count = Math.max(1, Math.floor((course.length - 14) / PAIR));
  const end = pointAlong(course, course.length, { x: 0, y: 0, z: 0 });
  for (let i = 0; i < count; i++) {
    const at = 12 + i * PAIR;
    const [a, b] = [pointAlong(course, at - 1.5, { x: 0, y: 0, z: 0 }), pointAlong(course, at + 1.5, { x: 0, y: 0, z: 0 })];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(b.z - a.z) / length, -(b.x - a.x) / length];
    for (const side of [-1, 1]) {
      const [x, z] = [(a.x + b.x) / 2 + nx * side * HALF_LANE, (a.z + b.z) / 2 + nz * side * HALF_LANE];
      // None where the boat will lie.
      if (room(x, z) > 0.7 && Math.hypot(x - end.x, z - end.z) > 6.5) places.push({ x, z, at });
    }
  }
  return places;
}

function lanternShape(): BufferGeometry {
  const mold = new Mold().box([-0.42, 0.42], [-0.06, 0.08], [-0.42, 0.42], 0);
  const ring = (y: number, r: number): [number, number, number][] =>
    Array.from({ length: 11 }, (_, i) => [Math.cos((i / 10) * 2 * Math.PI) * r, y, Math.sin((i / 10) * 2 * Math.PI) * r]);
  return mold.skin([ring(0.08, 0.22), ring(0.22, 0.3), ring(0.5, 0.33), ring(0.78, 0.27), ring(0.86, 0.17)], 1).build();
}
