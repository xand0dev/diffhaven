import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OrthographicCamera,
  RepeatWrapping, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { SETS, type Surface } from '../harbour/ocean.ts';

const SIDE = 512;
/** Rays start a little outside the tile, because some of them land in it. */
const OVER = 0.12;
/** Metres that a ray is thrown aside for a slope of one: a quarter of the depth at which the net of light is drawn sharpest. */
const PULL = 0.95;
/** The sets of waves that are short enough to gather light in shallow water. */
const NETS = [1, 2] as const;

/**
 * Light on the bottom. A sheet of rays falls through the moving surface, each ray is bent by the slope that it meets, and where
 * they crowd it is bright. The waves are those that are drawn. See Wallace, "Rendering Realtime Caustics in WebGL".
 */
export class Caustics {
  private readonly target = new WebGLRenderTarget(SIDE, SIDE, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    generateMipmaps: true, depthBuffer: false,
  });
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly nets: readonly Mesh<BufferGeometry, ShaderMaterial>[];
  private sheet: BufferGeometry | null = null;
  private rays = 0;
  /** Which net is next; below zero as long as there is no picture. */
  private turn = -1;
  private rests = false;

  constructor(rays: number) {
    this.target.texture.anisotropy = 4;
    this.nets = NETS.map((set, i) => {
      const material = new ShaderMaterial({
        uniforms: { uSlope: { value: null }, uPull: { value: 0 }, uChannel: { value: new Vector2(i === 0 ? 1 : 0, i === 0 ? 0 : 1) } },
        vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, transparent: true,
        blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      });
      material.userData.tile = SETS[set].tile;
      const mesh = new Mesh<BufferGeometry, ShaderMaterial>(new BufferGeometry(), material);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return mesh;
    });
    this.resize(rays);
  }

  get texture(): Texture {
    return this.target.texture;
  }

  /** `rays` is the side of the sheet; zero gives no picture. */
  resize(rays: number): void {
    if (rays === this.rays) return;
    this.rays = rays;
    this.turn = -1;
    this.rests = false;
    this.sheet?.dispose();
    this.sheet = rays > 0 ? sheetOf(rays) : null;
    for (const net of this.nets) if (this.sheet) net.geometry = this.sheet;
  }

  /**
   * The nets take turns, one in a frame. Thirty pictures of light in a second flow as well as sixty, and cost half as much. A phone pays for
   * the picture more than for what is in it, so with two `turns` it draws both at once and then rests for a frame.
   */
  draw(renderer: WebGLRenderer, sea: Surface, wind: number, turns = 1): void {
    if (!this.sheet) return;
    if (turns > 1) {
      this.rests = !this.rests;
      if (!this.rests) return;
      this.turn = -1;
    }
    this.nets.forEach(({ material }, i) => {
      const { uSlope, uPull } = material.uniforms;
      if (uSlope) uSlope.value = sea.slopes[NETS[i] ?? 1] ?? null;
      if (uPull) uPull.value = (PULL * wind) / (material.userData.tile as number);
    });
    const { turn } = this;
    this.nets.forEach((net, i) => (net.visible = turn < 0 || turn === i));
    this.turn = turn < 0 ? 0 : 1 - turn;
    renderer.setRenderTarget(this.target);
    const { color } = renderer.state.buffers;
    const gl = renderer.getContext();
    // Each net has a channel, and the one that rests keeps its light.
    color.setMask(true);
    if (turn >= 0) gl.colorMask(turn === 0, turn === 1, false, false);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    renderer.render(this.scene, this.camera);
    gl.colorMask(true, true, true, true);
    color.reset();
  }

  dispose(): void {
    this.target.dispose();
    this.sheet?.dispose();
    for (const { material } of this.nets) material.dispose();
  }
}

