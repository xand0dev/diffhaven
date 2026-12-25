import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, ShaderMaterial } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { CityLayout } from '../../../domain/types.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { Mold } from '../harbour/mold.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { ink } from './palette.ts';

const AROUND = 560;
const OUT = 44;
/** Where the mountain stands: radians from straight behind the city, towards +x. */
const SUMMIT = 0.36;

/** Heights of the land in metres for a coast whose first beaches lie 700 m from the city. */
class Land {
  private readonly seed: number;

  constructor(seed: number) {
    this.seed = seed % 997;
  }

  /** `turn` is the angle from straight behind the city, `inland` the metres from where the first beach may be. */
  height(turn: number, inland: number, x: number, z: number): number {
    // The coast ends in a cape on either side; the open sea begins there.
    const coast = smooth(1.92, 1.2, Math.abs(turn) + 0.16 * (this.noise(turn * 3.1, 0.5) - 0.5));
    // Bays and headlands.
    const out = inland - 330 * this.noise(turn * 4.6 + 5, 2.7) ** 1.4 - 70 * this.noise(turn * 15, 6.1);
    const [hills, rough] = [this.folds(x / 640, z / 640), this.noise(x / 105, z / 105)];
    const clearing = 1 - 0.42 * Math.exp(-(((turn - SUMMIT) / 0.42) ** 2));
    const slopes = smooth(0, 80, out) * 13 + smooth(10, 760, out) * (34 + 128 * hills) * (0.5 + 0.8 * this.noise(turn * 2.4 + 7, 3.3)) * clearing;
    // Some headlands stand straight in the water.
    const bluff = smooth(0.56, 0.72, this.noise(x / 230 + 2, z / 230 + 9)) * smooth(-4, 16, out) * smooth(360, 150, out) * (12 + 30 * rough);
    const away = Math.hypot((turn - SUMMIT) * 3300, inland - 2500);
    // Etna: a wide shield, a steeper cone on it, and a small crater that is never quite cold.
    const shield = 275 * Math.exp(-((away / 1750) ** 2)) * smooth(0, 900, out);
    const cone = 372 * Math.exp(-((away / 640) ** 1.32)) - 24 * Math.exp(-((away / 62) ** 2));
    const gullies = (this.folds(x / 260, z / 260) - 0.5) * 58 * Math.exp(-((away / 1300) ** 2)) * smooth(40, 340, away);
    return coast * (slopes + bluff + shield + cone + gullies) - (1 - coast) * 26 - 16 + 16 * smooth(-60, 6, out) + 2 * smooth(0, 30, out);
  }

