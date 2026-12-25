import { BufferAttribute, BufferGeometry, Mesh, OrthographicCamera, Scene, ShaderMaterial, type GLSLVersion, type IUniform, type WebGLRenderer, type WebGLRenderTarget } from 'three';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** One shader over a whole target. */
export class ScreenPass {
  readonly material: ShaderMaterial;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly geometry = new BufferGeometry();

  constructor(fragmentShader: string, uniforms: Record<string, IUniform>, defines: Record<string, string | number> = {}, glslVersion: GLSLVersion | null = null) {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, defines, glslVersion, depthTest: false, depthWrite: false });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** `slice` is the number of a layer when the target has several. */
  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | null, slice = 0): void {
    renderer.setRenderTarget(target, slice);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
