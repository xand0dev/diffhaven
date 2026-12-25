import { InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { layer } from '../harbour/layer.ts';
import { forEveryone, type People } from '../harbour/people.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { ink } from './palette.ts';

/**
 * The shadows of people. They walk, so the pictures of the sun do not know them; each gets a silhouette that lies away from
 * the light and moves its legs. On the steep ends of a bridge a flat shadow would float, so there it fades.
 */
export function createSilhouettes(shared: SunUniforms): People {
  const geometry = new InstancedBufferGeometry();
  const card = new PlaneGeometry(1, 1);
  geometry.setAttribute('position', card.getAttribute('position'));
  geometry.setIndex(card.getIndex());
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      uniform vec3 uKey;
      attribute vec4 aPlace;
      attribute vec4 aState;
      varying vec3 vWorld;
      varying vec2 vAt;
      varying vec2 vStep;
      varying float vDark;
      void main() {
        float low = length(uKey.xz);
        vec2 away = -uKey.xz / max(low, 1e-3);
        vec2 aside = vec2(-away.y, away.x);
        float stretch = min(low / max(uKey.y, 0.05), 5.0);
        // Across the shadow, and the height above the ground of what throws it.
        vAt = vec2(position.x * 1.5, 0.95 + position.y * 2.3);
        vec2 facing = vec2(sin(aPlace.w), cos(aPlace.w));
        vStep = vec2(dot(facing, aside), dot(facing, away) / stretch) * sin(aState.x) * 0.4 * aState.y;
        vDark = aState.z * (1.0 - smoothstep(${(QUAY_Y + 0.03).toFixed(2)}, ${(QUAY_Y + 0.16).toFixed(2)}, aPlace.y) * smoothstep(${(QUAY_Y + 2.52).toFixed(2)}, ${(QUAY_Y + 2.2).toFixed(2)}, aPlace.y));
        vWorld = vec3(aPlace.x, aPlace.y + 0.1, aPlace.z);
        vWorld.xz += away * vAt.y * stretch + aside * vAt.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${DAYLIGHT}
      varying vec3 vWorld;
      varying vec2 vAt;
      varying vec2 vStep;
      varying float vDark;
      float limb(vec2 from, vec2 to, float r) {
        vec2 a = vAt - from;
        vec2 b = to - from;
        return length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)) - r;
      }
      void main() {
        float d = min(limb(vec2(0.0, 1.02), vec2(0.0, 1.3), 0.17), limb(vec2(0.0, 1.5), vec2(0.0, 1.64), 0.1));
        d = min(d, min(limb(vec2(0.0, 0.86), vStep, 0.07), limb(vec2(0.0, 0.86), -vStep, 0.07)));
        d = min(d, min(limb(vec2(0.2, 1.38), vec2(0.23, 0.8) - vStep * 0.7, 0.04), limb(vec2(-0.2, 1.38), vec2(-0.23, 0.8) + vStep * 0.7, 0.04)));
        float soft = 0.014 + 0.022 * max(vAt.y, 0.0) + length(fwidth(vAt)) * 0.7;
        float cover = smoothstep(soft, -soft, d) * vDark * smoothstep(95.0, 60.0, distance(vWorld, cameraPosition));
        if (cover < 0.004) discard;
        const vec3 UP = vec3(0.0, 1.0, 0.0);
        vec3 open = shade(vWorld, UP);
        vec3 full = open + uLight * sunAt(vWorld, UP);
        // What is left of the light, darkest in the red; the pavement keeps its pattern and takes the blue of the sky.
        vec3 left = open / full;
        float dark = 1.0 - left.r;
        if (dark < 0.004) discard;
        gl_FragColor = vec4(${ink('paving')} * 0.8 * full * (left - left.r) / dark, dark * cover);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { ...layer(mesh, geometry, material, card), set: forEveryone(geometry) };
}
