import { Vector3, type PerspectiveCamera } from 'three';
import type { CityLayout, Parcel } from '../domain/types.ts';
import { QUAY_Y } from '../layout/metrics.ts';

interface Tag {
  readonly element: HTMLElement;
  readonly anchor: Vector3;
}

export type SignKind = 'invited' | 'hovered' | 'target';

/** Addresses in the air. DOM text, positioned directly each frame and never through React. */
export class Labels {
  private readonly host: HTMLElement;
  private readonly onPick: (parcel: number) => void;
  private readonly districts: Tag[] = [];
  private readonly signs = new Map<SignKind, Tag & { parcel: number }>();
  private readonly projected = new Vector3();

  constructor(host: HTMLElement, onPick: (parcel: number) => void) {
    this.host = host;
    this.onPick = onPick;
  }

  setCity(layout: CityLayout): void {
    this.clear();
    for (const { rect, label, parcels } of layout.islands) {
      const element = document.createElement('span');
      element.className = 'tag tag--district';
      element.textContent = label === '' ? 'wharf' : label;
      const roof = Math.max(...parcels.map((index) => layout.parcels[index]?.height ?? 0));
      this.host.append(element);
      this.districts.push({
        element,
        anchor: new Vector3((rect.minX + rect.maxX) / 2, QUAY_Y + roof + 5, (rect.minZ + rect.maxZ) / 2),
      });
    }
  }

  /** One sign of each kind at most. The invited one is a button, because it is an offer. */
  sign(kind: SignKind, parcel: Parcel | null): void {
    const known = this.signs.get(kind);
    if (known && known.parcel === parcel?.index) return;
    known?.element.remove();
    this.signs.delete(kind);
    if (!parcel) return;
    const element = document.createElement(kind === 'invited' ? 'button' : 'span');
    element.className = `tag tag--${kind}`;
    const address = document.createElement('span');
    address.className = 'tag__address';
    address.textContent = parcel.label;
    element.append(address);
    if (kind === 'invited') {
      const hint = document.createElement('span');
      hint.className = 'tag__hint';
      hint.textContent = 'Open this building';
      element.append(hint);
      element.addEventListener('click', () => this.onPick(parcel.index));
    } else if (parcel.paths.length > 1) {
      const count = document.createElement('span');
      count.className = 'tag__hint';
      count.textContent = `${parcel.paths.length} files`;
      element.append(count);
    }
    this.host.append(element);
    this.signs.set(kind, {
      element,
      parcel: parcel.index,
      anchor: new Vector3(parcel.x, QUAY_Y + parcel.height + 1.2, parcel.z + (parcel.facing * parcel.depth) / 2),
    });
  }

  update(camera: PerspectiveCamera, width: number, height: number, showDistricts: boolean): void {
    const taken = [...this.signs.values()].map(({ anchor }) => this.projected.copy(anchor).project(camera).clone());
    for (const { element, anchor } of this.districts) {
      const at = this.projected.copy(anchor).project(camera);
      // A district steps back when its name would run into a sign.
      const crowded = taken.some((sign) => Math.abs(sign.x - at.x) * width < 340 && Math.abs(sign.y - at.y) * height < 96);
      const distance = camera.position.distanceTo(anchor);
      const visible = showDistricts && !crowded && distance > 55;
      this.place(element, anchor, camera, width, height, visible ? Math.min(1, (distance - 55) / 40) * 0.85 : 0);
    }
    for (const { element, anchor } of this.signs.values()) this.place(element, anchor, camera, width, height, 1);
  }

  clear(): void {
    for (const { element } of [...this.districts, ...this.signs.values()]) element.remove();
    this.districts.length = 0;
    this.signs.clear();
  }

  private place(element: HTMLElement, anchor: Vector3, camera: PerspectiveCamera, width: number, height: number, opacity: number): void {
    const p = this.projected.copy(anchor).project(camera);
    const ahead = p.z < 1 && Math.abs(p.x) < 0.94 && Math.abs(p.y) < 1.2;
    const shown = ahead && opacity > 0.02;
    element.style.visibility = shown ? 'visible' : 'hidden';
    if (!shown) return;
    element.style.opacity = opacity.toFixed(2);
    const x = ((p.x + 1) / 2) * width;
    const y = ((1 - p.y) / 2) * height;
    element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }
}
