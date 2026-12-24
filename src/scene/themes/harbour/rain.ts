import { AdditiveBlending, BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, DoubleSide } from 'three';
import { createRandom } from '../../../domain/random.ts';
import { layer, type Layer } from './layer.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const STREAKS = 3200;
const BOX = [46, 26, 46] as const;

/** Rain in a box that travels with the eye. */
export function createRain(shared: SharedUniforms): Layer {
  const random = createRandom(0x7a1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array(Array.from({ length: STREAKS * 4 }, () => random())), 4));
  geometry.instanceCount = STREAKS;
  const material = new ShaderMaterial({
    uniforms: shared,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uRain;
      attribute vec4 aSpot;
      varying float vFade;
      varying float vAlong;
      void main() {
        const vec3 BOX = vec3(${BOX.map((side) => side.toFixed(1)).join(', ')});
        float pace = 17.0 + aSpot.w * 6.0;
        vec3 fall = vec3(1.7, -pace, 0.9);
        vec3 start = aSpot.xyz * BOX + fall * uTime;
        vec3 place = mod(start - cameraPosition, BOX) - BOX * 0.5 + cameraPosition;
        vec3 along = normalize(fall);
        vec3 toEye = place - cameraPosition;
        float away = length(toEye);
        vec3 across = normalize(cross(along, toEye));
        vec3 p = place + along * position.y * (0.42 + aSpot.w * 0.35) + across * position.x * (0.0035 + away * 0.00055);
        vFade = smoothstep(1.2, 4.0, away) * smoothstep(23.0, 12.0, away) * step(aSpot.w, uRain) * smoothstep(0.0, 0.3, place.y);
        vAlong = position.y;
        gl_Position = vFade <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying float vFade;
      varying float vAlong;
      void main() {
        gl_FragColor = vec4((uLow + uAbove) * vFade * sin(vAlong * 3.1416) * 0.3, 1.0);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.onBeforeRender = () => undefined;
  return layer(mesh, geometry, material);
}
