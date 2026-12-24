import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, PlaneGeometry, Points, ShaderMaterial } from 'three';
import { QUAY_Y } from '../../../layout/metrics.ts';
import type { Spot } from './lamps.ts';
import { layer, type Layer } from './layer.ts';
import { BEAM_PACE } from './beam.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

/** Light that a lamp leaves on wet ground. */
export function createPools(lamps: readonly Spot[], shared: SharedUniforms): Layer {
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        vAt = position.xz * 2.0;
        vWorld = (instanceMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        float r = length(vAt);
        float pool = pow(max(1.0 - r, 0.0), 2.2) * 0.3;
        float haze = exp(-pow(length(vWorld - cameraPosition) * uHaze, 1.3));
        gl_FragColor = vec4(${ink('lamp')} * pool * haze * uLamps * 0.42, 1.0);
      }
    `,
  });
  const mesh = new InstancedMesh(geometry, material, lamps.length);
  const matrix = new Matrix4();
  lamps.forEach((lamp, i) => mesh.setMatrixAt(i, matrix.makeScale(11, 1, 11).setPosition(lamp.x, QUAY_Y + 0.16, lamp.z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return layer(mesh, geometry, material);
}

export interface Halo {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Diameter in metres. */
  readonly size: number;
  readonly strength: number;
  /** 1 for the harbour light, which flares when its beam passes the eye. */
  readonly beacon?: number;
}

/** Air glowing around lamps. The glow of the picture adds to them; these carry through the haze. */
export function createHalos(halos: readonly Halo[], shared: SharedUniforms, pixels: { value: number }): Layer {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(halos.flatMap((h) => [h.x, h.y, h.z])), 3));
  geometry.setAttribute('aGlow', new BufferAttribute(new Float32Array(halos.flatMap((h) => [h.size, h.strength, h.beacon ?? 0])), 3));
  const material = new ShaderMaterial({
    defines: { BEAM_PACE: BEAM_PACE.toFixed(4) },
    uniforms: { ...shared, uPixels: pixels },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uPixels;
      uniform float uHaze;
      uniform float uTime;
      attribute vec3 aGlow;
      varying float vStrength;
      void main() {
        vec4 seen = viewMatrix * vec4(position, 1.0);
        float distance = max(-seen.z, 0.1);
        vec2 beam = vec2(cos(uTime * BEAM_PACE), sin(uTime * BEAM_PACE));
        float passing = abs(dot(beam, normalize(cameraPosition.xz - position.xz)));
        float beat = mix(1.0, 0.22 + 2.6 * pow(passing, 90.0), aGlow.z);
        vStrength = aGlow.y * beat * exp(-distance * uHaze * 0.55);
        // Very close halos would fill the frame.
        vStrength *= smoothstep(1.5, 9.0, distance);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(aGlow.x * uPixels / distance, 2.0, 420.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLamps;
      varying float vStrength;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float soft = pow(max(1.0 - r, 0.0), 2.6);
        float core = smoothstep(0.12, 0.0, r);
        gl_FragColor = vec4(${ink('lamp')} * (soft * 0.11 + core * 1.5) * vStrength * uLamps, 1.0);
      }
    `,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 3;
  return layer(points, geometry, material);
}
