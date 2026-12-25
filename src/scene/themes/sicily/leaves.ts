import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { createRandom } from '../../../domain/random.ts';

const CELL = 512;
const [COLUMNS, ROWS] = [4, 2];

/** Twigs that all plants are made of, one in each cell of the picture. */
export const TWIG = { broad: 0, narrow: 1, needles: 2, scales: 3, bracts: 4, flowers: 5, frond: 6, vine: 7 } as const;
export type Twig = (typeof TWIG)[keyof typeof TWIG];

/** A place in a cell, from 0 to 1 on both axes with `v` upwards, as texture coordinates. */
export function inTwig(twig: Twig, u: number, v: number): [number, number] {
  const [column, row] = [twig % COLUMNS, Math.floor(twig / COLUMNS)];
  const inset = 0.012;
  return [(column + inset + u * (1 - 2 * inset)) / COLUMNS, 1 - (row + 1 - inset - v * (1 - 2 * inset)) / ROWS];
}

type Pen = OffscreenCanvasRenderingContext2D;
type Random = () => number;

/** Red holds how bright a point is, green whether it belongs to a flower, blue a number for the leaf. */
const paint = (bright: number, flower: number, pick: number): string => `rgb(${Math.round(bright * 255)}, ${Math.round(flower * 255)}, ${Math.round(pick * 255)})`;

/** One pointed leaf from its stalk outwards, with a darker half and a pale rib. */
function leaf(pen: Pen, x: number, y: number, angle: number, length: number, width: number, bright: number, pick: number): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  for (const [side, tone] of [[1, bright], [-1, bright * 0.74]] as const) {
    pen.fillStyle = paint(tone, 0, pick);
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.bezierCurveTo(length * 0.28, side * width * 0.72, length * 0.7, side * width * 0.56, length, 0);
    pen.lineTo(0, 0);
    pen.fill();
  }
  pen.strokeStyle = paint(Math.min(1, bright * 1.3), 0, pick);
  pen.lineWidth = Math.max(1.2, width * 0.07);
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(length * 0.93, 0);
  pen.stroke();
  pen.restore();
}

/** A rounded petal with a tip and fine veins. */
function petal(pen: Pen, x: number, y: number, angle: number, length: number, width: number, bright: number, pick: number, tip: number): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.fillStyle = paint(bright, 1, pick);
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(length * 0.1, width * 0.75, length * 0.72, width * 0.66, length, width * tip);
  pen.bezierCurveTo(length * 0.98, 0, length * 0.98, 0, length, -width * tip);
  pen.bezierCurveTo(length * 0.72, -width * 0.66, length * 0.1, -width * 0.75, 0, 0);
  pen.fill();
  pen.strokeStyle = paint(bright * 0.7, 1, pick);
  pen.lineWidth = 1.6;
  for (const bend of [-0.42, 0, 0.42]) {
    pen.beginPath();
    pen.moveTo(length * 0.08, 0);
    pen.quadraticCurveTo(length * 0.5, bend * width, length * 0.88, bend * width * 0.5);
    pen.stroke();
  }
  pen.restore();
}

/** Leaves on a bough that goes from the foot of the cell to its head. */
function bough(pen: Pen, random: Random, count: number, length: number, width: number, spread: number): void {
  const middle = CELL / 2;
  pen.strokeStyle = paint(0.24, 0, 0.5);
  for (let i = 0; i < 5; i++) {
    pen.lineWidth = 7 - i;
    pen.beginPath();
    pen.moveTo(middle, CELL * 0.94);
    pen.quadraticCurveTo(middle + (i - 2) * 24, CELL * 0.6, middle + (i - 2) * 92, CELL * (0.22 + 0.06 * Math.abs(i - 2)));
    pen.stroke();
  }
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const [r, angle] = [Math.sqrt(t) * CELL * 0.33, i * 2.39996];
    const [x, y] = [middle + Math.cos(angle) * r, middle + Math.sin(angle) * r * 0.96];
    const out = Math.atan2(y - CELL * 0.72, x - middle) + (random() - 0.5) * spread;
    const long = length * (0.72 + 0.5 * random());
    leaf(pen, x, y, out, Math.min(long, room(x, y, out)), width * (0.8 + 0.4 * random()), 0.42 + 0.5 * random() * (0.6 + 0.4 * t), random());
  }
}

/** Pixels from a place to the edge of the cell in a direction, so that nothing is cut. */
function room(x: number, y: number, angle: number): number {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const along = (at: number, way: number) => (Math.abs(way) < 1e-3 ? CELL : ((way > 0 ? CELL - 10 : 10) - at) / way);
  return Math.max(12, Math.min(along(x, dx), along(y, dy)));
}

