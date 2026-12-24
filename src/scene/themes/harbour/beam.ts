import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, type IUniform } from 'three';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

/** Turn of the harbour light in radians per second: one beam passes about every eight seconds. */
export const BEAM_PACE = 0.39;
export const BEACON_HEIGHT = 19.2;

/** A cone of lit mist along +z. */
export function createCone(length: number, wide: number, strength: number, shared: SharedUniforms, turn: IUniform<number>): Mesh<BufferGeometry, ShaderMaterial> {
  const sides = 28;
  const rings = 10;
  const position: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const t = (r / rings) ** 1.6;
    for (let s = 0; s <= sides; s++) {
      const angle = (s / sides) * 2 * Math.PI;
      const radius = 0.12 + t * wide;
      position.push(Math.cos(angle) * radius, Math.sin(angle) * radius, t * length);
      if (r > 0 && s > 0) {
        const at = r * (sides + 1) + s;
        index.push(at - sides - 2, at - sides - 1, at - 1, at - sides - 1, at, at - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  const material = new ShaderMaterial({
    uniforms: { ...shared, uTurn: turn },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTurn;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vAlong;
      void main() {
        float c = cos(uTurn);
        float s = sin(uTurn);
        vec3 p = vec3(c * position.x + s * position.z, position.y, -s * position.x + c * position.z);
        vec3 n = vec3(c * position.x, position.y, -s * position.x);
        vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
        vNormalW = mat3(modelMatrix) * n;
        vAlong = position.z / ${length.toFixed(2)};
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vAlong;
      void main() {
        vec3 ray = vWorld - cameraPosition;
        float distance = length(ray);
        // Through the middle of the cone the eye looks through more lit mist than at its edge.
        float thick = pow(clamp(abs(dot(normalize(vNormalW), ray / distance)), 0.0, 1.0), 2.4);
        float drift = 0.55 + 0.9 * noise2(vWorld.xz * 0.045 + vec2(uTime * 0.13, vWorld.y * 0.08 - uTime * 0.05));
        // The edge of the cone may lie a hair beyond its end.
        float fall = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.8) / (1.0 + vAlong * 7.0);
        float close = smoothstep(1.0, 14.0, distance);
        float air = 0.45 + min(uMist * 55.0, 1.0) + uRain * 0.5;
        gl_FragColor = vec4(${ink('lamp')} * thick * drift * fall * close * air * ${strength.toFixed(3)} * uLamps, 1.0);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/** The harbour light: two beams that sweep over roofs and water. */
export function createBeacon(place: { readonly x: number; readonly z: number }, shared: SharedUniforms): Layer {
  const root = new Group();
  root.position.set(place.x, BEACON_HEIGHT, place.z);
  const owned: { dispose(): void }[] = [];
  for (const offset of [0, Math.PI]) {
    const turn = { value: 0 };
    const cone = createCone(430, 21, 0.13, shared, turn);
    // The halo shader counts its angle from +x, the cone from +z.
    cone.onBeforeRender = () => (turn.value = Math.PI / 2 - shared.uTime.value * BEAM_PACE + offset);
    root.add(cone);
    owned.push(cone.geometry, cone.material);
  }
  return layer(root, ...owned);
}
