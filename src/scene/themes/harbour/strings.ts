import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, LineSegments, Points, ShaderMaterial } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

type Point = readonly [x: number, y: number, z: number];
export interface Span {
  readonly from: Point;
  readonly to: Point;
  readonly sag: number;
}

const BULB_EVERY = 1.35;

/** Small bulbs on a slack wire between the lamps, and loose ones that sit in the trees. They swing with the wind that moves the sea. */
export function createStrings(spans: readonly Span[], sparks: readonly Point[], seed: number, shared: SharedUniforms, pixels: { value: number }, air = AIR): Layer {
  const random = createRandom(seed ^ 0x17a9);
  const [wire, wireSway, bulbs, traits]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (const { from, to, sag } of spans) {
    const count = Math.max(4, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / BULB_EVERY));
    const at = (t: number): Point => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t];
    const phase = random() * 6.3;
    for (let i = 0; i < count; i++) {
      for (const t of [i / count, (i + 1) / count]) {
        wire.push(...at(t));
        wireSway.push(4 * t * (1 - t), phase, 0);
      }
      const t = (i + 0.5) / count;
      const [x, y, z] = at(t);
      bulbs.push(x, y - 0.09, z);
      traits.push(4 * t * (1 - t), phase, random());
    }
  }
  for (const spark of sparks) {
    bulbs.push(...spark);
    traits.push(0.3, random() * 6.3, random() * 0.4);
  }
  const geometryOf = (points: number[], extra: number[]) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    geometry.setAttribute('aSway', new BufferAttribute(new Float32Array(extra), 3));
    return geometry;
  };
  const SWAY = /* glsl */ `
    uniform float uWind;
    uniform float uTime;
    attribute vec3 aSway;
    vec3 swung() {
      float gust = sin(uTime * 1.1 + aSway.y) + 0.5 * sin(uTime * 2.3 + aSway.y * 2.0);
      return position + vec3(0.05, 0.012, 0.05) * gust * aSway.x * uWind;
    }
  `;
  const cord = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      ${SWAY}
      varying vec3 vWorld;
      void main() {
        vWorld = swung();
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${air}
      varying vec3 vWorld;
      void main() { gl_FragColor = graded(throughAir(vec3(0.012, 0.014, 0.016), vWorld)); }
    `,
  });
  const light = new ShaderMaterial({
    uniforms: { ...shared, uPixels: pixels },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      ${SWAY}
      uniform float uPixels;
      uniform float uHaze;
      varying float vStrength;
      varying float vCore;
      void main() {
        vec4 seen = viewMatrix * vec4(swung(), 1.0);
        float distance = max(-seen.z, 0.1);
        float size = 0.62 * uPixels / distance;
        // A bulb smaller than a pixel keeps its light, not its size.
        vStrength = exp(-distance * uHaze * 0.6) * min(1.0, size / 3.0) * mix(0.8, 1.15, aSway.z);
        vCore = clamp(5.0 / size, 0.13, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(size, 3.0, 90.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLamps;
      varying float vStrength;
      varying float vCore;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = smoothstep(vCore, vCore * 0.55, r) * 1.5 + pow(max(1.0 - r, 0.0), 2.5) * 0.16;
        gl_FragColor = vec4(mix(${ink('amber')}, ${ink('lamp')}, 0.45) * light * vStrength * uLamps, 1.0);
      }
    `,
  });
  const root = new Group();
  const lines = new LineSegments(geometryOf(wire, wireSway), cord);
  const points = new Points(geometryOf(bulbs, traits), light);
  lines.frustumCulled = false;
  points.frustumCulled = false;
  points.renderOrder = 3;
  root.add(lines, points);
  return {
    object: root,
    dispose() {
      root.removeFromParent();
      for (const item of [lines.geometry, points.geometry, cord, light]) item.dispose();
    },
  };
}
