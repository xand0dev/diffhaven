import { InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { CityLayout } from '../../../domain/types.ts';
import { footOf } from './fjord.ts';
import { layer, type Layer } from './layer.ts';
import { Mold, PART } from './mold.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const COUNT = 330;

/** The opposite bank, half lost in haze. Scenery only: it stands for no file. */
export function createFarShore(layout: CityLayout, shared: SharedUniforms): Layer {
  const random = createRandom(layout.seed ^ 0x0ff5);
  const { bounds } = layout;
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const centre = { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
  const { near, scale } = footOf(reach);
  const geometry = new Mold().box([-0.5, 0.5], [0, 1], [-0.5, 0.5], PART.wall).build();
  const material = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vSeed;
      void main() {
        vWorld = (instanceMatrix * vec4(position, 1.0)).xyz;
        vNormalW = normalize(mat3(instanceMatrix) * normal);
        vSeed = aSeed;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vSeed;
      void main() {
        vec3 color = ${ink('concreteDark')} * 0.32 * mix(0.6, 1.2, vSeed) * domeLight(vNormalW);
        vec2 grid = vec2((vWorld.x + vWorld.z) / 2.6, vWorld.y / 3.4);
        vec2 cell = floor(grid);
        vec2 pane = abs(fract(grid) - 0.5);
        float lit = step(0.93, hash1(cell + vSeed * 77.0)) * step(4.0, vWorld.y) * step(pane.x, 0.24) * step(pane.y, 0.27);
        // Dark against the mountains behind, so that the lights belong to houses.
        vec3 seen = mix(color, throughAir(color, vWorld), 0.82);
        float near = exp(-length(vWorld - cameraPosition) * 0.0022);
        gl_FragColor = graded(seen + ${ink('amber')} * lit * 0.8 * uLamps * near);
      }
    `,
  });
  const mesh = new InstancedMesh(geometry, material, COUNT);
  const seeds = new Float32Array(COUNT);
  const matrix = new Matrix4();
  const scaling = new Matrix4();
  for (let i = 0; i < COUNT; i++) {
    // Three headlands with gaps of open horizon between them.
    const bank = [-0.62, -0.1, 0.52][i % 3] ?? 0;
    const spread = (random() + random() + random()) / 3 - 0.5;
    const angle = -Math.PI / 2 + (bank + spread * 0.62) * 1.9;
    // On the first slope of the mountains: seen from above, no house may stand in the sea.
    const distance = near + (4 + random() * 44) * scale;
    const peak = Math.exp(-((spread * 5) ** 2));
    const height = (12 + random() * 12 + peak * random() ** 2.4 * 74) * scale;
    const width = (7 + random() * 14) * scale;
    seeds[i] = random();
    matrix
      .makeRotationY(-angle + random() * 0.5)
      .multiply(scaling.makeScale(width, height, width))
      .setPosition(centre.x + Math.cos(angle) * distance, -0.5, centre.z + Math.sin(angle) * distance);
    mesh.setMatrixAt(i, matrix);
  }
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}
