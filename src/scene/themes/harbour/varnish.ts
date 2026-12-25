import { ink } from './palette.ts';
import { MADE_OF, type Hat } from './runabout.ts';
import { AIR } from './shading.ts';

/** What the climate changes on board. Everything is a piece of GLSL. */
export interface Climate {
  readonly air: string;
  /** Light that comes up from the water below the horizon, and what lit water throws on the sides. */
  readonly depths: string;
  readonly thrown: string;
  /** How bright the lamps of the boat burn, 0 to 1. */
  readonly lamps: string;
  /** What the person at the wheel wears. */
  readonly hat: Hat;
  readonly coat: string;
  readonly scarf: string;
  readonly cap: string;
  readonly boots: string;
  readonly trousers: string;
  /** The pennant: `vPlace.x` runs away from the staff, `vPlace.y` down. */
  readonly pennant: string;
}

export const NORTH: Climate = {
  air: AIR,
  depths: `${ink('deepWater')} * 0.35`,
  thrown: 'vec3(0.02, 0.24, 0.27) * exp(-max(vLocal.z + 3.9, 0.0) * 1.3) * uBoat.w',
  lamps: '1.0',
  hat: 'cap',
  coat: 'vec3(0.036, 0.055, 0.08)',
  scarf: 'vec3(0.42, 0.06, 0.035)',
  cap: 'vec3(0.07, 0.15, 0.16) * (0.55 + 0.45 * abs(sin(atan(vLocal.x + 0.42, vLocal.z - 0.36) * 26.0)))',
  boots: 'vec3(0.05, 0.028, 0.018)',
  trousers: 'vec3(0.09, 0.082, 0.07)',
  pennant: 'mix(vec3(0.5, 0.05, 0.03), vec3(0.7, 0.64, 0.54), smoothstep(0.17, 0.15, abs(vPlace.y - 0.5)))',
};

/** What the harbour looks like from the boat, in every direction. Below the horizon lies water, which mirrors the rest darkly. */
export const aroundIt = (depths: string): string => /* glsl */ `
  uniform samplerCube uAround;
  uniform float uAroundOn;
  vec3 aroundAt(vec3 dir, float blur) {
    float down = smoothstep(0.03, -0.1, dir.y);
    vec3 up = vec3(dir.x, abs(dir.y) + 0.01, dir.z);
    vec3 seen = uAroundOn > 0.5 ? min(textureLod(uAround, up, blur).rgb, vec3(14.0)) : heavens(up);
    return mix(seen, seen * (0.12 + 0.5 * pow(1.0 - abs(dir.y), 4.0)) + ${depths}, down);
  }
`;

