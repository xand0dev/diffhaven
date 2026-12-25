import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { createRandom } from '../../../domain/random.ts';
import { headingAlong, pointAlong, type Route } from '../../../layout/route.ts';
import { ribbon, type Thread } from '../harbour/thread.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { ink } from './palette.ts';

/** Metres behind the head of the path in which thrown petals are still in the air. */
const FALL = 3.4;
const [EACH_METRE, MOST] = [7, 1400];

/**
 * The path to the next door is an infiorata: a carpet of petals, as the people of Noto lay it in their street every May.
 * Whoever leads the way throws the petals, and the carpet closes behind them.
 */
export function createInfiorata(shared: SunUniforms, pixels: { value: number }): Thread {
  const root = new Group();
  const uniforms = { ...shared, uPixels: pixels, uLit: { value: 0 } };
  const carpet = new ShaderMaterial({
    uniforms, side: DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: /* glsl */ `
      uniform float uPixels;
      attribute vec2 aSide;
      attribute vec2 aAlong;
      varying vec3 vWorld;
      varying vec2 vAt;
      varying float vHalf;
      void main() {
        float metre = length((viewMatrix * vec4(position, 1.0)).xyz) / uPixels;
        // Seen from high above the carpet keeps a readable width.
        vHalf = max(0.62, 2.6 * metre);
        vWorld = position + vec3(aSide.x, 0.0, aSide.y) * aAlong.y * (vHalf + 0.16);
        vAt = vec2(aAlong.x, aAlong.y * (vHalf + 0.16));
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${DAYLIGHT}
      uniform float uLit;
      varying vec3 vWorld;
      varying vec2 vAt;
      varying float vHalf;

      /** Which flowers were taken for a place: bright petals for the drawing, white ones for its lines, dark ones for the ground. */
      vec3 drawing(vec2 at, float pick) {
        vec2 star = vec2(mod(at.x, 2.1) - 1.05, at.y);
        float r = length(star);
        float leaves = 0.3 + 0.13 * cos(atan(star.y, star.x) * 8.0);
        float wave = abs(at.y) - 0.4 - 0.07 * cos(at.x * 2.99199);
        vec3 color = mix(${ink('bloom')}, ${ink('bloom')} * 0.62, pick);
        color = mix(color, mix(${ink('petal')}, vec3(1.0, 0.45, 0.72), pick * 0.6), step(r, leaves));
        color = mix(color, ${ink('linen')}, max(step(abs(wave), 0.028), step(r, 0.1)));
        return color;
      }

      void main() {
        float behind = uLit - vAt.x;
        if (behind < 0.0) discard;
        float pixel = length(fwidth(vWorld)) * 0.6;
        float edge = vHalf - abs(vAt.y);
        // The carpet frays: single petals lie outside of it, and at its head it is not yet closed.
        float dense = smoothstep(-0.16, 0.1, edge) * smoothstep(0.0, ${FALL.toFixed(1)}, behind);
        float fine = smoothstep(0.03, 0.012, pixel);
        vec3 far = drawing(vAt * 0.62 / vHalf, 0.45);
        float cover = smoothstep(-pixel, pixel, edge) * smoothstep(0.0, ${FALL.toFixed(1)}, behind);
        vec3 color = far * 0.86;
        if (fine > 0.0) {
          const float SIZE = 0.068;
          vec2 home = floor(vAt / SIZE);
          float top = 0.0;
          vec3 petals = far * 0.5;
          float laid = smoothstep(0.5, 1.0, dense);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 cell = home + vec2(float(i), float(j));
            float turn = hash1(cell);
            if (turn <= top || hash1(cell + 37.2) > dense * 1.1) continue;
            vec2 middle = (cell + 0.5 + (vec2(hash1(cell + 3.1), hash1(cell + 7.7)) - 0.5) * 0.95) * SIZE;
            vec2 off = vAt - middle;
            float angle = turn * 43.0;
            off = vec2(cos(angle) * off.x + sin(angle) * off.y, cos(angle) * off.y - sin(angle) * off.x) / SIZE;
            float r = length(vec2(off.x, off.y * (1.25 + 0.5 * off.x))) / 0.74;
            if (r > 1.0) continue;
            top = turn;
            petals = drawing(middle, hash1(cell + 11.9)) * (0.66 + 0.4 * (1.0 - r * r) + 0.16 * off.x) * (0.86 + 0.24 * turn);
            laid = 1.0;
          }
          color = mix(color, petals, fine);
          cover = mix(cover, laid * step(0.001, dense), fine);
        }
        if (cover < 0.01) discard;
        const vec3 UP = vec3(0.0, 1.0, 0.0);
        // Also in the shade the path must be found.
        vec3 lit = color * (lightAt(vWorld, UP) + 0.1);
        gl_FragColor = vec4(graded(throughAir(lit, vWorld)).rgb, cover);
      }
    `,
  });
  const air = new ShaderMaterial({
    uniforms, side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uLit;
      uniform float uTime;
      attribute vec3 aCard;
      attribute vec4 aThrown;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vPick;
      void main() {
        float t = (uLit - aThrown.x) / ${FALL.toFixed(1)};
        float gone = step(0.0, t) * step(t, 1.0);
        float turn = aThrown.w * 40.0 + t * (6.0 + 9.0 * aThrown.w);
        vec3 card = aCard * gone;
        card.yz = vec2(cos(turn) * card.y - sin(turn) * card.z, sin(turn) * card.y + cos(turn) * card.z);
        card.xz = vec2(cos(turn * 0.6) * card.x - sin(turn * 0.6) * card.z, sin(turn * 0.6) * card.x + cos(turn * 0.6) * card.z);
        // Thrown up from the hand, they spread and sink.
        float high = 1.15 + 1.1 * aThrown.z * sin(min(t * 2.2, 1.0) * 1.5708);
        vec3 at = position + vec3(aThrown.y * cos(aThrown.w * 90.0), 0.0, aThrown.y * sin(aThrown.w * 90.0)) * sqrt(max(t, 0.0));
        at.y += mix(high, 0.12, t * t * (2.0 - t));
        at.x += 0.1 * sin(t * 11.0 + aThrown.w * 60.0);
        vWorld = at + card;
        vNormalW = normalize(vec3(sin(turn * 0.6) * sin(turn), cos(turn), 0.3));
        vPick = fract(aThrown.w * 17.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${DAYLIGHT}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vPick;
      void main() {
        vec3 color = mix(${ink('bloom')}, ${ink('petal')}, vPick);
        // The sun shines on them and through them.
        vec3 light = shade(vWorld, vNormalW) + uLight * (0.35 + 0.5 * abs(dot(normalize(vNormalW), uKey))) * sunlit(vWorld, uKey);
        gl_FragColor = graded(throughAir(color * light, vWorld));
      }
    `,
  });
  let current: Route | null = null;
  let laid: BufferGeometry[] = [];
  const clear = () => {
    root.clear();
    for (const geometry of laid) geometry.dispose();
    laid = [];
    current = null;
  };

  return {
    object: root,
    set(thread) {
      if (!thread) {
        if (current) clear();
        return;
      }
      if (thread.route !== current) {
        clear();
        current = thread.route;
        laid = [ribbon(thread.route), petalsOver(thread.route)];
        for (const [i, material] of [carpet, air].entries()) {
          const mesh = new Mesh(laid[i], material);
          mesh.frustumCulled = false;
          mesh.renderOrder = 2 - i;
          root.add(mesh);
        }
      }
      uniforms.uLit.value = thread.lit;
    },
    dispose() {
      clear();
      root.removeFromParent();
      for (const material of [carpet, air]) material.dispose();
    },
  };
}

/** Petals waiting for their turn along the way. */
function petalsOver(route: Route): BufferGeometry {
  const random = createRandom(Math.round(route.length * 97));
  const count = Math.min(MOST, Math.round(route.length * EACH_METRE));
  const [feet, cards, thrown]: [number[], number[], number[]] = [[], [], []];
  const point = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < count; i++) {
    const at = ((i + random()) / count) * route.length;
    pointAlong(route, at, point);
    // From the right hand of the one who leads.
    const way = headingAlong(route, at);
    const [x, z] = [point.x - Math.cos(way) * 0.25, point.z + Math.sin(way) * 0.25];
    const [w, h] = [0.028 + 0.014 * random(), 0.036 + 0.016 * random()];
    const traits = [at, 0.15 + 0.75 * random(), random(), random()];
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      feet.push(x, point.y, z);
      // Bent like the bowl of a spoon.
      cards.push(u * w, v * h, u * v > 0 ? 0.012 : -0.004);
      thrown.push(...traits);
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [['position', feet, 3], ['aCard', cards, 3], ['aThrown', thrown, 4]] as const) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  return geometry;
}
