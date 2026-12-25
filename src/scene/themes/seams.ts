import { DynamicDrawUsage, InstancedBufferAttribute } from 'three';
import type { Emphasis } from '../port.ts';
import type { SelectionState } from './types.ts';

interface Seam {
  readonly array: Float32Array;
  readonly at: number;
  readonly attribute: InstancedBufferAttribute;
}

/** What a building shows of a choice. */
export interface Shown {
  readonly index: number;
  /** How much of its mark is drawn, and how far its door is open, 0 to 1. */
  readonly reach: number;
  readonly open: number;
}

/**
 * Eases the mark of every chosen building: how much of it is drawn, how far the building is open, and how far it steps back
 * for the answer to a question. Three numbers for each instance, in this order.
 */
export class Seams {
  private readonly seams = new Map<number, Seam>();
  private readonly active = new Set<number>();
  private state: Readonly<SelectionState> = { selected: null, hovered: null, invited: null, seam: 0 };
  private answer: Emphasis | null = null;

  /** An attribute for the instances of one mesh, given by the indices of their parcels. */
  attribute(indices: readonly number[]): InstancedBufferAttribute {
    const array = new Float32Array(indices.length * 3);
    const attribute = new InstancedBufferAttribute(array, 3).setUsage(DynamicDrawUsage);
    indices.forEach((index, i) => this.seams.set(index, { array, at: i * 3, attribute }));
    return attribute;
  }

  select(next: Readonly<SelectionState>): void {
    this.state = next;
    for (const index of [next.selected, next.hovered, next.invited]) if (index !== null) this.active.add(index);
  }

  emphasise(next: Emphasis | null): void {
    this.answer = next;
    for (const index of this.seams.keys()) this.active.add(index);
  }

  update(delta: number, time: number): void {
    const { state, answer, active } = this;
    for (const index of active) {
      const seam = this.seams.get(index);
      if (!seam) {
        active.delete(index);
        continue;
      }
      const { array, at, attribute } = seam;
      const reach = this.wantedReach(index, time);
      const open = index === state.selected ? state.seam : 0;
      const ease = 1 - Math.exp(-delta * 7);
      array[at] = (array[at] ?? 0) + (reach - (array[at] ?? 0)) * ease;
      array[at + 1] = (array[at + 1] ?? 0) + (open - (array[at + 1] ?? 0)) * ease;
      const quiet = answer && !answer.focus.has(index) && !answer.around.has(index) && index !== state.selected ? 1 : 0;
      array[at + 2] = (array[at + 2] ?? 0) + (quiet - (array[at + 2] ?? 0)) * (1 - Math.exp(-delta * 3));
      attribute.needsUpdate = true;
      if (reach === 0 && (array[at] ?? 0) < 0.002 && Math.abs((array[at + 2] ?? 0) - quiet) < 0.004) {
        array.set([0, 0, quiet], at);
        active.delete(index);
      }
    }
  }

  /** Every building whose mark can be seen. */
  *shown(): Generator<Shown> {
    for (const index of this.active) {
      const seam = this.seams.get(index);
      const [reach, open] = seam ? [seam.array[seam.at] ?? 0, seam.array[seam.at + 1] ?? 0] : [0, 0];
      if (reach > 0.002) yield { index, reach, open };
    }
  }

  private wantedReach(index: number, time: number): number {
    if (index === this.state.selected) return 1;
    if (index === this.state.hovered) return 0.92;
    if (index === this.state.invited) return 0.86 + 0.08 * Math.sin(time * 1.7);
    return 0;
  }
}
