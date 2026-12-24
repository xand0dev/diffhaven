import type { Object3D } from 'three';
import type { CityLayout } from '../../domain/types.ts';
import type { Route } from '../../layout/route.ts';
import type { PeopleBuffer } from '../../simulation/people.ts';
import type { Quality } from '../quality.ts';

/** How a city looks. See specs/001-follow-import-city/contracts/theme.md for the rules. */
export interface CityTheme {
  readonly id: string;
  create(input: ThemeInput): ThemeInstance;
}

export interface ThemeInput {
  readonly layout: CityLayout;
  /** Parcels with a file from the last commit. */
  readonly marks: ReadonlySet<number>;
  readonly quality: Quality;
}

export interface SelectionState {
  selected: number | null;
  hovered: number | null;
  invited: number | null;
  /** How far the selected façade is open, 0 to 1. */
  seam: number;
}

export interface ThreadState {
  readonly route: Route;
  /** Metres of the route that are lit, counted from the departure door. */
  lit: number;
}

export interface FrameInfo {
  readonly time: number;
  readonly delta: number;
  readonly eye: { readonly x: number; readonly y: number; readonly z: number };
  readonly pixelsPerRadian: number;
}

export interface ThemeInstance {
  readonly root: Object3D;
  setQuality(quality: Quality): void;
  setSelection(selection: Readonly<SelectionState>): void;
  setThread(thread: Readonly<ThreadState> | null): void;
  setPeople(people: PeopleBuffer): void;
  update(frame: FrameInfo): void;
  dispose(): void;
}
