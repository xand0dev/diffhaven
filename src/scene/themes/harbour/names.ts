import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Vector4 } from 'three';
import type { Parcel } from '../../../domain/types.ts';

const [WIDTH, HEIGHT] = [2048, 2048];
/** One name plate. Large cities get smaller plates, so that every building can have one. */
const PLATES = [{ width: 256, height: 32 }, { width: 170, height: 21 }] as const;

export interface Names {
  readonly texture: CanvasTexture<OffscreenCanvas>;
  /** Height of the whole picture as a share of its width. */
  readonly aspect: number;
  /** Offset and size of the plate in the texture; no size means no plate. */
  readonly place: (parcel: Parcel) => Vector4;
}

/** What is written over a door: the name of the file, or of the folder behind many doors. */
export const plateText = (parcel: Parcel): string => parcel.label.slice(parcel.label.lastIndexOf('/') + 1);

const FACE = '500 1em "Familjen Grotesk Variable", system-ui, sans-serif';

/** Real names on real doors, set once into a single picture. `face` is a CSS font whose size is `1em`. */
export function drawNames(parcels: readonly Parcel[], face = FACE): Names {
  const plate = parcels.length <= (WIDTH / PLATES[0].width) * (HEIGHT / PLATES[0].height) ? PLATES[0] : PLATES[1];
  const columns = Math.floor(WIDTH / plate.width);
  const rows = Math.min(Math.floor(HEIGHT / plate.height), Math.ceil(parcels.length / columns));
  const height = Math.max(plate.height, 2 ** Math.ceil(Math.log2(rows * plate.height)));
  const canvas = new OffscreenCanvas(WIDTH, height);
  const pen = canvas.getContext('2d');
  const places = new Map<number, Vector4>();
  if (pen) {
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, WIDTH, height);
    pen.fillStyle = '#fff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    parcels.slice(0, columns * rows).forEach((parcel, i) => {
      const [x, y] = [(i % columns) * plate.width, Math.floor(i / columns) * plate.height];
      pen.font = face.replace('1em', `${plate.height * 0.74}px`);
      pen.fillText(plateText(parcel), x + plate.width / 2, y + plate.height * 0.53, plate.width - 8);
      places.set(parcel.index, new Vector4(x / WIDTH, 1 - (y + plate.height) / height, plate.width / WIDTH, plate.height / height));
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  const none = new Vector4();
  return { texture, aspect: height / WIDTH, place: ({ index }) => places.get(index) ?? none };
}
