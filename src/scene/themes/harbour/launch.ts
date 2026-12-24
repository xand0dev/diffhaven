import { DoubleSide, Euler, Group, Matrix4, Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import type { BoatView } from '../types.ts';
import { createCone } from './beam.ts';
import type { Layer } from './layer.ts';
import { Mold } from './mold.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const PART = { hull: 0, teak: 1, wood: 2, leather: 3, chrome: 4, lamp: 5, glass: 6, coat: 7, skin: 8, cloth: 9 } as const;
type Point = [number, number, number];

const LANTERN = new Vector3(0.86, 1.86, -3.05);
const HEADLIGHT = new Vector3(0, 1.12, 2.55);

export interface Launch extends Layer {
  set(boat: Readonly<BoatView> | null): void;
}

/** A varnished harbour launch with one person at the helm. It is scenery that the visitor steers. */
export function createLaunch(shared: SharedUniforms): Launch {
  const root = new Group();
  root.visible = false;
  const geometry = hull();
  const wheel = helm();
  const wheelTurn = { value: 0 };
  const make = (turn: { value: number }, glass = false) =>
    new ShaderMaterial({
      side: DoubleSide, transparent: glass, depthWrite: !glass,
      uniforms: { ...shared, uTurn: turn, uGlass: { value: glass } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    });
  const [material, wheelMaterial, glassMaterial] = [make({ value: 0 }), make(wheelTurn), make({ value: 0 }, true)];
  const screen = new Mesh(geometry, glassMaterial);
  screen.renderOrder = 4;
  const level = { value: 0 };
  const beam = createCone(38, 6.2, 0.2, shared, level);
  beam.position.copy(HEADLIGHT);
  beam.rotation.x = 0.045;
  const spokes = new Mesh(wheel, wheelMaterial);
  spokes.position.set(-0.38, 1.12, 0.9);
  spokes.rotation.x = -0.35;
  root.add(new Mesh(geometry, material), spokes, screen, beam);
  const turn = new Euler(0, 0, 0, 'YXZ');
  const matrix = new Matrix4();
  const lantern = new Vector3();
  let rudder = 0;

  return {
    object: root,
    set(boat) {
      root.visible = boat !== null;
      const light = shared.uBoat.value;
      light.w = boat ? 1 : 0;
      if (!boat) return;
      turn.set(-boat.pitch, boat.heading, boat.roll);
      root.position.set(boat.x, boat.y, boat.z);
      root.setRotationFromEuler(turn);
      root.updateMatrixWorld();
      matrix.copy(root.matrixWorld);
      lantern.copy(LANTERN).applyMatrix4(matrix);
      light.set(lantern.x, lantern.y, lantern.z, 1);
      shared.uBeam.value.set(0, -0.055, 1).transformDirection(matrix);
      rudder += (boat.rudder - rudder) * 0.2;
      wheelTurn.value = rudder * 2.4;
    },
    dispose() {
      root.removeFromParent();
      for (const resource of [geometry, wheel, material, wheelMaterial, glassMaterial, beam.geometry, beam.material]) resource.dispose();
    },
  };
}

const LENGTH: readonly [number, number] = [-3.5, 3.75];

/** Lines of the hull at a share of the length, from the stern to the bow. */
function section(t: number): { z: number; beam: number; keel: number; sheer: number; flare: number } {
  const bow = Math.max(0, (t - 0.45) / 0.55);
  return {
    z: LENGTH[0] + (LENGTH[1] - LENGTH[0]) * t,
    beam: 1.18 * (0.86 + 0.14 * Math.min(1, t / 0.3)) * (1 - bow ** 2.3),
    keel: -0.42 + 0.9 * bow ** 5,
    sheer: 0.74 + 0.1 * (1 - t) ** 2 + 0.36 * bow ** 1.6,
    flare: 1.6 + bow * 1.3,
  };
}

function hull(): BufferGeometry {
  const mold = new Mold();
  const [stations, heights] = [26, 9];
  for (const side of [1, -1]) {
    const rows = Array.from({ length: stations + 1 }, (_, i): Point[] => {
      const { z, beam, keel, sheer, flare } = section(i / stations);
      const row = Array.from({ length: heights + 1 }, (_, j): Point => {
        const v = j / heights;
        return [side * beam * (1 - (1 - v) ** flare) ** 0.8, keel + (sheer - keel) * v, z + (i / stations) ** 6 * v * 0.35];
      });
      return side > 0 ? row.reverse() : row;
    });
    mold.skin(rows, PART.hull);
  }
  const stern = section(0);
  // Transom.
  mold.skin(
    [[-1, 1].map((s): Point => [s * stern.beam, stern.sheer, stern.z]), [-1, 1].map((s): Point => [s * stern.beam * 0.8, stern.keel * 0.6, stern.z])],
    PART.wood,
  );

  const deck = (from: number, to: number, inner: (t: number) => number, steps = 12) => {
    for (const side of [1, -1]) {
      const rows = Array.from({ length: steps + 1 }, (_, i): Point[] => {
        const t = from + ((to - from) * i) / steps;
        const { z, beam, sheer } = section(t);
        const hole = Math.min(inner(t), beam);
        const row = [hole, (hole + beam) / 2, beam].map((x): Point => [side * x, sheer + 0.05 * (1 - (x / 1.2) ** 2), z + t ** 6 * 0.35]);
        return side > 0 ? row : row.reverse();
      });
      mold.skin(rows, PART.teak);
    }
  };
  const cockpit = (t: number) => (t > 0.14 && t < 0.62 ? 0.84 : 0);
  deck(0, 0.14, () => 0, 3);
  deck(0.14, 0.62, cockpit, 14);
  deck(0.62, 1, () => 0, 14);

  const [back, front] = [section(0.14).z, section(0.62).z];
  // Cockpit: coaming, floor, engine box, benches.
  mold.box([-0.86, -0.8], [0.12, 0.98], [back, front], PART.wood);
  mold.box([0.8, 0.86], [0.12, 0.98], [back, front], PART.wood);
  mold.box([-0.86, 0.86], [0.12, 0.98], [back - 0.06, back], PART.wood);
  mold.quad([-0.8, 0.14, back], [0.8, 0.14, back], [0.8, 0.14, front], [-0.8, 0.14, front], [0, 1, 0], PART.teak);
  mold.box([-0.8, 0.8], [0.14, 0.52], [back, back + 0.62], PART.wood, PART.leather);
  mold.box([-0.8, 0.8], [0.5, 1.02], [back, back + 0.13], PART.leather);
  mold.box([-0.42, 0.42], [0.14, 0.66], [-1.3, -0.35], PART.wood);
  mold.box([-0.46, 0.46], [0.66, 0.72], [-1.35, -0.3], PART.wood);
  // Dashboard and the frame of the windscreen, raked back.
  mold.box([-0.86, 0.86], [0.14, 1.04], [front - 0.12, front + 0.04], PART.wood);
  const top = (x: number): Point => [x * 0.94, 1.52, front - 0.34];
  const foot = (x: number): Point => [x, 1.0, front + 0.02 + (1 - Math.abs(x)) * 0.12];
  for (const [a, b] of [[-0.95, 0], [0, 0.95]] as const) {
    mold.quad(foot(a), foot(b), top(b), top(a), [0, 0.5, 0.85], PART.glass);
    for (const [p, q] of [[foot(a), top(a)], [top(a), top(b)], [foot(b), top(b)]] as const) rod(mold, p, q, 0.022);
  }
  // Chrome: rail on the bow, cleats, stem.
  const rail = Array.from({ length: 9 }, (_, i) => {
    const s = i / 8 - 0.5;
    const t = 0.985 - Math.abs(s) * 0.5;
    const { z, beam, sheer } = section(t);
    return [Math.sign(s) * beam * 0.86, sheer + 0.3, z + t ** 6 * 0.2] as Point;
  });
  rail.forEach((p, i) => {
    const next = rail[i + 1];
    if (next) rod(mold, p, next, 0.017);
    if (i % 2 === 0) rod(mold, p, [p[0], p[1] - 0.32, p[2]], 0.014);
  });
  for (const x of [-1, 1]) mold.box([x * 0.95 - 0.04, x * 0.95 + 0.04], [0.86, 0.93], [-2.9, -2.65], PART.chrome);
  // Rubbing strake.
  for (const side of [1, -1]) {
    for (let i = 0; i < 20; i++) {
      const [a, b] = [section(i / 20), section((i + 1) / 20)];
      rod(mold, [side * (a.beam + 0.015), a.sheer - 0.07, a.z + (i / 20) ** 6 * 0.33], [side * (b.beam + 0.015), b.sheer - 0.07, b.z + ((i + 1) / 20) ** 6 * 0.33], 0.034);
    }
  }
  // Headlight on the foredeck, lantern on a post at the stern, ensign staff.
  rod(mold, [0, 0.95, HEADLIGHT.z], [0, HEADLIGHT.y, HEADLIGHT.z], 0.03);
  ball(mold, HEADLIGHT.toArray(), 0.13, PART.chrome);
  mold.quad([-0.09, HEADLIGHT.y - 0.09, HEADLIGHT.z + 0.125], [0.09, HEADLIGHT.y - 0.09, HEADLIGHT.z + 0.125], [0.09, HEADLIGHT.y + 0.09, HEADLIGHT.z + 0.125], [-0.09, HEADLIGHT.y + 0.09, HEADLIGHT.z + 0.125], [0, 0, 1], PART.lamp);
  rod(mold, [LANTERN.x, 0.8, LANTERN.z], [LANTERN.x, LANTERN.y - 0.08, LANTERN.z], 0.02);
  ball(mold, LANTERN.toArray(), 0.092, PART.lamp);
  ball(mold, [LANTERN.x, LANTERN.y + 0.1, LANTERN.z], 0.05, PART.chrome);
  person(mold);
  return mold.build();
}

/** Someone in a long coat and a cap, standing at the wheel with both hands on it. */
function person(mold: Mold): void {
  const [x, z] = [-0.38, 0.42];
  const tube = (rows: readonly (readonly [y: number, width: number, depth: number, lean: number])[], part: number) =>
    mold.skin(
      rows.map(([y, w, d, lean]) =>
        Array.from({ length: 13 }, (_, i): Point => {
          const a = (-i / 12) * 2 * Math.PI;
          return [x + Math.sin(a) * w, y, z + lean + Math.cos(a) * d];
        }),
      ),
      part,
    );
  tube([[0.14, 0.17, 0.13, 0], [0.55, 0.19, 0.14, 0], [0.95, 0.21, 0.15, 0], [1.25, 0.205, 0.14, 0.02], [1.5, 0.225, 0.13, 0.04], [1.6, 0.1, 0.09, 0.05]], PART.coat);
  tube([[1.58, 0.06, 0.065, 0.06], [1.66, 0.085, 0.1, 0.07], [1.76, 0.092, 0.11, 0.075], [1.82, 0.088, 0.1, 0.07]], PART.skin);
  tube([[1.79, 0.105, 0.125, 0.07], [1.86, 0.112, 0.13, 0.06], [1.92, 0.07, 0.09, 0.05], [1.93, 0.005, 0.005, 0.05]], PART.coat);
  mold.quad([x - 0.08, 1.8, z + 0.18], [x + 0.08, 1.8, z + 0.18], [x + 0.07, 1.785, z + 0.27], [x - 0.07, 1.785, z + 0.27], [0, 1, 0], PART.coat);
  for (const side of [-1, 1]) {
    const [shoulder, elbow, hand]: Point[] = [[x + side * 0.2, 1.47, z + 0.04], [x + side * 0.27, 1.18, z + 0.18], [x + side * 0.15, 1.12, z + 0.46]];
    if (!shoulder || !elbow || !hand) continue;
    rod(mold, shoulder, elbow, 0.055, PART.coat);
    rod(mold, elbow, hand, 0.045, PART.coat);
    ball(mold, hand, 0.045, PART.skin);
  }
}

/** The wheel, around its own axis, which points at the person. */
function helm(): BufferGeometry {
  const mold = new Mold();
  const at = (angle: number, r: number): Point => [Math.sin(angle) * r, Math.cos(angle) * r, 0];
  for (let i = 0; i < 18; i++) rod(mold, at((i / 18) * 2 * Math.PI, 0.21), at(((i + 1) / 18) * 2 * Math.PI, 0.21), 0.017, PART.wood);
  for (let i = 0; i < 3; i++) rod(mold, [0, 0, 0], at((i / 3) * 2 * Math.PI, 0.21), 0.011, PART.chrome);
  return mold.build();
}

function rod(mold: Mold, a: Point, b: Point, r: number, part: number = PART.chrome): void {
  const along = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new Vector3(0, 1, 0).cross(along);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize();
  const v = along.clone().cross(u);
  const ring = (c: Point): Point[] =>
    Array.from({ length: 8 }, (_, i) => {
      const angle = (-i / 7) * 2 * Math.PI;
      const [p, q] = [Math.cos(angle) * r, Math.sin(angle) * r];
      return [c[0] + u.x * p + v.x * q, c[1] + u.y * p + v.y * q, c[2] + u.z * p + v.z * q];
    });
  mold.skin([ring(a), ring(b)], part);
}

function ball(mold: Mold, [x, y, z]: Point, r: number, part: number): void {
  mold.skin(
    Array.from({ length: 7 }, (_, j) =>
      Array.from({ length: 11 }, (_, i): Point => {
        const [a, b] = [(-i / 10) * 2 * Math.PI, (j / 6) * Math.PI];
        return [x + Math.sin(a) * Math.sin(b) * r, y - Math.cos(b) * r, z + Math.cos(a) * Math.sin(b) * r];
      }),
    ),
    part,
  );
}

const VERTEX = /* glsl */ `
  uniform float uTurn;
  attribute float aPart;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  void main() {
    vec3 p = position;
    vec3 n = normal;
    if (uTurn != 0.0) {
      float c = cos(uTurn);
      float s = sin(uTurn);
      p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
    }
    vLocal = p;
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
    vNormalW = normalize(mat3(modelMatrix) * n);
    vPart = aPart;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR}
  uniform bool uGlass;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 view = normalize(vWorld - cameraPosition);
    int part = int(vPart + 0.5);
    if ((part == 6) != uGlass) discard;
    vec3 light = domeLight(normal) + boatLight(vWorld, normal) * 1.6;
    float grazing = pow(1.0 - abs(dot(view, normal)), 4.0);
    vec3 shine = heavens(reflect(view, normal));
    // A lamp mirrored in varnish.
    vec3 toLamp = normalize(uBoat.xyz - vWorld);
    float spark = pow(max(dot(reflect(view, normal), toLamp), 0.0), 90.0);
    float gloss = 0.0;
    vec3 color = vec3(0.0);
    if (part == 0) {
      float grain = noise2(vec2(vLocal.z * 1.4, vLocal.y * 34.0)) * 0.6 + noise2(vec2(vLocal.z * 5.0, vLocal.y * 90.0)) * 0.4;
      float plank = smoothstep(0.03, 0.09, abs(fract(vLocal.y * 5.2) - 0.5) * 2.0);
      vec3 mahogany = mix(vec3(0.075, 0.022, 0.01), vec3(0.17, 0.056, 0.024), grain) * mix(0.62, 1.0, plank);
      color = vLocal.y < 0.1 ? vec3(0.02, 0.03, 0.034) : vLocal.y < 0.19 ? ${ink('paper')} * 0.72 : mahogany;
      gloss = 0.85;
    } else if (part == 1) {
      float seam = smoothstep(0.05, 0.12, abs(fract(vLocal.x * 9.5) - 0.5) * 2.0);
      color = mix(vec3(0.03), vec3(0.33, 0.235, 0.155) * (0.8 + 0.4 * noise2(vLocal.xz * vec2(30.0, 3.0))), seam);
      gloss = 0.2;
    } else if (part == 2) {
      color = mix(vec3(0.085, 0.026, 0.012), vec3(0.16, 0.055, 0.025), noise2(vec2(vLocal.x * 22.0 + vLocal.y * 38.0, vLocal.z * 2.4 + vLocal.x * 3.0)));
      gloss = 0.7;
    } else if (part == 3) {
      color = vec3(0.42, 0.37, 0.31) * mix(0.7, 1.0, smoothstep(0.04, 0.16, abs(fract(vLocal.x * 4.0) - 0.5)));
      gloss = 0.12;
    } else if (part == 4) {
      color = vec3(0.12);
      gloss = 3.2;
    } else if (part == 6) {
      color = shine * 1.2 + uAbove * 0.12;
      gloss = 0.0;
    } else if (part == 7) {
      color = ${ink('coat')} * 0.9;
    } else if (part == 8) {
      color = vec3(0.36, 0.22, 0.15);
    }
    color *= part == 6 ? vec3(1.0) : light;
    color += shine * gloss * (0.045 + 0.7 * grazing) + ${ink('amber')} * spark * gloss * 1.4 * uBoat.w;
    if (part == 5) color = mix(${ink('amber')}, ${ink('lamp')}, 0.35) * 5.0;
    gl_FragColor = graded(throughAir(color, vWorld));
    if (part == 6) gl_FragColor.a = 0.16 + grazing * 0.7;
  }
`;
