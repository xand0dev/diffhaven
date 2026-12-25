import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { pointAlong, type Route } from '../../../layout/route.ts';
import type { ThreadState } from '../types.ts';
import type { Layer } from './layer.ts';
import { ink } from './palette.ts';
import type { SharedUniforms } from './shading.ts';

export interface Thread extends Layer {
  set(thread: Readonly<ThreadState> | null): void;
}

/** The lit line that leaves the source text, runs along the street and enters the next door. */
export function createThread(shared: SharedUniforms, pixels: { value: number }): Thread {
  const root = new Group();
  const uniforms = { ...shared, uPixels: pixels, uLit: { value: 0 }, uLength: { value: 1 } };
  const make = (width: number, minimum: number, fragment: string, additive: boolean) =>
    new ShaderMaterial({
      uniforms: { ...uniforms, uWidth: { value: width }, uMinimum: { value: minimum } },
      side: DoubleSide,
      transparent: additive,
      depthWrite: !additive,
      ...(additive ? { blending: AdditiveBlending } : {}),
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
        uniform float uPixels;
        uniform float uWidth;
        uniform float uMinimum;
        attribute vec2 aSide;
        attribute vec2 aAlong;
        varying float vAcross;
        varying float vAt;
        void main() {
          float distance = length((viewMatrix * vec4(position, 1.0)).xyz);
          // Seen from high above the line keeps a readable width.
          float width = max(uWidth, uMinimum * distance / uPixels);
          vec3 p = position + vec3(aSide.x, 0.0, aSide.y) * aAlong.y * width * 0.5;
          vAcross = aAlong.y;
          vAt = aAlong.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLit;
        uniform float uLength;
        uniform float uTime;
        varying float vAcross;
        varying float vAt;
        void main() {
          if (vAt > uLit) discard;
          float head = exp(-(uLit - vAt) * 0.11);
          ${fragment}
        }
      `,
    });
  const line = make(0.17, 2.6, `gl_FragColor = vec4(${ink('amber')} * (2.2 + head * 3.0), 1.0);`, false);
  const spill = make(3.4, 9, `float soft = pow(1.0 - abs(vAcross), 2.4) * smoothstep(0.0, 2.6, uLit - vAt); gl_FragColor = vec4(${ink('amber')} * soft * (0.09 + head * 0.2), 1.0);`, true);

  // The circle of light around the lantern.
  const circle = new PlaneGeometry(9, 9).rotateX(-Math.PI / 2);
  const glow = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `varying vec2 vAt; void main() { vAt = position.xz / 4.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vAt; void main() { float r = max(1.0 - length(vAt), 0.0); gl_FragColor = vec4(${ink('amber')} * (r * r * 0.34), 1.0); }`,
  });
  const lantern = new Mesh(circle, glow);
  lantern.renderOrder = 4;

  let geometry: BufferGeometry | null = null;
  let current: Route | null = null;
  const clear = () => {
    root.clear();
    geometry?.dispose();
    geometry = null;
    current = null;
  };
  const materials = [line, spill];

  return {
    object: root,
    set(thread) {
      if (!thread) {
        if (current) clear();
        return;
      }
      if (thread.route !== current) {
        clear();
        current = thread.route;
        geometry = ribbon(thread.route);
        root.add(lantern);
        for (const material of materials) {
          const mesh = new Mesh(geometry, material);
          mesh.frustumCulled = false;
          mesh.renderOrder = material === spill ? 4 : 1;
          root.add(mesh);
        }
      }
      pointAlong(thread.route, thread.lit, lantern.position).y += 0.2;
      lantern.visible = thread.lit < thread.route.length - 0.5;
      uniforms.uLit.value = thread.lit;
      uniforms.uLength.value = thread.route.length;
    },
    dispose() {
      clear();
      root.removeFromParent();
      for (const resource of [...materials, circle, glow]) resource.dispose();
    },
  };
}

/** A flat band along a route. `aSide` points across it, `aAlong` holds the metres from the start and the side, -1 or 1. */
export function ribbon(route: Route): BufferGeometry {
  const { points, distances } = route;
  const position = new Float32Array(points.length * 6);
  const side = new Float32Array(points.length * 4);
  const along = new Float32Array(points.length * 4);
  const index: number[] = [];
  points.forEach((point, i) => {
    const before = points[Math.max(0, i - 1)] ?? point;
    const after = points[Math.min(points.length - 1, i + 1)] ?? point;
    const length = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    const [nx, nz] = [(after.z - before.z) / length, -(after.x - before.x) / length];
    for (const [k, sign] of [[0, -1], [1, 1]] as const) {
      position.set([point.x, point.y + 0.15, point.z], (i * 2 + k) * 3);
      side.set([nx, nz], (i * 2 + k) * 2);
      along.set([distances[i] ?? 0, sign], (i * 2 + k) * 2);
    }
    if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aSide', new BufferAttribute(side, 2));
  geometry.setAttribute('aAlong', new BufferAttribute(along, 2));
  geometry.setIndex(index);
  return geometry;
}
