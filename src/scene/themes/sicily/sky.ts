import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { layer, type Layer } from '../harbour/layer.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';

/** The dome of the day: blue air, the sun, clouds from their own picture, and a rainbow while it rains. */
export function createSky(shared: SunUniforms): Layer {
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
      ${DAYLIGHT}
      varying vec3 vDir;

      /** Colours of a bow, from the outer red to the inner violet. */
      vec3 spectrum(float t) {
        vec3 c = clamp(vec3(1.5 - abs(4.0 * t - 0.6), 1.5 - abs(4.0 * t - 1.9), 1.5 - abs(4.0 * t - 3.1)), 0.0, 1.0);
        c.r += 0.35 * smoothstep(0.8, 1.0, t);
        return c * smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.84, t);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float up = max(dir.y, 0.0);
        vec3 color = heavens(dir);
        float hidden = 1.0 - cloudAt(dir).a;
        float apart = acos(clamp(dot(dir, uKey), -1.0, 1.0));
        color += uLight * smoothstep(0.0135, 0.0115, apart) * 16.0 * hidden * hidden;
        if (uBow > 0.01) {
          // Light turns back in the drops at 42 degrees, and once more at 51, where the colours run the other way.
          float away = degrees(acos(clamp(dot(dir, -uKey), -1.0, 1.0)));
          vec3 bow = spectrum((42.5 - away) / 2.3) + spectrum((away - 50.2) / 3.6) * 0.32;
          bow += vec3(0.055) * smoothstep(41.0, 36.0, away) * smoothstep(8.0, 34.0, away);
          color += bow * uBow * uLight * 0.17 * smoothstep(-0.01, 0.06, dir.y);
        }
        gl_FragColor = graded(color);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return layer(mesh, geometry, material);
}
