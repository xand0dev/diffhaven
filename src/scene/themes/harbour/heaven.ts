import { HalfFloatType, LinearFilter, RepeatWrapping, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../../screen.ts';
import { AIR, type SharedUniforms } from './shading.ts';

/** Northern light and clouds, drawn once a frame into a small picture of the dome. The sky, the water and puddles read it. */
export class Heaven {
  private frames = 0;
  private readonly target = new WebGLRenderTarget(640, 160, {
    type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, depthBuffer: false,
  });
  private readonly pass: ScreenPass;

  constructor(shared: SharedUniforms) {
    // The pass must not read the picture that it writes.
    this.pass = new ScreenPass(FRAGMENT, { ...shared, uHeaven: { value: null } });
  }

  get texture(): Texture {
    return this.target.texture;
  }

  /** The sky moves slowly: a weak device draws it small and seldom. */
  draw(renderer: WebGLRenderer, light: number): void {
    const [width, every] = light === 0 ? [192, 30] : light === 1 ? [384, 4] : [640, 2];
    if (this.target.width !== width) this.target.setSize(width, width / 4);
    else if (this.frames++ % every !== 0) return;
    this.pass.draw(renderer, this.target);
  }

  dispose(): void {
    this.target.dispose();
    this.pass.dispose();
  }
}

const FRAGMENT = /* glsl */ `
  ${AIR}
  varying vec2 vUv;

  float layered(vec2 p) {
    return noise2(p) * 0.55 + noise2(p * 2.1 + 7.3) * 0.28 + noise2(p * 4.3 - 3.1) * 0.17;
  }

  /** How bright a curtain is above a place on the ground, in units of its height. */
  float curtain(vec2 p) {
    vec2 bend = vec2(layered(p * 0.42 + uTime * 0.011), layered(p * 0.42 + 19.0 - uTime * 0.009)) - 0.5;
    p += bend * 2.3;
    float fold = abs(sin(p.y * 1.25 + p.x * 0.34 + uTime * 0.02));
    float sheet = pow(1.0 - fold, 7.0);
    float rays = 0.45 + 0.55 * noise2(vec2(p.x * 7.0 + p.y * 1.5, uTime * 0.16));
    return sheet * rays * smoothstep(0.28, 0.72, layered(p * 0.31 + 4.0 + uTime * 0.006));
  }

  void main() {
    float up = vUv.y * vUv.y;
    float around = vUv.x * 6.2831853;
    float flat1 = sqrt(max(1.0 - up * up, 0.0));
    vec3 dir = vec3(cos(around) * flat1, up, sin(around) * flat1);

    // Long clouds, stretched along the horizon.
    vec2 sheet = dir.xz / (up + 0.16);
    float cloud = layered(sheet * vec2(0.8, 2.2) + uTime * 0.005);
    float cover = smoothstep(0.46, 0.86, cloud) * smoothstep(0.015, 0.14, up) * (1.0 - smoothstep(0.3, 0.8, up)) * uClouds;

    vec3 light = vec3(0.0);
    if (uAurora > 0.01 && up > 0.02) {
      const int LAYERS = 22;
      vec2 step2 = dir.xz / (up + 0.1);
      float jitter = hash1(gl_FragCoord.xy) * 0.9;
      for (int i = 0; i < LAYERS; i++) {
        float t = (float(i) + jitter) / float(LAYERS);
        float density = curtain(step2 * (0.8 + t * 0.62) * 1.05);
        // Green at the foot, dim steel blue above, as oxygen and nitrogen give it, but quieter than on postcards.
        vec3 tone = mix(vec3(0.12, 0.62, 0.42), vec3(0.13, 0.26, 0.5), smoothstep(0.05, 0.75, t));
        light += tone * density * exp(-t * 2.4) * smoothstep(0.0, 0.1, t);
      }
      float north = 0.34 + 0.66 * smoothstep(-0.55, 0.75, dot(normalize(dir.xz), normalize(uKey.xz + vec2(-0.75, 0.0))));
      light *= uAurora * 0.115 * smoothstep(0.03, 0.2, up) * (1.0 - smoothstep(0.62, 0.95, up)) * north;
    }
    gl_FragColor = vec4(light * (1.0 - cover * 0.6), cover * 0.55);
  }
`;
