import {
  DepthTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, Plane, Vector3, Vector4, WebGLRenderTarget,
  type Object3D, type Scene, type Texture, type WebGLRenderer,
} from 'three';

import { forgetSamples } from '../../screen.ts';
import { seesAs } from '../flock.ts';

/** The mirrored picture covers a little more than the frame, because waves look past its edge. */
const OVERSCAN = 1.16;
/**
 * Samples per pixel, as many as the picture has: a graphics card builds every shader once for each number of them, and the mirror is
 * no reason to build the whole city twice.
 */
export const ALIKE = 4;

/** Draws the scene as the water sees it: from below the surface, clipped at the water line. */
export class Mirror {
  /** From world space to the clip space of the mirrored picture, and back. */
  readonly matrix = new Matrix4();
  readonly inverse = new Matrix4();
  private readonly camera = new PerspectiveCamera();
  private readonly target = new WebGLRenderTarget(2, 2, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthTexture: new DepthTexture(2, 2), samples: ALIKE,
  });
  private readonly eye = new Vector3();
  private readonly look = new Vector3();
  private readonly up = new Vector3();
  private readonly plane = new Plane();
  private readonly clip = new Vector4();

  get texture(): Texture {
    return this.target.texture;
  }

  /** How far things are, so that the water knows where a mirrored ray ends. */
  get depth(): Texture | null {
    return this.target.depthTexture;
  }

  resize(width: number, height: number): void {
    this.target.setSize(Math.max(2, Math.round(width)), Math.max(2, Math.round(height)));
  }

  /** `hidden` are the things that must not be in the picture, first of all the water itself. */
  draw(renderer: WebGLRenderer, scene: Scene, from: PerspectiveCamera, level: number, hidden: readonly Object3D[]): void {
    const { camera, eye, look, up } = this;
    seesAs(camera, 'mirror');
    eye.setFromMatrixPosition(from.matrixWorld);
    look.set(0, 0, -1).transformDirection(from.matrixWorld);
    up.set(0, 1, 0).transformDirection(from.matrixWorld);
    camera.position.set(eye.x, 2 * level - eye.y, eye.z);
    camera.up.set(up.x, -up.y, up.z);
    camera.lookAt(eye.x + look.x, camera.position.y - look.y, eye.z + look.z);
    camera.updateMatrixWorld();
    camera.projectionMatrix.makeScale(1 / OVERSCAN, 1 / OVERSCAN, 1).multiply(from.projectionMatrix);
    this.cutBelow(level - 0.06);
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.inverse.copy(this.matrix).invert();

    const seen = hidden.map((object) => object.visible);
    for (const object of hidden) object.visible = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    forgetSamples(renderer, this.target);
    hidden.forEach((object, i) => (object.visible = seen[i] ?? true));
  }

  dispose(): void {
    this.target.dispose();
  }

  /** Lays the near plane onto the water. See Lengyel, "Oblique View Frustum Depth Projection and Clipping". */
  private cutBelow(level: number): void {
    const { camera, plane, clip } = this;
    plane.set(new Vector3(0, 1, 0), -level).applyMatrix4(camera.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = camera.projectionMatrix.elements;
    const corner = new Vector4(
      (Math.sign(clip.x) + (e[8] ?? 0)) / (e[0] ?? 1),
      (Math.sign(clip.y) + (e[9] ?? 0)) / (e[5] ?? 1),
      -1,
      (1 + (e[10] ?? 0)) / (e[14] ?? 1),
    );
    clip.multiplyScalar(2 / clip.dot(corner));
    [e[2], e[6], e[10], e[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
}
