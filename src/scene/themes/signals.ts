import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, ShaderMaterial, type IUniform,
} from 'three';
import type { CityLayout, Parcel } from '../../domain/types.ts';
import { QUAY_Y } from '../../layout/metrics.ts';
import type { Emphasis, Signal } from '../port.ts';
import type { Layer } from './harbour/layer.ts';

/** The air of the look: both looks have the same names for time and haze. */
interface Air {
  readonly uTime: IUniform<number>;
  readonly uHaze: IUniform<number>;
}

export interface Signals extends Layer {
  set(emphasis: Emphasis | null): void;
  update(delta: number, pixelsPerRadian: number): void;
}

const KIND: Readonly<Record<Signal, number>> = { steady: 0, added: 1, alarm: 2 };
const SEGMENTS = 36;

/** A strip from 0 to 1 along y, with a side of -1 or 1 along x. */
function strip(segments: number): BufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    at.push(-1, i / segments, 0, 1, i / segments, 0);
    if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  return geometry;
}

const COMMON = /* glsl */ `
  uniform float uPixels;
  uniform float uShow;
  uniform float uHaze;
  uniform float uTime;
`;

/** A column of light over a roof. From far away it keeps a readable size. */
const BEAM_VERTEX = /* glsl */ `
  ${COMMON}
  attribute vec3 aRoof;
  attribute float aKind;
  attribute float aSeed;
  varying vec2 vAt;
  varying float vKind;
  varying float vTall;
  varying float vSeed;
  varying float vFade;
  void main() {
    float distance = length(cameraPosition - aRoof);
    float metre = distance / uPixels;
    float tall = max(20.0, 74.0 * metre) * (aKind > 1.5 ? 1.25 : 1.0) * uShow;
    float half1 = max(1.5, 7.0 * metre);
    vec2 aside = normalize(vec2(cameraPosition.z - aRoof.z, aRoof.x - cameraPosition.x) + 1e-5);
    vec3 p = aRoof + vec3(aside.x * position.x * half1, position.y * tall, aside.y * position.x * half1);
    vAt = position.xy;
    vKind = aKind;
    vTall = tall;
    vSeed = aSeed;
    // Standing at the foot of a column nobody needs to be shown where it is.
    vFade = exp(-distance * uHaze * 0.35) * smoothstep(14.0, 50.0, distance);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

/** At night light is added to what lies behind it. By day it could only make a bright wall paler, so there it covers. */
const SHOWN = /* glsl */ `
  uniform vec3 uAccent;
  vec4 shown(float light) {
    #ifdef COVERS
      return vec4(uAccent * (0.85 + 0.3 * min(light, 2.0)), min(light, 0.96));
    #else
      return vec4(uAccent * light, 1.0);
    #endif
  }
`;

const BEAM_FRAGMENT = /* glsl */ `
  ${SHOWN}
  uniform float uTime;
  uniform float uShow;
  varying vec2 vAt;
  varying float vKind;
  varying float vTall;
  varying float vSeed;
  varying float vFade;
  void main() {
    // The edge of a triangle may lie a little outside of it.
    float x = min(abs(vAt.x), 1.0);
    float up = clamp(vAt.y, 0.0, 1.0);
    float fall = pow(1.0 - up, 1.5);
    float core = smoothstep(0.16, 0.06, x);
    float soft = pow(1.0 - x, 3.0);
    float light = core * 2.4 + soft * 0.5;
    // What is new is still being built: separate pieces that climb.
    if (vKind > 0.5 && vKind < 1.5) {
      float piece = abs(fract(up * 7.0 - uTime * 0.35 + vSeed) - 0.5);
      light *= smoothstep(0.34, 0.26, piece) * 1.25;
    }
    // What should be looked at beats.
    if (vKind > 1.5) light *= 0.55 + 1.35 * pow(0.5 + 0.5 * sin(uTime * 4.2), 3.0);
    gl_FragColor = shown(light * fall * vFade * uShow);
  }