function sheetOf(rays: number): BufferGeometry {
  const position = new Float32Array((rays + 1) ** 2 * 3);
  const index: number[] = [];
  for (let r = 0; r <= rays; r++) {
    for (let c = 0; c <= rays; c++) {
      const at = r * (rays + 1) + c;
      position.set([-OVER + (c / rays) * (1 + 2 * OVER), -OVER + (r / rays) * (1 + 2 * OVER), 0], at * 3);
      if (r < rays && c < rays) index.push(at, at + 1, at + rays + 1, at + 1, at + rays + 2, at + rays + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
  uniform sampler2D uSlope;
  uniform float uPull;
  varying vec2 vFrom;
  void main() {
    vFrom = position.xy;
    vec2 to = vFrom - textureLod(uSlope, vFrom, 0.0).xy * uPull;
    gl_Position = vec4(to * 2.0 - 1.0, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec2 uChannel;
  varying vec2 vFrom;
  void main() {
    // One pixel is one patch of the bottom; this is how much of the surface sends its light there.
    vec2 x = dFdx(vFrom);
    vec2 y = dFdy(vFrom);
    float crowd = abs(x.x * y.y - x.y * y.x) * ${(SIDE * SIDE).toFixed(1)};
    gl_FragColor = vec4(uChannel * min(crowd, 14.0), 0.0, 1.0);
  }
`;

const turnOf = (set: 1 | 2) => `vec2(${Math.cos(SETS[set].turn).toFixed(5)}, ${Math.sin(SETS[set].turn).toFixed(5)})`;

/** `causticAt(place, blur)`: light on the bottom, one on average. `thrownLight(world, normal)`: its reflection on walls above the water. */
export const CAUSTICS = /* glsl */ `
  uniform sampler2D uCaustics;
  uniform float uCausticsOn;
  vec2 netted(vec2 p, vec2 t) { return vec2(p.x * t.x - p.y * t.y, p.y * t.x + p.x * t.y); }
  float causticAt(vec2 place, float blur) {
    if (uCausticsOn < 0.5) return 1.0;
    float wide = textureLod(uCaustics, netted(place, ${turnOf(1)}) / ${SETS[1].tile.toFixed(2)}, blur).r;
    float fine = textureLod(uCaustics, netted(place, ${turnOf(2)}) / ${SETS[2].tile.toFixed(2)}, log2(1.0 + (exp2(blur) - 1.0) * 5.0)).g;
    return wide * mix(1.0, fine, 0.75);
  }
  float thrownLight(vec3 world, vec3 normal) {
    if (uCausticsOn < 0.5 || world.y > 5.5) return 0.0;
    float facing = max(dot(normal, vec3(uKey.x, -uKey.y, uKey.z)), 0.0) * 0.85 + 0.1;
    vec2 at = abs(normal.y) > 0.5 ? world.xz : vec2(dot(world.xz, vec2(-normal.z, normal.x)), world.y * 0.62);
    vec2 sway = vec2(sin(uTime * 0.7 + at.y * 2.0), cos(uTime * 0.55 + at.x * 0.9)) * 0.12;
    float net = causticAt(at * 1.25 + sway, 1.6);
    if (normal.y < -0.5) {
      // Into the vault of an arch the light comes from both sides, where the sun reaches the water.
      vec3 away = vec3(uKey.x, 0.0, uKey.z) * 4.5;
      float in1 = max(sunlit(vec3(world.x, 0.05, world.z) + away, vec3(0.0, 1.0, 0.0)), sunlit(vec3(world.x, 0.05, world.z) - away, vec3(0.0, 1.0, 0.0)));
      return (0.05 + max(net - 0.6, 0.0) * 0.34) * mix(0.35, 1.0, in1);
    }
    vec3 water = vec3(world.x + normal.x * 1.4, 0.05, world.z + normal.z * 1.4);
    float lit = sunlit(water, vec3(0.0, 1.0, 0.0));
    return max(net - 0.55, 0.0) * facing * exp(-max(world.y, 0.0) * 0.75) * lit * 0.34;
  }
`;
