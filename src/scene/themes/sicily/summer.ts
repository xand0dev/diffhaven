import type { BufferGeometry } from 'three';
import type { Paper } from '../harbour/course.ts';
import { Figure, LIMB, type Wardrobe } from '../harbour/people.ts';
import type { Climate } from '../harbour/varnish.ts';
import { DAYLIGHT } from './daylight.ts';
import { choice, ink } from './palette.ts';

const SKIN = 'vec3(0.42, 0.25, 0.17)';

/** The boat in July: linen with rolled sleeves and a straw hat at the wheel, a flag of three colours at the stern, and no lamp before dusk. */
export const JULY: Climate = {
  air: DAYLIGHT,
  depths: 'mix(uShallow, uDeep, 0.35) * 0.16',
  thrown: 'uLight * uKey.y * vec3(0.2, 0.3, 0.29)',
  lamps: 'min(uLamps, 1.0)',
  hat: 'straw',
  coat: `(vLocal.z > 0.68 ? ${SKIN} : ${ink('linen')} * 0.8)`,
  scarf: `${ink('shutterTeal')} * 0.9`,
  cap: `(vLocal.y > 1.384 && vLocal.y < 1.418 && length(vLocal.xz - vec2(-0.42, 0.362)) < 0.13 ? ${ink('cobalt')} * 0.5 : ${ink('honey')} * (0.74 + 0.2 * sin(length(vLocal.xz - vec2(-0.42, 0.362)) * 700.0 + vLocal.y * 500.0) * smoothstep(0.01, 0.003, pixel)))`,
  boots: `(vLocal.y > 0.66 && vLocal.z > 0.8 ? ${SKIN} : ${ink('wood')} * 0.6)`,
  trousers: `${ink('cobalt')} * 0.55`,
  pennant: `(vPlace.x < 0.34 ? ${ink('shutterGreen')} : vPlace.x < 0.67 ? ${ink('linen')} * 0.9 : ${ink('dome')})`,
};

/** Lanterns of the festa: magenta paper that the sun shines through. */
export const FESTA: Paper = {
  air: DAYLIGHT,
  paper: `mix(${ink('petal')}, ${ink('bloom')}, smoothstep(0.2, 0.75, vUp)) * (shade(vWorld, vNormalW) + uLight * (0.35 + 0.65 * sunAt(vWorld, vNormalW)) + 1.4 * (0.25 + uLamps) * flame) * vBurning`,
  halo: `${ink('bloom')} * (0.35 + 0.65 * min(uLamps, 1.0))`,
};

/** Limbs that only some people have. */
const WORN = { skirt: 6, hat: 7, hair: 8 } as const;

/** Summer clothes: dresses and shirts, straw hats, bare arms. The one who shows the way carries a branch of bougainvillea. */
export const FOLK: Wardrobe = {
  air: DAYLIGHT,
  figure: summery,
  worn: /* glsl */ `
    float worn(float limb, float tint) {
      if (limb > ${WORN.hat - 0.5} && limb < ${WORN.hat + 0.5}) return step(0.5, fract(tint * 7.0));
      return step(fract(tint * 3.0), 0.5);
    }
  `,
  cloth: /* glsl */ `
    ${choice('dressOf', ['lemon', 'sky', 'linen', 'terracotta', 'cobalt', 'sage', 'apricot', 'linen'])}
    ${choice('shirtOf', ['linen', 'sky', 'linen', 'shutterBlue', 'honey', 'linen', 'sage'])}
    ${choice('legsOf', ['ink', 'bleached', 'olive', 'linen', 'ink'])}
    vec3 clothed(float limb, vec3 at, float tint, vec3 light) {
      bool dress = fract(tint * 3.0) < 0.5;
      vec3 skin = mix(vec3(0.6, 0.33, 0.2), vec3(0.33, 0.18, 0.1), fract(tint * 11.0));
      float grey = fract(tint * 19.0);
      vec3 hair = grey > 0.8 ? vec3(0.4) : mix(vec3(0.02, 0.014, 0.01), vec3(0.16, 0.07, 0.03), grey);
      vec3 top = dress ? dressOf(fract(tint * 13.0)) : shirtOf(fract(tint * 17.0));
      // Sailors' stripes, and dots on a dress.
      if (!dress && fract(tint * 23.0) > 0.6) top = mix(top, ${ink('cobalt')} * 0.8, step(0.56, fract(at.y / 0.075)));
      if (dress && fract(tint * 29.0) > 0.5) top = mix(top, ${ink('linen')}, step(length(fract(vec2(atan(at.x, at.z) * 3.0 + floor(at.y / 0.1) * 0.5, at.y / 0.1)) - 0.5), 0.24));
      vec3 color = top;
      if (limb < 0.5) {
        if (at.y > 1.455) color = at.y > 1.655 ? hair : skin;
        else if (!dress && at.y < 0.97) color = legsOf(fract(tint * 31.0)) * 0.9;
        if (at.y > 1.52 && at.y < 1.66 && at.z < -0.01) color = hair;
      } else if (limb < 2.5) {
        color = at.y < 0.09 ? vec3(0.2, 0.11, 0.06) : dress ? skin : legsOf(fract(tint * 31.0)) * 0.9;
      } else if (limb < 4.5) {
        color = at.y < 1.13 ? skin : top;
      } else if (limb > ${WORN.hat - 0.5} && limb < ${WORN.hat + 0.5}) {
        color = at.y > 1.722 && at.y < 1.75 ? (dress ? top : ${ink('ink')}) : ${ink('honey')} * (0.8 + 0.2 * step(0.5, fract(length(at.xz) * 60.0)));
      } else if (limb > ${WORN.hair - 0.5}) {
        color = hair;
      }
      return color * light;
    }
  `,
  carried: `mix(${ink('bloom')}, ${ink('petal')}, step(0.5, noise2(vAt.xy * 60.0))) * (vAt.y < 0.74 ? 0.0 : 1.0) * light + (vAt.y < 0.74 ? ${ink('leaf')} * light : vec3(0.0))`,
};

