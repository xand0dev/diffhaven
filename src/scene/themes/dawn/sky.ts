import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

/** A dome that follows the eye: thin cloud, a few late stars, a pale band where the sun will rise. */
export function createSky(shared: SharedUniforms): Layer {
  const geometry = new SphereGeometry(1, 48, 24);
  const material = new ShaderMaterial({
    uniforms: shared,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 clip = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = skyColor(dir);
        float up = max(dir.y, 0.0);
        // Long clouds, stretched along the horizon.
        vec2 sheet = dir.xz / (up + 0.16);
        float cloud = noise2(sheet * vec2(0.9, 2.6) + uTime * 0.004) * 0.6 + noise2(sheet * vec2(2.1, 6.0) - uTime * 0.006) * 0.4;
        float veil = smoothstep(0.42, 0.9, cloud) * smoothstep(0.02, 0.14, up) * (1.0 - smoothstep(0.3, 0.75, up));
        color = mix(color, color * 1.5 + ${ink('mist', 0.035)}, veil * 0.55);
        vec2 grid = vec2(atan(dir.z, dir.x) * 240.0, asin(clamp(dir.y, -1.0, 1.0)) * 240.0);
        float star = step(0.9985, hash1(floor(grid))) * smoothstep(0.5, 0.0, length(fract(grid) - 0.5));
        color += ${ink('paper')} * star * smoothstep(0.2, 0.6, up) * (1.0 - veil) * 0.42;
        gl_FragColor = graded(color);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return layer(mesh, geometry, material);
}
