import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat, Vector4 } from 'three';
import type { CityLayout, Rect } from '../../../domain/types.ts';
import { lighthouseOf } from '../../../layout/waterway.ts';

const SIDE = 384;
/** Metres of water around the city that the picture holds. */
const MARGIN = 70;
const CHAMFER = 3.4;
const ROCK = 7.4;

/** Metres to the wall of a quay, below zero on land. */
function toQuay({ minX, maxX, minZ, maxZ }: Rect, x: number, z: number): number {
  const dx = Math.abs(x - (minX + maxX) / 2) - (maxX - minX) / 2;
  const dz = Math.abs(z - (minZ + maxZ) / 2) - (maxZ - minZ) / 2;
  // Off a corner it is as far as the corner, everywhere else as far as the nearer wall.
  const box = dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz);
  return Math.max(box, (dx + dz + CHAMFER) * Math.SQRT1_2);
}

/** A picture of the distance to the nearest shore. The depth of the water follows from it. */
export function measureShoals(layout: CityLayout): { readonly texture: DataTexture; readonly rect: Vector4 } {
  const { bounds, islands } = layout;
  const [left, top] = [bounds.minX - MARGIN, bounds.minZ - MARGIN];
  const [width, depth] = [bounds.maxX - bounds.minX + 2 * MARGIN, bounds.maxZ - bounds.minZ + 2 * MARGIN];
  const light = lighthouseOf(layout);
  const data = new Uint16Array(SIDE * SIDE);
  for (let r = 0; r < SIDE; r++) {
    const z = top + ((r + 0.5) / SIDE) * depth;
    for (let c = 0; c < SIDE; c++) {
      const x = left + ((c + 0.5) / SIDE) * width;
      let away = Math.hypot(x - light.x, z - light.z) - ROCK;
      for (const { rect } of islands) away = Math.min(away, toQuay(rect, x, z));
      data[r * SIDE + c] = DataUtils.toHalfFloat(away);
    }
  }
  const texture = new DataTexture(data, SIDE, SIDE, RedFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, rect: new Vector4(left, top, 1 / width, 1 / depth) };
}

/** `shoreAt(place)`: metres to the nearest wall; `bedAt(place, shore)`: metres of water there. */
export const SHOALS = /* glsl */ `
  uniform sampler2D uShoals;
  uniform vec4 uShoalsRect;
  float shoreAt(vec2 place) {
    vec2 uv = (place - uShoalsRect.xy) * uShoalsRect.zw;
    vec2 held = clamp(uv, 0.002, 0.998);
    return textureLod(uShoals, held, 0.0).r + length((uv - held) / uShoalsRect.zw);
  }
  float bedAt(vec2 place, float shore) {
    float out2 = max(shore, 0.0);
    float banks = (noise2(place * 0.031 + 3.0) - 0.5) * 1.5 + (noise2(place * 0.12) - 0.5) * 0.4;
    return 1.5 + out2 * 0.05 + out2 * out2 * 0.0015 + banks * min(out2 * 0.09, 1.0);
  }
`;