  private noise(x: number, z: number): number {
    const [ix, iz] = [Math.floor(x), Math.floor(z)];
    const [fx, fz] = [x - ix, z - iz];
    const [u, v] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)];
    const at = (cx: number, cz: number) => {
      const wave = Math.sin(cx * 127.1 + cz * 311.7 + this.seed * 0.37) * 43758.5453;
      return wave - Math.floor(wave);
    };
    const [a, b, c, d] = [at(ix, iz), at(ix + 1, iz), at(ix, iz + 1), at(ix + 1, iz + 1)];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  /** Noise folded at its middle: valleys are round, ridges are not. */
  private folds(x: number, z: number): number {
    let [sum, loud, scale] = [0, 0.56, 1];
    for (let i = 0; i < 5; i++) {
      sum += (1 - Math.abs(2 * this.noise(x * scale + i * 17, z * scale - i * 9) - 1)) ** 1.5 * loud;
      loud *= 0.48;
      scale *= 2.1;
    }
    return Math.min(1, sum);
  }
}

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The land around the gulf: terraces, olive groves, white villages, and the volcano with its plume. Scenery that stands for no file. */
export function createCoast(layout: CityLayout, shared: SunUniforms): Layer {
  const { bounds, seed } = layout;
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const [cx, cz] = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const near = Math.min(1100, reach * 1.7 + 330);
  const land = new Land(seed);
  /** From the beach inland. Heights grow with the distance, so that a large city has no smaller mountain. */
  const scale = 0.75 + near / 2800;
  const place = (turn: number, out: number): [number, number, number] => {
    const far = near + out * scale;
    const [x, z] = [Math.sin(turn) * far, -Math.cos(turn) * far];
    return [cx + x, land.height(turn, out, x, z) * scale, cz + z];
  };

  const position = new Float32Array((AROUND + 1) * (OUT + 1) * 3);
  const index: number[] = [];
  for (let i = 0; i <= AROUND; i++) {
    const turn = ((i / AROUND) * 2 - 1) * 2.2;
    for (let j = 0; j <= OUT; j++) {
      const share = j / OUT;
      position.set(place(turn, 3500 * share ** 1.8), (i * (OUT + 1) + j) * 3);
      if (i < AROUND && j < OUT) {
        const a = i * (OUT + 1) + j;
        index.push(a, a + OUT + 1, a + 1, a + 1, a + OUT + 1, a + OUT + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new ShaderMaterial({ uniforms: { ...shared, uScale: { value: scale } }, side: 2, vertexShader: LAND_VERTEX, fragmentShader: LAND });
  const ground = new Mesh(geometry, material);
  ground.frustumCulled = false;

  const root = new Group();
  const houses = villages(place, seed, scale, shared);
  const plume = createPlume(place(SUMMIT, 2500), scale, shared);
  root.add(ground, houses.object, plume.object);
  return { ...layer(root, geometry, material, houses, plume) };
}

/** Air for things that lie kilometres away. The haze of the city would swallow them. */
const FAR_AIR = /* glsl */ `
  vec3 throughFar(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / max(distance, 1.0);
    float amount = 1.0 - exp(-distance * (0.00021 + uMist * 0.28));
    vec3 air = mix(skyColor(vec3(dir.x, 0.06, dir.z)), uMiddle, 0.3) * vec3(0.86, 0.95, 1.04);
    return mix(color, air, amount);
  }
  /** Shadows of clouds that pass over the hills. */
  float underClouds(vec2 at) {
    return 1.0 - 0.55 * smoothstep(0.5, 0.68, noise2(at / 720.0 + uTime * 0.008) * 0.7 + noise2(at / 260.0 + uTime * 0.012) * 0.3) * smoothstep(0.0, 0.4, uClouds);
  }
`;

const LAND_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vWorld = position;
    vNormalW = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

const LAND = /* glsl */ `
  ${DAYLIGHT}
  ${FAR_AIR}
  uniform float uScale;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  float layers(vec2 p) { return noise2(p) * 0.55 + noise2(p * 2.13 + 7.3) * 0.28 + noise2(p * 4.37 - 3.1) * 0.17; }

  void main() {
    vec3 normal = normalize(vNormalW);
    normal *= sign(normal.y);
    vec2 at = vWorld.xz / uScale;
    float up = vWorld.y / uScale;
    float pixel = length(fwidth(vWorld)) * 0.5;
    float broad = layers(at / 210.0);
    float middle = layers(at / 46.0 + 3.0);
    float fine = layers(at / 11.0);
    float steep = 1.0 - normal.y;
    vec3 relief = normalize(normal + vec3(middle - 0.5, 0.0, layers(at.yx / 46.0) - 0.5) * 0.7 + vec3(fine - 0.5, 0.0, layers(at.yx / 11.0) - 0.5) * 0.45);

    // Scrub and dry grass, golden in summer, with terraces that hold olives, lemons and vines.
    vec3 scrub = mix(vec3(0.075, 0.105, 0.035), vec3(0.2, 0.2, 0.075), fine);
    vec3 straw = mix(vec3(0.42, 0.32, 0.13), vec3(0.55, 0.45, 0.22), middle);
    vec3 color = mix(scrub, straw, smoothstep(0.46, 0.62, broad) * 0.85);
    float terraced = smoothstep(0.42, 0.56, layers(at / 170.0 + 9.0)) * smoothstep(150.0, 90.0, up) * smoothstep(6.0, 14.0, up);
    float step1 = fract(up / 8.5 + middle * 0.3);
    vec3 orchard = mix(vec3(0.34, 0.29, 0.13), vec3(0.24, 0.27, 0.09), broad);
    vec2 grid = at / 9.0 + vec2(0.0, floor(up / 8.5) * 0.5);
    float crown = smoothstep(0.42, 0.3, length(fract(grid) - 0.5 + (hash1(floor(grid)) - 0.5) * 0.3)) * step(0.22, hash1(floor(grid) + 4.0));
    float seen = smoothstep(7.0, 2.0, pixel);
    orchard = mix(orchard, mix(vec3(0.06, 0.1, 0.03), vec3(0.16, 0.2, 0.1), hash1(floor(grid))), mix(0.42, crown, seen));
    orchard = mix(orchard, vec3(0.5, 0.43, 0.31), smoothstep(0.84, 0.9, step1) * 0.8 * smoothstep(9.0, 3.0, pixel));
    color = mix(color, orchard, terraced);
    // Pale rock where nothing can hold on, and a strip of beach.
    vec3 rock = mix(vec3(0.44, 0.36, 0.25), vec3(0.62, 0.54, 0.41), layers(vec2(at.x + at.y, up * 2.0) / 9.0));
    color = mix(color, rock, smoothstep(0.24, 0.42, steep + (fine - 0.5) * 0.16) * smoothstep(210.0, 130.0, up));
    color = mix(vec3(0.66, 0.56, 0.4), color, smoothstep(1.2, 4.5, up + (middle - 0.5) * 4.0));
    // The volcano: a belt of forest, black slopes, and snow that stays in the gullies until June.
    float high = up + (middle - 0.5) * 60.0 + (fine - 0.5) * 26.0;
    vec3 lava = mix(vec3(0.035, 0.034, 0.038), vec3(0.12, 0.1, 0.095), middle * 0.6 + fine * 0.4);
    color = mix(color, mix(vec3(0.035, 0.06, 0.025), vec3(0.07, 0.1, 0.035), fine), smoothstep(150.0, 215.0, high) * 0.85);
    color = mix(color, lava, smoothstep(255.0, 320.0, high));
    float gully = layers(vec2(atan(relief.x, relief.z) * 6.0, up / 60.0));
    float snow = smoothstep(405.0, 520.0, high + (gully - 0.5) * 150.0) * smoothstep(0.62, 0.42, steep + (gully - 0.5) * 0.3);
    color = mix(color, vec3(0.86, 0.9, 0.95), snow);

    vec3 light = ambient(relief) * mix(0.75, 1.0, relief.y) + uBounce * 0.25 + uLight * max(dot(relief, uKey), 0.0) * smoothstep(-0.04, 0.16, dot(normal, uKey)) * underClouds(at);
    gl_FragColor = graded(throughFar(color * light, vWorld));
  }
`;

/** Clusters of small houses on the slopes, each around a church with a dome or a tower. */
function villages(place: (turn: number, out: number) => [number, number, number], seed: number, scale: number, shared: SunUniforms): Layer {
  const random = createRandom(seed ^ 0x3a7f);
  const mold = new Mold();
  mold.box([-0.5, 0.5], [{ up: 0 }, { up: 0.78 }], [-0.5, 0.5], 0, 1);
  const [low, high] = [{ up: 0.78 }, { up: 1 }] as const;
  mold.facet([-0.56, low, 0.56], [0.56, low, 0.56], [0.2, high, 0], [-0.2, high, 0], 1).facet([0.56, low, -0.56], [-0.56, low, -0.56], [-0.2, high, 0], [0.2, high, 0], 1);
  mold.facet([0.56, low, 0.56], [0.56, low, -0.56], [0.2, high, 0], [0.2, high, 0], 1).facet([-0.56, low, -0.56], [-0.56, low, 0.56], [-0.2, high, 0], [-0.2, high, 0], 1);
  const at: [number, number, number, number, number, number, number, number][] = [];
  const towns = [-1.12, -0.86, -0.6, -0.36, -0.14, 0.08, 0.3, 0.54, 0.78, 1.02, 1.24].map((turn) => (
    { turn: turn + (random() - 0.5) * 0.12, out: 330 + random() * 330, size: 34 + Math.floor(random() * 52) }
  ));
  for (const { turn, out, size } of towns) {
    for (let i = 0; i < size; i++) {
      const [r, angle] = [Math.sqrt(random()) * (30 + size * 0.75), random() * 6.283];
      const [x, y, z] = place(turn + (Math.cos(angle) * r * 1.7) / 1000, out + Math.sin(angle) * r);
      if (y < 5 * scale) continue;
      const church = i === 0;
      const [w, h] = church ? [5, 24] : [5.5 + random() * 5.5, 5 + random() * 5];
      at.push([x, y - 3, z, w * scale, (h + 3) * scale, (church ? 5 : 5.5 + random() * 4) * scale, random() * 3, church ? 0.05 : random()]);
      if (church) at.push([x + 8 * scale, y - 3, z, 12 * scale, 13 * scale, 18 * scale, random() * 3, 0.05]);
    }
  }
  const geometry = mold.build();
  const material = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute float aPart;
      attribute float aTint;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vLocal;
      varying float vPart;
      varying float vTint;
      void main() {
        vec4 world = instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vLocal = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) * position;
        vNormalW = normalize(mat3(instanceMatrix) * normal);
        vPart = aPart;
        vTint = aTint;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      ${DAYLIGHT}
      ${FAR_AIR}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vLocal;
      varying float vPart;
      varying float vTint;
      void main() {
        vec3 normal = normalize(vNormalW);
        vec3 wall = vTint < 0.3 ? ${ink('limewash')} : vTint < 0.48 ? ${ink('cream')} : vTint < 0.64 ? ${ink('honey')} : vTint < 0.76 ? ${ink('rose')} : vTint < 0.88 ? ${ink('apricot')} : ${ink('ochre')};
        vec2 pane = vec2(vLocal.x * step(0.5, abs(normal.z)) + vLocal.z * step(abs(normal.z), 0.5), vLocal.y);
        vec2 cell = abs(fract(pane / vec2(3.1, 3.3)) - 0.5);
        float hole = step(cell.x, 0.16) * step(cell.y, 0.24) * smoothstep(3.0, 1.0, length(fwidth(vWorld)));
        vec3 color = vPart > 0.5 ? mix(${ink('tile')}, ${ink('tilePale')}, fract(vTint * 7.0)) : mix(wall * 0.94, wall * 0.25, hole);
        vec3 light = ambient(normal) + uBounce * 0.3 + uLight * max(dot(normal, uKey), 0.0) * underClouds(vWorld.xz);
        vec3 lit = vec3(1.0, 0.6, 0.27) * hole * step(0.4, fract(vTint * 31.0 + floor(pane.y / 3.3) * 0.37)) * uLamps * (1.0 - step(0.5, vPart));
        gl_FragColor = graded(throughFar(color * light, vWorld) + lit * 0.7);
      }
    `,
  });
  const mesh = new InstancedMesh(geometry, material, Math.max(1, at.length));
  const matrix = new Matrix4();
  const sizing = new Matrix4();
  at.forEach(([x, y, z, w, h, d, turn], i) => mesh.setMatrixAt(i, matrix.makeRotationY(turn).multiply(sizing.makeScale(w, h, d)).setPosition(x, y, z)));
  geometry.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(at.map((house) => house[7])), 1));
  mesh.count = at.length;
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}

/** What the volcano breathes out: a cloud that leans with the wind and thins away. */
function createPlume([x, y, z]: readonly [number, number, number], scale: number, shared: SunUniforms): Layer {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
  const material = new ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: 2,
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        vAt = position.xy;
        vec3 foot = vec3(${x.toFixed(1)}, ${(y - 14 * scale).toFixed(1)}, ${z.toFixed(1)});
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - foot));
        vWorld = foot + right * (position.x * 1.25 - 0.12) * ${(1500 * scale).toFixed(1)} + vec3(0.0, position.y * ${(560 * scale).toFixed(1)}, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${DAYLIGHT}
      ${FAR_AIR}
      varying vec2 vAt;
      varying vec3 vWorld;
      float layers(vec2 p) { return noise2(p) * 0.5 + noise2(p * 2.1 + 7.3) * 0.28 + noise2(p * 4.3 - 3.1) * 0.22; }
      void main() {
        float along = vAt.x * 1.25 - 0.12;
        float lean = max(along, 0.0);
        // The axis rises steeply, then the wind takes it.
        float axis = 0.1 + 0.62 * (1.0 - exp(-lean * 4.2));
        float wide = 0.035 + 0.3 * pow(lean, 0.8);
        vec2 p = vec2(lean * 3.2 - uTime * 0.012, vAt.y * 2.6 - lean * 1.4);
        float puff = layers(p * 2.2 + layers(p * 1.3) * 1.2);
        float off = (vAt.y - axis) / wide;
        float dense = smoothstep(0.32, 0.78, puff + 0.42 * (1.0 - off * off) - 0.34 - lean * 0.12) * smoothstep(1.25, 0.6, abs(off)) * smoothstep(-0.06, 0.02, along);
        dense *= smoothstep(1.12, 0.35, along) * 0.86;
        if (dense < 0.004) discard;
        float bright = clamp(0.55 + off * 0.32 + (puff - 0.5) * 0.7, 0.2, 1.1);
        vec3 color = vec3(0.9, 0.88, 0.87) * (uLight * bright * 0.42 + uAbove * 0.7);
        gl_FragColor = vec4(throughFar(color, vWorld), dense);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return layer(mesh, geometry, material);
}
