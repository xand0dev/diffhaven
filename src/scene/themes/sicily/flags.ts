import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';
import type { CityLayout } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { ink } from './palette.ts';

/** Metres of the pole above the roof, and the cloth: from the pole outwards and down. */
const [POLE, LONG, WIDE] = [3, 1.9, 1.15];
const STEPS = 14;

/** A flag on every roof that the last commit has touched. It says something about the project, so it wears the accent. */
export function createFlags(layout: CityLayout, marks: ReadonlySet<number>, shared: SunUniforms, pixels: { value: number }): Layer {
  const roofs = [...marks].flatMap((index) => layout.parcels[index] ?? []);
  const geometry = flag();
  geometry.setAttribute('aPhase', new InstancedBufferAttribute(new Float32Array(roofs.map(({ seed }) => seed)), 1));
  const material = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...shared, uPixels: pixels },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      uniform float uPixels;
      attribute float aCloth;
      attribute float aPhase;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vCloth;
      varying vec2 vAt;
      void main() {
        vec3 foot = instanceMatrix[3].xyz;
        // From far away a flag must still be seen.
        float size = clamp(distance(cameraPosition, foot) / uPixels * 8.0, 1.0, 4.0);
        vec3 p = position;
        vec3 n = normal;
        if (aCloth > 0.5) {
          float loose = p.x / ${LONG.toFixed(2)};
          float wave = p.x * 3.4 - uTime * (3.2 + 2.4 * uWind) + aPhase * 30.0 + p.y * 0.5;
          float swell = (0.1 + 0.09 * uWind) * sqrt(loose);
          p.z += swell * sin(wave) + swell * 0.4 * sin(wave * 2.1 + 1.0);
          p.y -= loose * loose * 0.34 * exp(-uWind);
          n = normalize(vec3(-swell * 3.4 * cos(wave) - swell * 2.9 * cos(wave * 2.1 + 1.0), 0.1, 1.0));
        }
        // All flags stream with the same wind.
        const vec2 WAY = vec2(0.94, -0.34);
        vec3 turned = vec3(p.x * WAY.x - p.z * WAY.y, p.y, p.x * WAY.y + p.z * WAY.x);
        vWorld = foot + turned * vec3(size, p.y > 0.0 ? size : 1.0, size);
        vNormalW = vec3(n.x * WAY.x - n.z * WAY.y, n.y, n.x * WAY.y + n.z * WAY.x);
        vCloth = aCloth;
        vAt = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${DAYLIGHT}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vCloth;
      varying vec2 vAt;
      void main() {
        vec3 normal = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
        if (vCloth < 0.5) {
          gl_FragColor = graded(throughAir(${ink('limewash')} * 0.9 * lightAt(vWorld, normal), vWorld));
          return;
        }
        float weave = 0.95 + 0.05 * noise2(vAt * 160.0) * step(length(fwidth(vWorld)), 0.01);
        vec3 color = mix(${ink('petal')}, ${ink('bloom')}, smoothstep(-0.2, 0.9, vAt.x / ${LONG.toFixed(2)})) * weave;
        vec3 lit = color * lightAt(vWorld, normal);
        // The sun behind the cloth makes it burn.
        lit += color * uLight * max(-dot(normal, uKey), 0.0) * 0.62 * sunlit(vWorld, -normal);
        gl_FragColor = graded(throughAir(lit, vWorld));
      }
    `,
  });
  const mesh = new InstancedMesh(geometry, material, roofs.length);
  const matrix = new Matrix4();
  roofs.forEach(({ x, z, height }, i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, QUAY_Y + height, z)));
  mesh.visible = roofs.length > 0;
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}

function flag(): BufferGeometry {
  const [positions, normals, cloth]: [number[], number[], number[]] = [[], [], []];
  const push = (at: readonly [number, number, number], normal: readonly [number, number, number], isCloth: number) => {
    positions.push(...at);
    normals.push(...normal);
    cloth.push(isCloth);
  };
  // The pole begins inside the roof, whatever its shape.
  const SIDES = 6;
  for (let i = 0; i < SIDES; i++) {
    const [a, b] = [(i / SIDES) * 2 * Math.PI, ((i + 1) / SIDES) * 2 * Math.PI];
    const [low, high] = [0.045, 0.03];
    const at = (angle: number, y: number, r: number): [number, number, number] => [Math.cos(angle) * r, y, Math.sin(angle) * r];
    for (const [angle, y, r] of [[a, -3, low], [b, -3, low], [b, POLE, high], [a, -3, low], [b, POLE, high], [a, POLE, high]] as const) push(at(angle, y, r), [Math.cos(angle), 0, Math.sin(angle)], 0);
    for (const [angle, y, r] of [[a, POLE, 0.07], [b, POLE, 0.07], [b, POLE + 0.12, 0]] as const) push(at(angle, y, r), [Math.cos(angle), 0.5, Math.sin(angle)], 0);
  }
  for (let i = 0; i < STEPS; i++) {
    const [a, b] = [(i / STEPS) * LONG, ((i + 1) / STEPS) * LONG];
    const [top, low] = [POLE - 0.12, POLE - 0.12 - WIDE];
    // A swallowtail: the middle of the fly is cut out.
    const middle = (x: number) => (top + low) / 2 + Math.max(0, x - LONG * 0.72) * 1.1;
    const under = (x: number) => (top + low) / 2 - Math.max(0, x - LONG * 0.72) * 1.1;
    for (const [upper, lower] of [[() => top, middle], [under, () => low]] as const) {
      for (const [x, edge] of [[a, lower], [b, lower], [b, upper], [a, lower], [b, upper], [a, upper]] as const) push([x + 0.03, edge(x), 0], [0, 0, 1], 1);
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [['position', positions, 3], ['normal', normals, 3], ['aCloth', cloth, 1]] as const) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  return geometry;
}
