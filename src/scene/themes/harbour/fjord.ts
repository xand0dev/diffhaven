import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { CityLayout } from '../../../domain/types.ts';
import { layer, type Layer } from './layer.ts';
import { AIR, type SharedUniforms } from './shading.ts';
import { ink } from './palette.ts';

const AROUND = 420;
const UP = 16;

/** How far from the middle of a city the mountains rise out of the water, and how large they are for that. */
export function footOf(reach: number): { near: number; scale: number } {
  const near = reach * 2.8 + 330;
  return { near, scale: near / 700 };
}

/** Mountains around the bay: high behind the city, low skerries towards the open sea. Scenery that stands for no file. */
export function createFjord(layout: CityLayout, shared: SharedUniforms): Layer {
  const { bounds, seed } = layout;
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const [cx, cz] = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const { near, scale } = footOf(reach);
  const position = new Float32Array((AROUND + 1) * (UP + 1) * 3);
  const index: number[] = [];
  for (let i = 0; i <= AROUND; i++) {
    const angle = ((i % AROUND) / AROUND) * 2 * Math.PI;
    // -z is behind the city, +z is the way out.
    const behind = 0.5 - 0.5 * Math.sin(angle);
    const tall = 0.13 + 0.87 * behind ** 1.5;
    for (let j = 0; j <= UP; j++) {
      const t = j / UP;
      const far = near + t * 520 * scale;
      const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
      const ridge = ridged(x / (330 * scale), z / (330 * scale), seed % 997);
      const height = -6 + 250 * scale * tall * t ** 0.9 * (0.22 + 0.95 * ridge) + 5 * ridge;
      position.set([cx + x, height, cz + z], (i * (UP + 1) + j) * 3);
      if (i < AROUND && j < UP) {
        const a = i * (UP + 1) + j;
        index.push(a, a + 1, a + UP + 1, a + 1, a + UP + 2, a + UP + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new ShaderMaterial({
    uniforms: shared,
    side: 2,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vWorld = position;
        vNormalW = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 normal = normalize(vNormalW);
        normal *= sign(normal.y);
        float crag = noise2(vWorld.xz * 0.045) * 0.5 + noise2(vWorld.xz * 0.13 + vWorld.y * 0.05) * 0.3 + noise2(vWorld.xz * 0.4) * 0.2;
        normal = normalize(normal + vec3(crag - 0.5, 0.0, noise2(vWorld.zx * 0.09) - 0.5) * 0.9);
        float scale = ${scale.toFixed(4)};
        // Forest at the foot, bare rock, and snow where it can lie.
        float level = vWorld.y / scale + (crag - 0.5) * 60.0;
        float snow = smoothstep(62.0, 105.0, level) * smoothstep(0.42, 0.72, normal.y + (crag - 0.5) * 0.5);
        vec3 ground = mix(vec3(0.02, 0.034, 0.03), vec3(0.075, 0.08, 0.085), smoothstep(18.0, 60.0, level));
        ground = mix(ground, vec3(0.62, 0.68, 0.74), snow);
        vec3 color = ground * (domeLight(normal) * 0.9 + uLight * pow(max(dot(normal, normalize(uKey + vec3(0.0, 0.5, 0.0))), 0.0), 2.0) * 0.9);
        // Farms and roads along the shore.
        vec2 middle = vWorld.xz - vec2(${cx.toFixed(1)}, ${cz.toFixed(1)});
        vec2 grid = vec2(atan(middle.y, middle.x) * ${near.toFixed(1)}, vWorld.y * 1.6) / (7.0 * scale);
        float lamp = step(0.965, hash1(floor(grid))) * smoothstep(0.32, 0.12, length(fract(grid) - 0.5)) * smoothstep(34.0, 6.0, level) * step(1.0, vWorld.y);
        vec3 seen = mix(color, throughAir(color, vWorld), 0.86);
        gl_FragColor = graded(seen + ${ink('amber')} * lamp * 0.6 * uLamps);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}

const lattice = (x: number, z: number, seed: number): number => {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 0.37) * 43758.5453;
  return n - Math.floor(n);
};

function smooth(x: number, z: number, seed: number): number {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - ix, z - iz];
  const [u, v] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)];
  const [a, b, c, d] = [lattice(ix, iz, seed), lattice(ix + 1, iz, seed), lattice(ix, iz + 1, seed), lattice(ix + 1, iz + 1, seed)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Noise folded at its middle, so that it rises to sharp crests. */
function ridged(x: number, z: number, seed: number): number {
  let [sum, gain, scale, before] = [0, 0.55, 1, 1];
  for (let i = 0; i < 5; i++) {
    const crest = (1 - Math.abs(2 * smooth(x * scale, z * scale, seed + i * 17) - 1)) ** 1.6;
    sum += crest * gain * before;
    before = 0.35 + 0.65 * crest;
    gain *= 0.5;
    scale *= 2.07;
  }
  return Math.min(1, sum);
}
