import { Vector3, type PerspectiveCamera } from 'three';
import type { CityLayout, Parcel } from '../domain/types.ts';
import { QUAY_Y } from '../layout/metrics.ts';
import { signposts } from '../layout/signposts.ts';
import type { Emphasis } from './port.ts';

interface Tag {
  readonly element: HTMLElement;
  readonly anchor: Vector3;
}

export type SignKind = 'invited' | 'hovered' | 'target';

/** Pixels at the top that belong to the name of the project, the search and the buttons; on a narrow or upright screen they take two lines. */
const header = (width: number, height: number): number => (width < 900 || width <= height ? 124 : 84);

/** Addresses in the air. DOM text, positioned directly each frame and never through React. */
export class Labels {
  private readonly host: HTMLElement;
  private readonly onPick: (parcel: number) => void;
  private readonly districts: (Tag & { island: number; above: Vector3; before: Vector3 })[] = [];
  private readonly pins: Tag[] = [];
  private readonly signs = new Map<SignKind, Tag & { parcel: number }>();
  private readonly onBoard: () => void;
  private offer: Tag | null = null;
  private readonly projected = new Vector3();

  constructor(host: HTMLElement, onPick: (parcel: number) => void, onBoard: () => void) {
    this.onBoard = onBoard;
    this.host = host;
    this.onPick = onPick;
  }

  setCity(layout: CityLayout): void {
    this.clear();
    const named = signposts(layout);
    for (const { index: island, rect, label, parcels } of [...layout.islands].sort((a, b) => b.parcels.length - a.parcels.length)) {
      if (named.get(label) !== island) continue;
      const element = document.createElement('span');
      element.className = 'tag tag--district';
      element.textContent = label === '' ? 'wharf' : label;
      const roof = Math.max(...parcels.map((index) => layout.parcels[index]?.height ?? 0));
      this.host.append(element);
      this.districts.push({
        element,
        island,
        anchor: new Vector3(),
        above: new Vector3((rect.minX + rect.maxX) / 2, QUAY_Y + roof + 5, (rect.minZ + rect.maxZ) / 2),
        before: new Vector3((rect.minX + rect.maxX) / 2, 0, rect.maxZ + 6),
      });
    }
    this.answer(null, layout.parcels);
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

  /** Numbers over the stops of a route, a mark over what should be looked at, and a few words under the names of islands. */
  answer(emphasis: Emphasis | null, parcels: readonly Parcel[]): void {
    for (const { element } of this.pins) element.remove();
    this.pins.length = 0;
    for (const { parcel: index, text, tone } of emphasis?.pins ?? []) {
      const parcel = parcels[index];
      if (!parcel) continue;
      const element = document.createElement('button');
      element.className = tone ? `tag tag--pin tag--${tone}` : 'tag tag--pin';
      element.textContent = text;
      element.title = parcel.label;
      element.setAttribute('aria-label', tone ? `Look at ${parcel.label}` : `${text}: ${parcel.label}`);
      element.addEventListener('click', () => this.onPick(index));
      this.host.append(element);
      this.pins.push({ element, anchor: new Vector3(parcel.x, QUAY_Y + parcel.height + 1, parcel.z) });
    }
    for (const { element, island, anchor, above, before } of this.districts) {
      // Numbers take the place above the roofs, so the names go down to the water.
      anchor.copy(emphasis ? before : above);
      const note = emphasis?.notes.get(island);
      element.querySelector('.tag__note')?.remove();
      if (!note) continue;
      const line = document.createElement('span');
      line.className = 'tag__note';
      line.textContent = note;
      element.append(line);
    }
  }

  /** An invitation that floats over the boat and rises and falls with it. */
  boat(at: { readonly x: number; readonly y: number; readonly z: number } | null): void {
    if (!at) {
      this.offer?.element.remove();
      this.offer = null;
      return;
    }
    if (!this.offer) {
      const element = document.createElement('button');
      element.className = 'tag tag--boat';
      element.textContent = 'Take the boat';
      element.addEventListener('click', this.onBoard);
      this.host.append(element);
      this.offer = { element, anchor: new Vector3() };
    }
    this.offer.anchor.set(at.x, at.y + 2.3, at.z);
  }

  update(camera: PerspectiveCamera, width: number, height: number, showDistricts: boolean): void {
    const top = header(width, height);
    const taken = [...this.signs.values()].map(({ element, anchor }) => this.boxOf(element, anchor, camera, width, height));
    for (const { element, anchor } of this.districts) {
      const distance = camera.position.distanceTo(anchor);
      let opacity = showDistricts && distance > 55 ? Math.min(1, (distance - 55) / 40) * 0.85 : 0;
      if (opacity > 0) {
        // Larger districts come first; a name that would run into another steps back, and one that nears the header fades.
        const box = this.boxOf(element, anchor, camera, width, height);
        opacity *= Math.min(1, Math.max(0, (box.y - top) / 24));
        const crowded = taken.some((other) => Math.abs(other.x - box.x) < other.half + box.half && Math.abs(other.y - box.y) < other.tall + box.tall);
        if (crowded) opacity = 0;
        else if (opacity > 0) taken.push(box);
      }
      this.place(element, anchor, camera, width, height, opacity);
    }
    const pinned: { x: number; y: number }[] = [];
    for (const { element, anchor } of this.pins) {
      const p = this.projected.copy(anchor).project(camera);
      const [x, y] = [(p.x * width) / 2, (p.y * height) / 2];
      // Earlier stops win where buildings stand one behind another.
      // Nor may they lie under the search field.
      const free = height / 2 - y > top && pinned.every((other) => Math.abs(other.x - x) > 22 || Math.abs(other.y - y) > 22);
      if (free) pinned.push({ x, y });
      this.place(element, anchor, camera, width, height, showDistricts && free ? 1 : 0);
    }
    if (this.offer) this.place(this.offer.element, this.offer.anchor, camera, width, height, 1);
    for (const [kind, { element, anchor }] of this.signs) this.place(element, anchor, camera, width, height, 1, kind === 'target');
  }

  /** An estimate from the number of letters, because measuring text every frame would force a layout. */
  private boxOf(element: HTMLElement, anchor: Vector3, camera: PerspectiveCamera, width: number, height: number) {
    const p = this.projected.copy(anchor).project(camera);
    if (element.classList.contains('tag--target')) hold(p, width < height);
    const district = element.classList.contains('tag--district');
    const letters = district ? (element.textContent?.length ?? 0) * 7.3 : (element.firstChild?.textContent?.length ?? 0) * 9.2;
    const tall = district ? 9 : 36;
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height - tall, half: letters / 2 + 5, tall };
  }

  clear(): void {
    for (const { element } of [...this.districts, ...this.pins, ...this.signs.values()]) element.remove();
    this.pins.length = 0;
    this.boat(null);
    this.districts.length = 0;
    this.signs.clear();
  }

  private place(element: HTMLElement, anchor: Vector3, camera: PerspectiveCamera, width: number, height: number, opacity: number, held = false): void {
    const p = this.projected.copy(anchor).project(camera);
    // The target stays at the edge when it is out of the picture, and so points the way.
    if (held) hold(p, width < height);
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

/** Keeps a point inside the picture and clear of the header; an upright screen has the search field there too. */
function hold(p: Vector3, upright: boolean): void {
  p.set(Math.max(-0.72, Math.min(0.72, p.x)), Math.max(-0.2, Math.min(upright ? 0.56 : 0.66, p.y)), p.z);
}
