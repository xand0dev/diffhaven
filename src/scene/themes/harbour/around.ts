import {
  CubeTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, PerspectiveCamera, WebGLCubeRenderTarget, WebGLRenderTarget, type Object3D, type Scene,
  type WebGLRenderer,
} from 'three';
import { ScreenPass } from '../../screen.ts';
import { seesAs } from '../flock.ts';
import { ALIKE } from './mirror.ts';

const SIDE = 192;
/** Where each face of a cube looks and which way is up there. The face that looks down is never drawn: water is there. */
const FACES = [
  { look: [1, 0, 0], up: [0, 1, 0], face: 0 },
  { look: [0, 0, 1], up: [0, 1, 0], face: 4 },
  { look: [0, 1, 0], up: [0, 0, -1], face: 2 },
  { look: [-1, 0, 0], up: [0, 1, 0], face: 1 },
  { look: [0, 0, -1], up: [0, 1, 0], face: 5 },
] as const;

/** The harbour as the boat sees it, for varnish and chrome. One side of the cube is drawn anew every frame, never all of them at once. */
export class Around {
  private readonly target = new WebGLCubeRenderTarget(SIDE, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true,
  });
  /** A side is drawn like the picture itself and then laid into the cube, see `ALIKE`. */
  private readonly side = new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: ALIKE });
  private readonly lay = new ScreenPass('varying vec2 vUv; uniform sampler2D uSide; void main() { gl_FragColor = texture2D(uSide, vUv); }', { uSide: { value: this.side.texture } });
  private readonly cameras = FACES.map(({ look, up }) => {
    const camera = new PerspectiveCamera(-90, 1, 1.5, 5000);
    seesAs(camera, 'varnish');
    camera.up.set(up[0], up[1], up[2]);
    camera.lookAt(look[0], look[1], look[2]);
    return camera;
  });
  private next = 0;
  private drawn = 0;

  get texture(): CubeTexture {
    return this.target.texture;
  }

  /** Whether every side has been drawn since the last leap. */
  get ready(): boolean {
    return this.drawn >= FACES.length;
  }

  /** Pixels per radian in the middle of a side. */
  static readonly PIXELS = SIDE / 2;

  draw(renderer: WebGLRenderer, scene: Scene, x: number, y: number, z: number, hidden: readonly Object3D[]): void {
    const camera = this.cameras[this.next];
    const face = FACES[this.next]?.face ?? 0;
    this.next = (this.next + 1) % FACES.length;
    this.drawn++;
    if (!camera) return;
    const seen = hidden.map((object) => object.visible);
    for (const object of hidden) object.visible = false;
    camera.position.set(x, y, z);
    camera.updateMatrixWorld();
    renderer.setRenderTarget(this.side);
    renderer.clear();
    renderer.render(scene, camera);
    hidden.forEach((object, i) => (object.visible = seen[i] ?? true));
    this.lay.draw(renderer, this.target, face);
  }

  /** After a leap to another place every side is out of date. */
  forget(): void {
    this.drawn = 0;
  }

  dispose(): void {
    for (const item of [this.target, this.side, this.lay]) item.dispose();
  }
}