`;

/** From a changed file to a file that imports it, over the roofs. */
const LINK_VERTEX = /* glsl */ `
  ${COMMON}
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec2 aLink;
  varying vec2 vAt;
  varying float vAlarm;
  varying float vSeed;
  varying float vLong;
  varying float vFade;
  vec3 at(float t) {
    vec3 way = aTo - aFrom;
    float long1 = length(way.xz);
    return aFrom + way * t + vec3(0.0, 4.0 * t * (1.0 - t) * (5.0 + long1 * 0.2), 0.0);
  }
  void main() {
    float t = position.y;
    vec3 p = at(t);
    vec3 along = at(min(t + 0.02, 1.0)) - at(max(t - 0.02, 0.0));
    vec3 eye = p - cameraPosition;
    float distance = length(eye);
    vec3 aside = normalize(cross(along, eye) + 1e-5);
    float wide = max(0.16, (aLink.x > 0.5 ? 2.6 : 1.5) * distance / uPixels);
    #ifdef COVERS
      wide *= 1.35;
    #endif
    p += aside * position.x * wide;
    vAt = vec2(position.x, t);
    vAlarm = aLink.x;
    vSeed = aLink.y;
    vLong = length(aTo - aFrom);
    vFade = exp(-distance * uHaze * 0.35) * smoothstep(6.0, 26.0, distance);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const LINK_FRAGMENT = /* glsl */ `
  ${SHOWN}
  uniform float uTime;
  uniform float uShow;
  uniform float uCrowd;
  varying vec2 vAt;
  varying float vAlarm;
  varying float vSeed;
  varying float vLong;
  varying float vFade;
  void main() {
    if (vAt.y > uShow * 1.05) discard;
    float across = pow(max(1.0 - abs(vAt.x), 0.0), 1.3);
    float calm = 0.42;
    #ifdef COVERS
      // Paint has no glow, so the line itself has to be there.
      across = smoothstep(0.0, 0.55, 1.0 - abs(vAt.x));
      calm = 0.74;
    #endif
    // A spark runs the way the change does: from what was edited to what uses it.
    float spark = fract(vAt.y - uTime * 14.0 / max(vLong, 30.0) - vSeed);
    float light = mix(calm * uCrowd, 1.5, vAlarm) + pow(spark, 14.0) * mix(1.7 * max(uCrowd, 0.4), 3.0, vAlarm);
    light *= smoothstep(0.0, 0.04, vAt.y) * smoothstep(1.0, 0.97, vAt.y);
    gl_FragColor = shown(across * light * vFade);
  }
`;

/** The answer to a question, drawn in the air above any city. Everything here is light, so no look has to bring its own. */
export function createSignals(layout: CityLayout, accent: string, air: Air, byDay = false): Signals {
  const root = new Group();
  const uniforms = { uTime: air.uTime, uHaze: air.uHaze, uPixels: { value: 900 }, uShow: { value: 0 }, uAccent: { value: new Color(accent) }, uCrowd: { value: 1 } };
  const make = (vertexShader: string, fragmentShader: string) =>
    new ShaderMaterial({
      uniforms, vertexShader, fragmentShader, side: DoubleSide, transparent: true, depthWrite: false,
      ...(byDay ? { defines: { COVERS: '' }, blending: NormalBlending } : { blending: AdditiveBlending }),
    });
  const beam = make(BEAM_VERTEX, BEAM_FRAGMENT);
  const link = make(LINK_VERTEX, LINK_FRAGMENT);
  let meshes: Mesh<InstancedBufferGeometry, ShaderMaterial>[] = [];

  const clear = () => {
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    meshes = [];
  };
  const add = (material: ShaderMaterial, segments: number, count: number, fields: Readonly<Record<string, readonly [size: number, values: readonly number[]]>>) => {
    if (count === 0) return;
    const shape = strip(segments);
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', shape.getAttribute('position'));
    geometry.setIndex(shape.getIndex());
    for (const [name, [size, values]] of Object.entries(fields)) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size));
    geometry.instanceCount = count;
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    root.add(mesh);
    meshes.push(mesh);
  };
  const roof = ({ x, z, height }: Parcel) => [x, QUAY_Y + height, z];

  return {
    object: root,
    set(emphasis) {
      clear();
      uniforms.uShow.value = 0;
      if (!emphasis) return;
      const beams = [...emphasis.focus].flatMap(([index, signal]) => {
        const parcel = layout.parcels[index];
        return parcel ? [{ parcel, signal }] : [];
      });
      add(beam, 1, beams.length, {
        aRoof: [3, beams.flatMap(({ parcel }) => roof(parcel))],
        aKind: [1, beams.map(({ signal }) => KIND[signal])],
        aSeed: [1, beams.map(({ parcel }) => parcel.seed)],
      });
      const links = emphasis.links.flatMap(({ from, to, alarm }) => {
        const [a, b] = [layout.parcels[from], layout.parcels[to]];
        return a && b ? [{ a, b, alarm }] : [];
      });
      // Many lines together are as bright as a few.
      uniforms.uCrowd.value = Math.min(1, 24 / Math.max(1, links.length)) ** 0.6;
      add(link, SEGMENTS, links.length, {
        aFrom: [3, links.flatMap(({ a }) => roof(a))],
        aTo: [3, links.flatMap(({ b }) => roof(b))],
        aLink: [2, links.flatMap(({ b, alarm }) => [alarm ? 1 : 0, b.seed])],
      });
    },
    update(delta, pixelsPerRadian) {
      uniforms.uPixels.value = pixelsPerRadian;
      if (meshes.length > 0) uniforms.uShow.value += (1 - uniforms.uShow.value) * (1 - Math.exp(-delta * 2.6));
    },
    dispose() {
      clear();
      root.removeFromParent();
      beam.dispose();
      link.dispose();
    },
  };
}
