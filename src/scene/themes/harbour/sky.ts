import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

export function createSky(shared: SharedUniforms): Layer {
  const geometry = new SphereGeometry(4600, 24, 16);
  const material = new ShaderMaterial({
    defines: { ALOFT: '' },
    side: BackSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 clip = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        // Behind everything, so that hidden sky costs nothing.
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      varying vec3 vDir;

      vec3 stars(vec3 dir) {
        vec3 size = abs(dir);
        float most = max(size.x, max(size.y, size.z));
        vec2 face = most == size.y ? dir.xz / most : most == size.x ? dir.zy / most + 3.0 : dir.xy / most + 7.0;
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 2; i++) {
          vec2 grid = face * (i == 0 ? 54.0 : 150.0);
          vec2 cell = floor(grid);
          float chance = hash1(cell + float(i) * 31.0);
          if (chance < (i == 0 ? 0.955 : 0.925)) continue;
          vec2 spot = vec2(hash1(cell + 11.0), hash1(cell + 23.0)) * 0.7 + 0.15;
          float away = length(fract(grid) - spot);
          float size1 = min(fwidth(grid.x) + fwidth(grid.y), 0.3);
          float point = smoothstep(size1 * 0.62 + 0.012, 0.0, away);
          float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + chance * 3.0) + chance * 400.0);
          float strength = fract(chance * 97.0);
          sum += mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.92, 0.8), fract(chance * 531.0)) * point * twinkle * (i == 0 ? 0.25 + 2.6 * strength * strength * strength : 0.2);
        }
        return sum;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float up = max(dir.y, 0.0);
        vec4 moving = texture2D(uHeaven, vec2(atan(dir.z, dir.x) / 6.2831853, sqrt(up)));
        vec3 color = heavens(dir);
        color += stars(dir) * uStars * smoothstep(0.03, 0.3, up) * (1.0 - moving.a);

        // The moon: a disc with seas on it, and light in the air around it.
        float apart = acos(clamp(dot(dir, uKey), -1.0, 1.0));
        const float SIZE = 0.024;
        if (uMoon > 0.01) {
          float disc = smoothstep(SIZE, SIZE * 0.93, apart);
          vec3 side = normalize(cross(uKey, vec3(0.0, 1.0, 0.0)));
          vec2 at = vec2(dot(dir, side), dot(dir, cross(side, uKey))) / SIZE;
          float seas = noise2(at * 1.6 + 4.0) * 0.6 + noise2(at * 3.7 + 9.0) * 0.4;
          float face = mix(1.0, 0.62, smoothstep(0.42, 0.7, seas)) * (1.0 - 0.28 * dot(at, at));
          color = mix(color, ${ink('paper')} * vec3(0.94, 0.98, 1.0) * 2.5 * face, disc * uMoon * (1.0 - moving.a * 0.8));
          color += uLight * uMoon * (exp(-apart * 26.0) * 0.55 + exp(-apart * 6.0) * 0.16);
        }
        // Morning gathers low on the bright side.
        float sun = (1.0 - uMoon) * (1.0 - uRain);
        color += uHorizon * sun * (exp(-apart * 5.0) * 0.32 + exp(-apart * 22.0) * 0.6);
        color += uLight * sun * smoothstep(0.021, 0.018, apart) * 14.0;
        gl_FragColor = graded(color);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return layer(mesh, geometry, material);
}
