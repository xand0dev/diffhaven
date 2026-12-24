import { CircleGeometry, Mesh, ShaderMaterial } from 'three';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, MIRROR, type SharedUniforms } from './shading.ts';

/** Large calm planes of dark water. Ripples pull the reflections of windows into vertical strokes. */
export function createWater(shared: SharedUniforms): Layer {
  const geometry = new CircleGeometry(4200, 48).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      ${MIRROR}
      varying vec3 vWorld;

      vec2 slope(vec2 p, float drift) {
        const float e = 0.35;
        float h = noise2(p + drift);
        return vec2(noise2(p + vec2(e, 0.0) + drift) - h, noise2(p + vec2(0.0, e) + drift) - h) / e;
      }

      void main() {
        vec3 ray = vWorld - cameraPosition;
        float distance = length(ray);
        vec3 dir = ray / distance;
        float calm = exp(-distance * 0.0065);
        vec2 p = vWorld.xz;
        vec2 wave = slope(p * vec2(0.16, 0.22), uTime * 0.16) * 0.07;
        wave += slope(p * vec2(0.62, 0.85), -uTime * 0.34) * 0.045 * (0.25 + calm);
        wave += slope(p * vec2(2.1, 2.7), uTime * 0.7) * 0.022 * calm;
        // Wind patches: some water is polished, some is brushed.
        float wind = smoothstep(0.35, 0.8, noise2(p * 0.013 + uTime * 0.008));
        wave *= mix(0.45, 1.25, wind);
        vec3 normal = normalize(vec3(-wave.x, 1.0, -wave.y));
        vec3 bounce = reflect(dir, normal);
        bounce.y = abs(bounce.y) + 0.004;
        float facing = clamp(dot(-dir, normal), 0.0, 1.0);
        float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 4.2);
        vec3 deep = ${ink('deepWater')} + ${ink('blue')} * 0.05;
        vec3 color = mix(deep, mirrored(vWorld, normalize(bounce)), clamp(fresnel * 0.92, 0.0, 1.0));
        gl_FragColor = graded(throughAir(color, vWorld));
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}
