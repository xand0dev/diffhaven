import { CanvasTexture, DoubleSide, Euler, Group, Matrix4, Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import type { BoatView } from '../types.ts';
import { createCone } from './beam.ts';
import type { Layer } from './layer.ts';
import { Mold } from './mold.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const PART = { hull: 0, teak: 1, wood: 2, leather: 3, chrome: 4, lamp: 5, glass: 6, coat: 7, skin: 8, cloth: 9, boot: 10, trousers: 11, knit: 12 } as const;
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
  const lettering = drawLettering('Diffhaven');
  const make = (turn: { value: number }, glass = false) =>
    new ShaderMaterial({
      side: DoubleSide, transparent: glass, depthWrite: !glass,
      uniforms: { ...shared, uTurn: turn, uGlass: { value: glass }, uLettering: { value: lettering } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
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
      for (const resource of [lettering, geometry, wheel, material, wheelMaterial, glassMaterial, beam.geometry, beam.material]) resource.dispose();
    },
  };
}

/** The name on the stern, in gold leaf. */
function drawLettering(name: string): CanvasTexture<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(512, 128);
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.fillStyle = '#fff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = '500 92px "Familjen Grotesk Variable", Georgia, serif';
    pen.fillText(name, 256, 66, 490);
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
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
  // A pennant on its staff.
  rod(mold, [-0.86, 0.8, -3.15], [-0.86, 1.95, -3.4], 0.014);
  mold.skin(Array.from({ length: 11 }, (_, i) => [0, 1].map((k): Point => [-0.86, 1.92 - k * 0.3 * (1 - i / 11) - i * 0.012, -3.42 - i * 0.07])), PART.cloth);
  person(mold);
  return mold.build();
}