export const BOAT_VERTEX = /* glsl */ `
  uniform float uTurn;
  uniform float uTime;
  uniform float uWay;
  attribute float aPart;
  attribute float aOpen;
  attribute vec2 aPlace;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec2 vPlace;
  varying float vOpen;
  flat varying int vPart;
  void main() {
    vec3 p = position;
    vec3 n = normal;
    vPart = int(aPart + 0.5);
    vPlace = aPlace;
    vOpen = aOpen;
    if (vPart == ${MADE_OF.cloth} && aPlace.y >= 0.0) {
      // Pennant and scarf wave, more towards their loose end and in the wind of the ride.
      float along = aPlace.x >= 2.0 ? aPlace.x - 2.0 : aPlace.x;
      float loose = p.z < -3.8 || (aPlace.x >= 2.0 && p.z < 0.3) ? along : 0.0;
      float wave = uTime * (4.0 + uWay * 0.9) - along * 7.5;
      p.x += (sin(wave) * 0.09 + sin(wave * 0.53) * 0.05) * loose;
      p.y += (sin(wave * 0.7 + 1.0) * 0.03 - 0.16 * exp(-uWay * 0.5)) * loose;
      n = normalize(n + vec3(0.0, 0.0, cos(wave) * 0.8 * loose));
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
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const is = (...names: (keyof typeof MADE_OF)[]) => names.map((name) => `vPart == ${MADE_OF[name]}`).join(' || ');

export const boatFragment = ({ air, depths, thrown, lamps, coat, scarf, cap, boots, trousers, pennant }: Climate): string => /* glsl */ `
  ${air}
  ${aroundIt(depths)}
  uniform bool uGlass;
  uniform sampler2D uLettering;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec2 vPlace;
  varying float vOpen;
  flat varying int vPart;

  /** Mahogany: long fibres, dark pores, and a ribbon figure that turns with the light. \`p\` is across and along, in metres; what is finer than a pixel is left out. */
  vec3 mahogany(vec2 p, float board, float turnOfLight, float pixel) {
    p.y += board * 7.3;
    float warp = noise2(p * vec2(3.0, 0.9)) * 0.06;
    float fibre = mix(0.5, noise2(vec2((p.x + warp) * 95.0, p.y * 2.6)), smoothstep(0.012, 0.004, pixel));
    float bands = mix(0.5, noise2(vec2((p.x + warp * 2.0) * 24.0, p.y * 0.8 + 3.0)), smoothstep(0.045, 0.015, pixel));
    float pores = mix(0.1, smoothstep(0.66, 0.9, noise2(vec2(p.x * 230.0, p.y * 11.0))), smoothstep(0.005, 0.0016, pixel));
    float ribbon = sin((p.y * 9.0 + noise2(p * vec2(9.0, 2.0)) * 5.0) + turnOfLight * 5.0) * 0.5 + 0.5;
    vec3 wood = mix(vec3(0.105, 0.024, 0.009), vec3(0.34, 0.098, 0.032), fibre * 0.45 + bands * 0.55);
    wood = mix(wood, vec3(0.5, 0.17, 0.055), ribbon * bands * 0.38);
    wood *= 1.0 - pores * 0.45;
    return wood * (0.78 + 0.44 * board);
  }

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 view = normalize(vWorld - cameraPosition);
    if ((${is('glass', 'cloth')}) && dot(view, normal) > 0.0) normal = -normal;
    float pixel = length(fwidth(vLocal));
    float open = vOpen * vOpen * (3.0 - 2.0 * vOpen);

    vec3 color = vec3(0.0);
    vec3 own = vec3(0.0);
    /** Clear coat over the material, metal under it, and how blurred its reflections are. */
    float coat = 0.0;
    float metal = 0.0;
    float blur = 0.0;
    float turned = dot(view, normalize(vec3(0.3, 0.5, 0.8)));
    float burning = ${lamps};

    if (${is('side')}) {
      // Planks run along the side, so narrow that the seam is only felt.
      float t = vPlace.y * 8.0;
      float seam = smoothstep(0.0, 0.05 + pixel * 6.0, 0.5 - abs(fract(t) - 0.5));
      color = mahogany(vec2(vLocal.y * 0.9, vLocal.z), hash1(vec2(floor(t), 3.0)), turned, pixel) * mix(0.72, 1.0, seam);
      coat = 1.0;
      // Boot stripe above the water, as wide on the flare of the bow as on the upright sides.
      float line = vLocal.y - 0.045 - 0.05 * smoothstep(1.0, 4.0, vLocal.z);
      color = mix(color, ${ink('paper')} * 0.72, smoothstep(pixel, -pixel, abs(line - 0.045) - 0.03 * sqrt(max(1.0 - normal.y * normal.y, 0.0))));
      color = mix(color, vec3(0.012, 0.032, 0.036), smoothstep(pixel, -pixel, line));
    } else if (${is('transom')}) {
      float board = floor(vPlace.y * 7.0);
      float seam = smoothstep(0.0, 0.04 + pixel * 7.0, 0.5 - abs(fract(vPlace.y * 7.0) - 0.5));
      color = mahogany(vec2(vPlace.y, vPlace.x * 0.8), hash1(vec2(board, 9.0)), turned, pixel) * mix(0.72, 1.0, seam);
      coat = 1.0;
      color = mix(color, ${ink('paper')} * 0.72, smoothstep(pixel, -pixel, abs(vPlace.y - 0.09) - 0.03));
      color = mix(color, vec3(0.012, 0.032, 0.036), smoothstep(pixel, -pixel, vPlace.y - 0.045));
      vec2 at = vec2(-vPlace.x / 1.16, (vPlace.y - 0.375) / 0.29) + 0.5;
      float leaf = all(lessThan(abs(at - 0.5), vec2(0.5))) ? texture2D(uLettering, at).a : 0.0;
      color = mix(color, vec3(1.0, 0.68, 0.3), leaf);
      metal = leaf * 0.35;
      own = vec3(1.0, 0.62, 0.24) * leaf * 0.14;
      blur = leaf * 2.5;
    } else if (${is('deck')}) {
      // Book-matched boards with pale seams; a broad covering board follows the edge.
      const float BOARD = 0.078;
      float across = abs(vPlace.x) / BOARD;
      float edge = vPlace.y - 0.13;
      float cut = smoothstep(pixel * 0.6, -pixel * 0.6, abs(edge) - 0.0035);
      float seam = smoothstep(pixel * 0.6, -pixel * 0.6, min(fract(across), 1.0 - fract(across)) * BOARD - 0.0028) * step(0.0, edge) * step(0.6, across);
      float board = edge < 0.0 ? 0.35 : hash1(vec2(floor(across), 1.0));
      color = mahogany(edge < 0.0 ? vec2(vPlace.y, vLocal.z) : vec2(abs(vPlace.x), vLocal.z), board, turned, pixel) * (edge < 0.0 ? 0.72 : 1.0);
      float pale = max(seam, cut) * clamp(0.006 / max(pixel, 0.006), 0.35, 1.0);
      color = mix(color, vec3(0.62, 0.55, 0.42), pale);
      coat = 1.0;
    } else if (${is('trim')}) {
      color = mahogany(vec2(vLocal.y + vLocal.z * 0.6, vLocal.x), 0.3, turned, pixel) * 0.75;
      coat = 1.0;
    } else if (${is('bottom')}) {
      color = vec3(0.012, 0.032, 0.036);
      coat = 0.4;
    } else if (${is('hide', 'ivory')}) {
      // Ivory hide, sewn in pipes; the seams are pulled in.
      bool sewn = ${is('hide')};
      float pipe = vLocal.x / 0.098 + 0.5;
      float valley = 1.0 - pow(abs(sin(pipe * 3.14159265)), 0.5);
      float seen = sewn ? smoothstep(0.06, 0.02, pixel) : 0.0;
      normal = embossed(normal, vWorld, -valley * 0.011 * seen + noise2(vLocal.xz * 240.0 + vLocal.y * 190.0) * 0.0005 * smoothstep(0.004, 0.001, pixel));
      color = vec3(0.74, 0.67, 0.55) * mix(1.0, 0.55, valley * valley * seen);
      coat = 0.35;
      blur = 3.6;
    } else if (${is('chrome')}) {
      color = vec3(0.9, 0.92, 0.94);
      metal = 1.0;
      blur = 0.6;
    } else if (${is('lamp')}) {
      own = mix(${ink('amber')}, ${ink('lamp')}, 0.55) * 7.0 * burning;
      color = vec3(0.6) * (1.0 - burning);
      coat = 1.0 - burning;
    } else if (${is('gauge')}) {
      // White figures on black, lit from behind.
      float r = vPlace.y;
      float dial = floor(vPlace.x);
      float around = fract(vPlace.x / 0.96);
      float ticks = smoothstep(0.35, 0.2, abs(fract(around * 24.0) - 0.5)) * smoothstep(0.72, 0.76, r) * smoothstep(0.94, 0.9, r);
      float needle = smoothstep(0.03, 0.0, abs(around - fract(0.31 + dial * 0.17 + sin(uTime * 0.7 + dial) * 0.012)) * r) * step(r, 0.8);
      own = ${ink('lamp')} * (ticks * 0.9 + 0.035) + vec3(1.0, 0.22, 0.08) * needle * 0.9;
      coat = 0.8;
    } else if (${is('red')}) {
      own = vec3(2.6, 0.06, 0.03) * burning;
      color = vec3(0.36, 0.012, 0.01) * (1.0 - burning);
      coat = 1.0;
    } else if (${is('green')}) {
      own = vec3(0.03, 1.7, 0.5) * burning;
      color = vec3(0.01, 0.24, 0.09) * (1.0 - burning);
      coat = 1.0;
    } else if (${is('coat')}) {
      color = ${coat} * (0.7 + 0.6 * noise2(vec2(vLocal.x + vLocal.z, vLocal.y) * 170.0));
    } else if (${is('skin')}) {
      color = vec3(0.42, 0.25, 0.17);
    } else if (${is('cloth')}) {
      color = vPlace.x >= 2.0 || vPlace.y > 1.5 ? ${scarf} : ${pennant};
    } else if (${is('boot')}) {
      color = ${boots};
      coat = 0.3;
      blur = 3.0;
    } else if (${is('trousers')}) {
      color = ${trousers};
    } else if (${is('knit')}) {
      color = ${cap};
    } else if (${is('rubber')}) {
      color = vec3(0.012);
      coat = 0.2;
      blur = 2.0;
    } else if (${is('floor')}) {
      float seam = smoothstep(pixel, -pixel, abs(fract(vLocal.x / 0.07) - 0.5) * 0.07 - 0.003);
      color = mix(vec3(0.3, 0.2, 0.12) * (0.75 + 0.5 * noise2(vLocal.xz * vec2(60.0, 4.0))), vec3(0.03), seam);
      coat = 0.15;
      blur = 3.0;
    }

    vec3 bounce = reflect(view, normal);
    float facing = clamp(-dot(view, normal), 0.0, 1.0);

    // The lamps of the city, gathered from the whole half of the world in front of the surface.
    vec3 key = uLight * sunAt(vWorld, normal);
    vec3 dome = mix(shade(vWorld, normal) + key, aroundAt(normal, 6.0) * 1.5 + key, 0.62 * uAroundOn);
    // The lantern stands behind the people; a small lamp under the dashboard lights the footwell.
    vec3 footwell = burning * ${ink('lamp')} * 0.42 / (1.0 + 9.0 * dot(vLocal - vec3(0.0, 0.35, 1.0), vLocal - vec3(0.0, 0.35, 1.0))) * step(abs(vLocal.x), 0.93) * smoothstep(0.75, 0.55, vLocal.y) * smoothstep(-1.4, -1.0, vLocal.z) * smoothstep(1.75, 1.6, vLocal.z);
    vec3 toLamp = uBoat.xyz - vWorld;
    float far = dot(toLamp, toLamp);
    vec3 lamp = ${ink('lamp')} * uBoat.w * max(dot(normal, normalize(toLamp)) * 0.85 + 0.15, 0.0) * 1.15 / (0.35 + far * 0.62);
    vec3 light = dome * 1.7 * open + lamp * mix(0.35, 1.0, open) + footwell;
    // Lit water throws moving light on the stern and the sides.
    float sea = exp(-max(vLocal.y, 0.0) * 4.5) * smoothstep(0.3, -0.5, normal.y);
    float web = pow(noise2(vec2(vLocal.z + vLocal.x, vLocal.y * 1.7) * 5.5 + uTime * vec2(0.7, 0.5)), 2.0) * 1.8;
    light += ${thrown} * sea * web;

    color *= light * (1.0 - metal);
    vec3 tint = mix(vec3(1.0), vec3(0.9, 0.92, 0.94), metal);
    if (${is('transom')}) tint = mix(vec3(1.0), vec3(0.95, 0.66, 0.3), metal);
    float sheen = mix(coat * (0.045 + 0.955 * pow(1.0 - facing, 5.0)), 0.88 + 0.12 * pow(1.0 - facing, 5.0), metal);
    // A thin tube turns through half the world within a pixel or two: it shows the average of what it mirrors, not a row of sparks.
    float spread = length(fwidth(bounce));
    blur = max(blur, log2(1.0 + spread * 70.0));
    vec3 mirror = aroundAt(bounce, blur + log2(1.0 + pixel * 6.0));
    // Lamps close by are not in the picture of the surroundings.
    float spark = pow(max(dot(bounce, normalize(toLamp)), 0.0), mix(420.0, 24.0, clamp(blur / 4.0, 0.0, 1.0)));
    mirror += ${ink('lamp')} * spark * uBoat.w * mix(9.0, 0.6, clamp(blur / 4.0, 0.0, 1.0));
    float moon = pow(max(dot(bounce, uKey), 0.0), mix(900.0, 30.0, clamp(blur / 4.0, 0.0, 1.0)));
    mirror += uLight * moon * mix(26.0, 0.8, clamp(blur / 4.0, 0.0, 1.0));
    color += mirror * tint * sheen * mix(0.25, 1.0, open);
    color += own;

    if (uGlass) {
      float edge = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
      gl_FragColor = vec4(throughAir(mirror * 1.0 + vec3(0.004, 0.012, 0.014), vWorld), clamp(edge * 1.3 + 0.06, 0.0, 1.0));
      return;
    }
    gl_FragColor = graded(throughAir(color, vWorld));
  }
`;