const DRAW: readonly ((pen: Pen, random: Random) => void)[] = [
  (pen, random) => bough(pen, random, 46, 128, 52, 1.5),
  (pen, random) => bough(pen, random, 92, 118, 17, 1.2),
  // Tufts of needles at the ends of twigs.
  (pen, random) => {
    for (let tuft = 0; tuft < 15; tuft++) {
      const [r, angle] = [Math.sqrt((tuft + 0.4) / 15) * CELL * 0.33, tuft * 2.39996];
      const [x, y] = [CELL / 2 + Math.cos(angle) * r, CELL / 2 + Math.sin(angle) * r];
      const bright = 0.4 + 0.45 * random();
      for (let i = 0; i < 52; i++) {
        const way = -Math.PI / 2 + (random() - 0.5) * 4.6;
        const long = Math.min(50 + 52 * random(), room(x, y, way));
        pen.strokeStyle = paint(bright * (0.62 + 0.55 * random()), 0, random());
        pen.lineWidth = 3 + random() * 1.8;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + Math.cos(way) * long, y + Math.sin(way) * long);
        pen.stroke();
      }
    }
  },
  // Flames of small scales that point upwards.
  (pen, random) => {
    for (let i = 0; i < 620; i++) {
      const t = i / 620;
      const y = 26 + (CELL - 60) * (1 - t);
      const wide = CELL * 0.4 * Math.sin(Math.PI * Math.min(1, 0.12 + (y / CELL) * 0.86)) ** 0.7;
      const x = CELL / 2 + (random() * 2 - 1) * wide;
      const way = -Math.PI / 2 + ((x - CELL / 2) / CELL) * 1.5 + (random() - 0.5) * 0.7;
      leaf(pen, x, y + 26, way, Math.min(34 + 26 * random(), room(x, y + 26, way)), 15 + 7 * random(), 0.34 + 0.56 * random(), random());
    }
  },
  // Bougainvillea: three papery bracts around a tiny cream flower, over a few leaves.
  (pen, random) => {
    bough(pen, random, 15, 92, 46, 2);
    for (let i = 0; i < 40; i++) {
      const [r, angle] = [Math.sqrt((i + 0.3) / 40) * CELL * 0.38, i * 2.39996 + 0.7];
      const [x, y] = [CELL / 2 + Math.cos(angle) * r, CELL / 2 + Math.sin(angle) * r];
      const [turn, pick] = [random() * 6.283, random()];
      const long = 36 + 16 * random();
      for (let k = 0; k < 3; k++) petal(pen, x, y, turn + (k * 2 * Math.PI) / 3 + (random() - 0.5) * 0.3, long, long * 1.05, 0.55 + 0.42 * random(), pick, 0.05);
      pen.fillStyle = paint(1, 0.45, pick);
      pen.beginPath();
      pen.arc(x, y, 4.5, 0, 7);
      pen.fill();
    }
  },
  // Five round petals, for oleanders and for pots on balconies.
  (pen, random) => {
    bough(pen, random, 30, 96, 26, 2);
    for (let i = 0; i < 27; i++) {
      const [r, angle] = [Math.sqrt((i + 0.3) / 27) * CELL * 0.36, i * 2.39996 + 1.3];
      const [x, y] = [CELL / 2 + Math.cos(angle) * r, CELL / 2 + Math.sin(angle) * r];
      const [turn, pick] = [random() * 6.283, random()];
      const long = 25 + 9 * random();
      for (let k = 0; k < 5; k++) petal(pen, x, y, turn + (k * 2 * Math.PI) / 5, long, long * 0.86, 0.68 + 0.32 * random(), pick, 0.22);
      pen.fillStyle = paint(0.62, 0.7, pick);
      pen.beginPath();
      pen.arc(x, y, 5, 0, 7);
      pen.fill();
    }
  },
  // Half of a palm frond: the rib runs up the left edge, the leaflets point out and forward.
  (pen, random) => {
    for (let i = 0; i < 27; i++) {
      const y = CELL - 4 - (i / 27) * (CELL * 0.86);
      const way = -0.62 + (random() - 0.5) * 0.12;
      const long = Math.min(CELL * (0.93 + 0.14 * random()), room(2, y, way));
      leaf(pen, 0, y, way, long, 25, 0.44 + 0.46 * random(), random());
    }
    pen.fillStyle = paint(0.78, 0, 0.4);
    pen.fillRect(0, 0, 13, CELL);
  },
  // Lobed leaves that hang from their stalks.
  (pen, random) => {
    for (let i = 0; i < 44; i++) {
      const [r, angle] = [Math.sqrt((i + 0.4) / 44) * CELL * 0.4, i * 2.39996 + 0.3];
      const [x, y] = [CELL / 2 + Math.cos(angle) * r, CELL * 0.47 + Math.sin(angle) * r];
      const [bright, pick, size] = [0.36 + 0.58 * random(), random(), 40 + 16 * random()];
      const hang = Math.PI / 2 + (random() - 0.5) * 0.9;
      for (const [turn, share] of [[-1.25, 0.72], [1.25, 0.72], [-0.6, 0.92], [0.6, 0.92], [0, 1]] as const) {
        leaf(pen, x, y, hang + turn, Math.min(size * share, room(x, y, hang + turn)), size * 0.62, bright * (0.9 + 0.2 * random()), pick);
      }
    }
  },
];

/** Draws every twig once. The colours are premultiplied: divide by alpha. */
export function drawLeaves(): CanvasTexture<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(CELL * COLUMNS, CELL * ROWS);
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.lineCap = 'round';
    DRAW.forEach((draw, i) => {
      pen.save();
      pen.translate((i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL);
      pen.beginPath();
      pen.rect(0, 0, CELL, CELL);
      pen.clip();
      draw(pen, createRandom(0x5eed + i * 7919));
      pen.restore();
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}

/** `vec4 twigAt(vec2 uv)`: brightness, flower, a number for the leaf, and how much of the pixel is covered. */
export const TWIGS = /* glsl */ `
  uniform sampler2D uLeaves;
  vec4 twigAt(vec2 uv) {
    vec4 seen = texture2D(uLeaves, uv);
    vec2 wide = fwidth(uv) * vec2(${(CELL * COLUMNS).toFixed(1)}, ${(CELL * ROWS).toFixed(1)});
    // Small pictures of leaves have more holes than leaves; far crowns must not thin out.
    float cover = seen.a * (1.0 + 0.34 * max(log2(max(max(wide.x, wide.y), 1.0)), 0.0));
    return vec4(seen.rgb / max(seen.a, 0.02), cover);
  }
`;
