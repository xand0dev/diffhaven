import { Color, Matrix4, Vector3, Vector4, type IUniform, type PerspectiveCamera, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { ScreenPass } from './screen.ts';

/** Where a change began, along x and z, how far it has come in metres, and the light of its edge. */
export interface Front {
  readonly at: Vector4;
  readonly ember: Color;
}

/**
 * Lays two pictures of one place together, one for each look. A pixel belongs to the new look as soon as the edge has passed the thing
 * that is seen there, cube by cube. Shaders of the looks know nothing about it, so a change needs none that is not needed anyway.
 */
const FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uOld;
  uniform sampler2D uNew;
  uniform highp sampler2D uOldDepth;
  uniform highp sampler2D uNewDepth;
  uniform mat4 uUnproject;
  uniform vec3 uEye;
  uniform vec4 uFront;
  uniform vec3 uEmber;

  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  /** Metres from the beginning of the change to the cube of space that holds a point. Far cubes are larger. */
  float awayFrom(vec3 at) {
    float size = 0.4 * exp2(clamp(floor(log2(max(length(at.xz - uFront.xy), 1.0) / 8.0)), 0.0, 8.0));
    vec3 cell = floor((at + 0.137) / size);
    vec3 middle = (cell + 0.5) * size;
    return length(middle.xz - uFront.xy) + max(middle.y, 0.0) * 0.4 + hash(cell) * size * 5.0;
  }

  /** The sky has no distance. It turns overhead first and comes down to meet the edge at the horizon. */
  float aloft(vec3 dir) {
    vec3 cell = floor(dir * 30.0);
    float up = clamp((cell.y + 0.5) / 30.0 * 1.7, 0.0, 1.0);
    return 30.0 * pow(80.0, 1.0 - up + hash(cell) * 0.16);
  }

  vec3 placeAt(float depth) {
    vec4 at = uUnproject * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
    return at.xyz / at.w;
  }

  void main() {
    float before = texture2D(uOldDepth, vUv).r;
    float after = texture2D(uNewDepth, vUv).r;
    vec3 dir = normalize(placeAt(0.9) - uEye);
    float old = (before > 0.999999 ? aloft(dir) : awayFrom(placeAt(before))) - uFront.z;
    float fresh = (after > 0.999999 ? aloft(dir) : awayFrom(placeAt(after))) - uFront.z;
    bool changed = old < 0.0 || (fresh < 0.0 && after < before);
    float away = changed ? fresh : old;
    vec3 color = (changed ? texture2D(uNew, vUv) : texture2D(uOld, vUv)).rgb;
    float edge = max(1.0 - abs(away) / (1.2 + uFront.z * 0.07), 0.0);
    gl_FragColor = vec4(color + uEmber * edge * edge * edge, 1.0);
  }
`;

export class Passage {
  private readonly uniforms = {
    uOld: { value: null as Texture | null }, uNew: { value: null as Texture | null },
    uOldDepth: { value: null as Texture | null }, uNewDepth: { value: null as Texture | null },
    uUnproject: { value: new Matrix4() }, uEye: { value: new Vector3() }, uFront: { value: new Vector4() }, uEmber: { value: new Color() },
  } satisfies Record<string, IUniform>;
  private readonly pass = new ScreenPass(FRAGMENT, this.uniforms);

  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, [before, after]: readonly [WebGLRenderTarget, WebGLRenderTarget], front: Front, to: WebGLRenderTarget): void {
    const { uOld, uNew, uOldDepth, uNewDepth, uUnproject, uEye, uFront, uEmber } = this.uniforms;
    [uOld.value, uNew.value] = [before.texture, after.texture];
    [uOldDepth.value, uNewDepth.value] = [before.depthTexture, after.depthTexture];
    uUnproject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    uEye.value.setFromMatrixPosition(camera.matrixWorld);
    uFront.value.copy(front.at);
    uEmber.value.copy(front.ember);
    this.pass.draw(renderer, to);
  }

  dispose(): void {
    this.pass.dispose();
  }
}
