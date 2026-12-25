import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { BoatView } from '../types.ts';
import { layer, type Layer } from './layer.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const DROPS = 420;
const LIFE = 1.15;

export interface Spray extends Layer {
  update(delta: number, boat: Readonly<BoatView> | null): void;
}

/** Drops that the bow throws up. More way, more of them. */
export function createSpray(shared: SharedUniforms, pixels: { value: number }, air = AIR): Spray {
  const random = createRandom(0x59a);
  const place = new Float32Array(DROPS * 3);
  const state = new Float32Array(DROPS * 2);
  const speed = new Float32Array(DROPS * 3);
  const geometry = new BufferGeometry();
  const [placeAttribute, stateAttribute] = [new BufferAttribute(place, 3).setUsage(DynamicDrawUsage), new BufferAttribute(state, 2).setUsage(DynamicDrawUsage)];
  geometry.setAttribute('position', placeAttribute);
  geometry.setAttribute('aState', stateAttribute);
  const material = new ShaderMaterial({
    uniforms: { ...shared, uPixels: pixels },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uPixels;
      attribute vec2 aState;
      varying float vLeft;
      varying vec3 vWorld;
      void main() {
        vLeft = aState.x;
        vWorld = position;
        vec4 seen = viewMatrix * vec4(position, 1.0);
        gl_Position = aState.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * seen;
        gl_PointSize = clamp(aState.y * (1.6 - aState.x) * uPixels / max(-seen.z, 0.5), 1.0, 90.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${air}
      varying float vLeft;
      varying vec3 vWorld;
      void main() {
        float r = clamp(length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
        float soft = (1.0 - r) * (1.0 - r);
        vec3 light = (uAbove + uLight * 0.6) * 0.5 + boatLight(vWorld, vec3(0.0, 1.0, 0.0)) * 0.16 + vec3(0.02, 0.2, 0.22) * uStars * 0.5;
        gl_FragColor = vec4(light * soft * vLeft * 0.5, 1.0);
      }
    `,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  let next = 0;
  let debt = 0;

  return {
    ...layer(points, geometry, material),
    update(delta, boat) {
      for (let i = 0; i < DROPS; i++) {
        const left = state[i * 2] ?? 0;
        if (left <= 0) continue;
        state[i * 2] = left - delta / LIFE;
        speed[i * 3 + 1] = (speed[i * 3 + 1] ?? 0) - 8.2 * delta;
        for (let axis = 0; axis < 3; axis++) place[i * 3 + axis] = (place[i * 3 + axis] ?? 0) + (speed[i * 3 + axis] ?? 0) * delta;
        if ((place[i * 3 + 1] ?? 0) < -0.1) state[i * 2] = 0;
      }
      const way = boat ? Math.max(0, boat.speed - 4.5) : 0;
      debt = boat && delta > 0 ? Math.min(40, debt + way * delta * (26 + Math.max(0, -boat.pitch) * 300)) : 0;
      if (boat) {
        const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
        for (; debt >= 1; debt--) {
          const i = next++ % DROPS;
          const side = random() < 0.5 ? 1 : -1;
          const [x, z] = [side * (0.35 + random() * 0.75), 2.9 - random() * 1.9];
          place.set([boat.x + cos * x + sin * z, boat.y + 0.12, boat.z - sin * x + cos * z], i * 3);
          const out = side * (1.1 + random() * 0.24 * boat.speed);
          const along = boat.speed * (0.45 + random() * 0.35);
          speed.set([cos * out + sin * along, 0.9 + random() * 0.2 * boat.speed, -sin * out + cos * along], i * 3);
          state.set([0.7 + random() * 0.3, 0.05 + random() ** 3 * 0.42], i * 2);
        }
      }
      placeAttribute.needsUpdate = true;
      stateAttribute.needsUpdate = true;
    },
  };
}
