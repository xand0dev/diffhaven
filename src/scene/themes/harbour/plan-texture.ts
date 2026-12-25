import { DataTexture, NearestFilter, RGBAFormat, UnsignedByteType, Vector4 } from 'three';
import type { BuildingKind, CityLayout } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import type { Spot } from './lamps.ts';

const PLAN_HEIGHT = 60;
const MARGIN = 24;
/** A reflected lamp is a soft spot, wide enough for a ray that takes long steps. */
const LAMP_REACH = 1.7;

const LIT_SHARE: Readonly<Record<BuildingKind, number>> = {
  tower: 0.3,
  library: 0.4,
  workshop: 0.45,
  warehouse: 0.1,
  group: 0.26,
};

/** Draws the city plan once into a small texture that reflections can walk over. `reach` is the radius of the light of a lamp. */
export function drawPlan(layout: CityLayout, lamps: readonly Spot[], reach = LAMP_REACH): { texture: DataTexture; rect: Vector4 } {
  const { bounds } = layout;
  const width = bounds.maxX - bounds.minX + 2 * MARGIN;
  const depth = bounds.maxZ - bounds.minZ + 2 * MARGIN;
  const size = Math.max(width, depth) > 700 ? 2048 : 1024;
  const data = new Uint8Array(size * size * 4);
  const [left, top] = [bounds.minX - MARGIN, bounds.minZ - MARGIN];
  const column = (x: number) => Math.min(size - 1, Math.max(0, Math.round(((x - left) / width) * size)));
  const row = (z: number) => Math.min(size - 1, Math.max(0, Math.round(((z - top) / depth) * size)));

  const fill = (minX: number, maxX: number, minZ: number, maxZ: number, paint: (index: number) => void) => {
    for (let r = row(minZ); r <= row(maxZ); r++) {
      for (let c = column(minX); c <= column(maxX); c++) paint((r * size + c) * 4);
    }
  };
  for (const { land: rect } of layout.islands) {
    fill(rect.minX, rect.maxX, rect.minZ, rect.maxZ, (i) => (data[i] = (QUAY_Y / PLAN_HEIGHT) * 255));
  }
  for (const { a, b, axis, width: deck } of layout.bridges) {
    const half = deck / 2;
    const [x, z] = axis === 'x' ? [0, half] : [half, 0];
    fill(a.x - x, b.x + x, a.z - z, b.z + z, (i) => (data[i] = ((QUAY_Y + 1.6) / PLAN_HEIGHT) * 255));
  }
  for (const parcel of layout.parcels) {
    const [w, d] = [parcel.width / 2, parcel.depth / 2];
    fill(parcel.x - w, parcel.x + w, parcel.z - d, parcel.z + d, (i) => {
      data[i] = ((QUAY_Y + parcel.height) / PLAN_HEIGHT) * 255;
      data[i + 1] = LIT_SHARE[parcel.kind] * 255;
      data[i + 3] = parcel.seed * 255;
    });
  }
  for (const lamp of lamps) {
    for (let r = row(lamp.z - reach); r <= row(lamp.z + reach); r++) {
      for (let c = column(lamp.x - reach); c <= column(lamp.x + reach); c++) {
        const away = Math.hypot(left + (c / size) * width - lamp.x, top + (r / size) * depth - lamp.z) / reach;
        const i = (r * size + c) * 4 + 2;
        data[i] = Math.max(data[i] ?? 0, 255 * Math.max(0, 1 - away) ** 1.5);
      }
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.needsUpdate = true;
  return { texture, rect: new Vector4(left, top, 1 / width, 1 / depth) };
}