/** Someone in a pea coat and a knitted cap, at the wheel with both hands, a scarf loose in the wind. */
function person(mold: Mold): void {
  const [x, z] = [-0.38, 0.42];
  const tube = (rows: readonly (readonly [y: number, width: number, depth: number, lean: number, aside?: number])[], part: number, sides = 16) =>
    mold.skin(
      rows.map(([y, w, d, lean, aside = 0]) =>
        Array.from({ length: sides + 1 }, (_, i): Point => {
          const a = (-i / sides) * 2 * Math.PI;
          return [x + aside + Math.sin(a) * w, y, z + lean + Math.cos(a) * d];
        }),
      ),
      part,
    );
  for (const side of [-1, 1]) {
    tube([[0.14, 0.055, 0.12, 0.05, side * 0.13], [0.2, 0.058, 0.1, 0.03, side * 0.13], [0.27, 0.055, 0.06, 0, side * 0.125], [0.42, 0.068, 0.072, 0, side * 0.12]], PART.boot, 10);
    tube([[0.4, 0.07, 0.074, 0, side * 0.12], [0.62, 0.074, 0.084, 0.015, side * 0.11], [0.92, 0.09, 0.105, 0, side * 0.09]], PART.trousers, 10);
  }
  // The coat: a loose hem, a belt, broad shoulders.
  tube([[0.72, 0.19, 0.15, -0.005], [0.78, 0.215, 0.165, -0.005], [1.0, 0.185, 0.138, 0], [1.04, 0.18, 0.134, 0], [1.2, 0.2, 0.145, 0.01], [1.38, 0.228, 0.145, 0.02], [1.47, 0.222, 0.128, 0.03], [1.53, 0.15, 0.105, 0.04], [1.56, 0.09, 0.09, 0.045]], PART.coat, 20);
  tube([[1.0, 0.19, 0.143, 0], [1.05, 0.187, 0.141, 0]], PART.boot);
  // Collar turned up, scarf, head, hair, cap with a rolled brim.
  tube([[1.5, 0.125, 0.11, 0.035], [1.61, 0.115, 0.112, 0.03], [1.605, 0.1, 0.098, 0.035]], PART.coat);
  tube([[1.525, 0.1, 0.1, 0.05], [1.555, 0.125, 0.13, 0.055], [1.595, 0.12, 0.125, 0.06], [1.62, 0.085, 0.09, 0.06]], PART.cloth);
  tube([[1.58, 0.055, 0.06, 0.06], [1.645, 0.07, 0.088, 0.075], [1.69, 0.08, 0.1, 0.078], [1.75, 0.084, 0.104, 0.074], [1.82, 0.08, 0.1, 0.068]], PART.skin);
  tube([[1.62, 0.062, 0.05, 0.005], [1.68, 0.088, 0.075, 0.02], [1.77, 0.093, 0.09, 0.04]], PART.boot);
  tube([[1.755, 0.099, 0.118, 0.064], [1.765, 0.106, 0.126, 0.064], [1.815, 0.106, 0.126, 0.062], [1.825, 0.096, 0.115, 0.06], [1.89, 0.082, 0.1, 0.052], [1.935, 0.05, 0.062, 0.045], [1.95, 0.004, 0.004, 0.042]], PART.knit, 22);
  for (const side of [-1, 1]) {
    const [shoulder, elbow, hand]: Point[] = [[x + side * 0.205, 1.45, z + 0.03], [x + side * 0.285, 1.17, z + 0.15], [x + side * 0.15, 1.12, z + 0.44]];
    if (!shoulder || !elbow || !hand) continue;
    rod(mold, shoulder, elbow, 0.062, PART.coat);
    rod(mold, elbow, hand, 0.05, PART.coat);
    ball(mold, shoulder, 0.068, PART.coat);
    ball(mold, elbow, 0.058, PART.coat);
    ball(mold, hand, 0.05, PART.boot);
  }
  // The end of the scarf flies behind; the vertex shader moves it, more towards its tip.
  const tail = Array.from({ length: 9 }, (_, i) => [0, 1].map((k): Point => [x - 0.05 + k * 0.025, 1.6 - k * 0.11 - i * 0.012, z - 0.06 - i * 0.075]));
  mold.skin(tail, PART.cloth);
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
  uniform float uTime;
  attribute float aPart;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  void main() {
    vec3 p = position;
    vec3 n = normal;
    if (aPart > 8.5 && aPart < 9.5) {
      float loose = clamp(p.z < -2.0 ? (-3.42 - p.z) / 0.7 : (0.34 - p.z) / 0.6, 0.0, 1.0);
      float wave = uTime * 7.5 + p.z * 9.0;
      p.x += sin(wave) * 0.09 * loose;
      p.y += sin(wave * 0.6) * 0.03 * loose;
      n = normalize(n + vec3(0.0, 0.0, cos(wave) * 0.7 * loose));
    }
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
  uniform sampler2D uLettering;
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
      if (vLocal.z < -3.45) {
        // The transom: broad planks, a band of paint at the water, the name in gold leaf.
        float seam = smoothstep(0.02, 0.05, abs(fract(vLocal.y * 5.0) - 0.5) * 2.0);
        color *= mix(0.45, 1.0, seam);
        color = vLocal.y < -0.02 ? vec3(0.02, 0.03, 0.034) : vLocal.y < 0.06 ? ${ink('paper')} * 0.72 : color;
        vec2 at = vec2(-vLocal.x / 1.36, (vLocal.y - 0.42) / 0.34) + 0.5;
        float leaf = all(lessThan(abs(at - 0.5), vec2(0.5))) ? texture2D(uLettering, at).a : 0.0;
        color = mix(color, vec3(0.78, 0.5, 0.18), leaf);
        gloss = mix(gloss, 1.8, leaf);
      }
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
      // Heavy wool with a row of buttons nobody sees from behind.
      float weave = noise2(vec2(vLocal.x + vLocal.z, vLocal.y) * 160.0);
      color = vec3(0.034, 0.052, 0.074) * (0.75 + 0.5 * weave);
    } else if (part == 8) {
      color = vec3(0.36, 0.22, 0.15);
    } else if (part == 9) {
      color = mix(vec3(0.36, 0.05, 0.035), vec3(0.5, 0.45, 0.38), step(0.72, fract(vLocal.z * 4.0)));
    } else if (part == 10) {
      color = vec3(0.045, 0.026, 0.018);
      gloss = 0.25;
    } else if (part == 11) {
      color = vec3(0.075, 0.068, 0.056);
    } else if (part == 12) {
      float ribs = 0.6 + 0.4 * abs(sin(atan(vLocal.x + 0.38, vLocal.z - 0.48) * 26.0));
      color = vec3(0.055, 0.12, 0.13) * ribs;
    }
    color *= part == 6 ? vec3(1.0) : light;
    color += shine * gloss * (0.045 + 0.7 * grazing) + ${ink('amber')} * spark * gloss * 1.4 * uBoat.w;
    if (part == 5) color = mix(${ink('amber')}, ${ink('lamp')}, 0.35) * 5.0;
    gl_FragColor = graded(throughAir(color, vWorld));
    if (part == 6) gl_FragColor.a = 0.16 + grazing * 0.7;
  }
`;
