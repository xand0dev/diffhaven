import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import type { CityLayout } from '../../../domain/types.ts';
import type { Emphasis } from '../../port.ts';
import type { SelectionState } from '../types.ts';

/** What the shaders know about each building: where its front is, and how much of its seam is lit and open, how far it steps back. */
export class Parcels {
  readonly texture: DataTexture;
  private readonly data: Float32Array;
  private readonly size: number;
  private readonly active = new Set<number>();
  private state: Readonly<SelectionState> = { selected: null, hovered: null, invited: null, seam: 0 };

  constructor({ parcels }: CityLayout) {
    this.size = Math.max(1, parcels.length);
    this.data = new Float32Array(this.size * 8);
    for (const { index, x, z, depth, facing, height } of parcels) {
      this.data.set([x, z, depth / 2, facing], index * 4);
      this.data.set([0, 0, height, 0], (this.size + index) * 4);
    }
    this.texture = new DataTexture(this.data, this.size, 2, RGBAFormat, FloatType);
    this.texture.minFilter = NearestFilter;
    this.texture.magFilter = NearestFilter;
    this.texture.needsUpdate = true;
  }

  private answer: Emphasis | null = null;

  emphasise(emphasis: Emphasis | null): void {
    this.answer = emphasis;
    for (let index = 0; index < this.size; index++) this.active.add(index);
  }

  select(state: Readonly<SelectionState>): void {
    this.state = state;
    for (const index of [state.selected, state.hovered, state.invited]) if (index !== null) this.active.add(index);
  }

  update(delta: number, time: number): void {
    if (this.active.size === 0) return;
    const { selected, hovered, invited, seam } = this.state;
    const ease = 1 - Math.exp(-delta * 7);
    for (const index of this.active) {
      const at = (this.size + index) * 4;
      const reach = index === selected ? 1 : index === hovered ? 0.92 : index === invited ? 0.86 + 0.08 * Math.sin(time * 1.7) : 0;
      const open = index === selected ? seam : 0;
      const [was = 0, opened = 0, , quiet = 0] = this.data.subarray(at, at + 4);
      const { answer } = this;
      const back = answer && !answer.focus.has(index) && !answer.around.has(index) && index !== selected ? 1 : 0;
      this.data[at + 3] = quiet + (back - quiet) * (1 - Math.exp(-delta * 3));
      this.data.set([was + (reach - was) * ease, opened + (open - opened) * ease], at);
      if (reach === 0 && was < 0.002 && Math.abs(back - quiet) < 0.004) {
        this.data.set([0, 0], at);
        this.data[at + 3] = back;
        this.active.delete(index);
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