function summery(): BufferGeometry {
  const { body, leftLeg, rightLeg, leftArm, rightArm, lantern } = LIMB;
  const figure = new Figure(true)
    .piece(0, 0, 0.8, 0.98, [0.155, 0.11], [0.165, 0.115], body, 12)
    .piece(0, 0, 0.98, 1.18, [0.16, 0.11], [0.148, 0.102], body, 12)
    .piece(0, 0, 1.18, 1.39, [0.148, 0.102], [0.2, 0.112], body, 12)
    .piece(0, 0, 1.39, 1.46, [0.2, 0.112], [0.062, 0.058], body, 12)
    .piece(0, 0.012, 1.46, 1.53, [0.048, 0.052], [0.052, 0.06], body, 10)
    .piece(0, 0.018, 1.51, 1.58, [0.05, 0.062], [0.078, 0.092], body, 12)
    .piece(0, 0.016, 1.58, 1.66, [0.078, 0.092], [0.083, 0.1], body, 12)
    .piece(0, 0.004, 1.64, 1.71, [0.09, 0.106], [0.084, 0.1], body, 12)
    .piece(0, 0, 1.71, 1.745, [0.084, 0.1], [0.064, 0.077], body, 12)
    .piece(0, 0, 1.745, 1.768, [0.064, 0.077], [0.034, 0.042], body, 12)
    .piece(0, 0, 1.768, 1.776, [0.034, 0.042], [0.0, 0.0], body, 12)
    .piece(0, 0.01, 0.52, 0.8, [0.25, 0.29], [0.19, 0.17], WORN.skirt, 14)
    .piece(0, 0.005, 0.8, 1.0, [0.19, 0.17], [0.163, 0.116], WORN.skirt, 14)
    .piece(0, 0.005, 1.7, 1.715, [0.2, 0.21], [0.19, 0.2], WORN.hat, 16)
    .piece(0, 0, 1.712, 1.79, [0.1, 0.112], [0.09, 0.1], WORN.hat, 12)
    .piece(0, 0, 1.79, 1.82, [0.09, 0.1], [0.04, 0.05], WORN.hat, 12)
    .piece(0, -0.062, 1.42, 1.67, [0.07, 0.03], [0.086, 0.052], WORN.hair, 10);
  for (const [side, leg, arm] of [[1, leftLeg, leftArm], [-1, rightLeg, rightArm]] as const) {
    figure.piece(side * 0.085, 0, 0.07, 0.46, [0.042, 0.046], [0.056, 0.06], leg).piece(side * 0.085, 0, 0.46, 0.86, [0.056, 0.06], [0.08, 0.088], leg);
    figure.piece(side * 0.085, 0.04, 0, 0.085, [0.05, 0.115], [0.042, 0.07], leg);
    figure.piece(side * 0.222, 0, 1.1, 1.38, [0.052, 0.054], [0.05, 0.058], arm).piece(side * 0.226, 0.005, 0.82, 1.13, [0.029, 0.031], [0.037, 0.04], arm);
    figure.piece(side * 0.214, 0, 1.38, 1.42, [0.054, 0.058], [0.04, 0.046], arm).piece(side * 0.2, 0, 1.42, 1.44, [0.04, 0.046], [0.0, 0.0], arm);
    figure.piece(side * 0.226, 0.008, 0.74, 0.83, [0.03, 0.036], [0.028, 0.032], arm);
  }
  figure.piece(-0.226, 0.03, 0.56, 0.76, [0.012, 0.012], [0.03, 0.03], lantern, 6);
  for (const [x, y, z, r] of [[0, 0.76, 0.05, 0.08], [0.05, 0.86, 0.09, 0.075], [-0.05, 0.84, 0.02, 0.07], [0.01, 0.94, 0.07, 0.06]] as const) {
    figure.piece(-0.226 + x, z, y - r, y, [r * 0.6, r * 0.6], [r, r], lantern, 7).piece(-0.226 + x, z, y, y + r, [r, r], [r * 0.5, r * 0.5], lantern, 7);
  }
  return figure.build();
}
