import { BufferAttribute, BufferGeometry, Mesh, OrthographicCamera, Scene, ShaderMaterial, type GLSLVersion, type IUniform, type Material, type WebGLCubeRenderTarget, type WebGLRenderer, type WebGLRenderTarget } from 'three';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

interface Program { isReady(): boolean; usedTimes: number }

/** The shader that a material was drawn with. */
export const programOf = (renderer: WebGLRenderer, material: Material): Program | undefined =>
  (renderer as unknown as { properties: { get(material: Material): { currentProgram?: Program } } }).properties.get(material).currentProgram;

const kept = new WeakSet<Program>();

/**
 * Keeps a shader for as long as the page is open. Building one again stops the picture, so whoever comes back to a look or to a quality
 * finds everything ready. Returns whether it is new.
 */
export function hold(renderer: WebGLRenderer, material: Material): boolean {
  const program = programOf(renderer, material);
  if (!program || kept.has(program)) return false;
  kept.add(program);
  program.usedTimes++;
  return true;
}

/** One shader over a whole target. */
export class ScreenPass {
  readonly material: ShaderMaterial;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly geometry = new BufferGeometry();
  private held = false;

  constructor(fragmentShader: string, uniforms: Record<string, IUniform>, glslVersion: GLSLVersion | null = null, defines: Record<string, string> = {}) {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, glslVersion, defines, depthTest: false, depthWrite: false });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** `slice` is the number of a layer or of a side when the target has several. */
  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | WebGLCubeRenderTarget | null, slice = 0): void {
    renderer.setRenderTarget(target, slice);
    renderer.render(this.scene, this.camera);
    if (this.held) return;
    this.held = true;
    hold(renderer, this.material);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
