import type { Object3D, PerspectiveCamera, Scene, Vector4, WebGLRenderer } from 'three';
import type { CityLayout } from '../../domain/types.ts';
import type { Route } from '../../layout/route.ts';
import type { PeopleBuffer } from '../../simulation/people.ts';
import type { Exposure } from '../picture.ts';
import type { Emphasis } from '../port.ts';
import type { Quality } from '../quality.ts';

/** How a city looks. See specs/001-follow-import-city/contracts/theme.md for the rules. */
export interface CityTheme {
  readonly id: string;
  /** The one saturated colour: habitation and the chosen path. The edge of a change into this look glows in it. */
  readonly accent: string;
  /** Builds the city piece by piece, so that whatever is on the screen can go on between two of them. */
  build(input: ThemeInput): Generator<undefined, ThemeInstance>;
}

export interface ThemeInput {
  readonly layout: CityLayout;
  /** Parcels with a file from the last commit. */
  readonly marks: ReadonlySet<number>;
  readonly quality: Quality;
  readonly mood: Mood;
}

/** The hour and the weather. Each look has some of them, see `hours.ts`. */
export type Mood = 'night' | 'dawn' | 'rain' | 'noon' | 'sunset' | 'shower';

/** Where the boat is and what it does. Angles as in `Boat`. */
export interface BoatView {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  speed: number;
  power: number;
  rudder: number;
}

/** The course on the water, and how far along it the boat is. */
export interface CourseState {
  readonly course: Route;
  progress: number;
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

/** What a theme needs to draw pictures of its own before the frame: mirrors, waves, skies. */
export interface PrepareInfo {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly width: number;
  readonly height: number;
}

export interface ThemeInstance {
  readonly root: Object3D;
  /** Read for every frame. */
  readonly exposure: Exposure;
  /** Wind that moves the sea: the boat must feel the same waves that are drawn. */
  readonly wind: number;
  setQuality(quality: Quality): void;
  setSelection(selection: Readonly<SelectionState>): void;
  /** Lights an answer and lets every other building step back. */
  setEmphasis(emphasis: Emphasis | null): void;
  setThread(thread: Readonly<ThreadState> | null): void;
  setPeople(people: PeopleBuffer): void;
  setMood(mood: Mood, cut: boolean): void;
  setBoat(boat: Readonly<BoatView> | null): void;
  setCourse(course: Readonly<CourseState> | null): void;
  update(frame: FrameInfo): void;
  /** The passes of a look before its frame is drawn, after `update`. All of them run in every frame, but for the first time one by one. */
  prepare(info: PrepareInfo): Generator<undefined, void>;
  /** The edge of a change: how far it has come, and whether this look comes or goes. `null` when nothing changes. */
  setFront?(front: { readonly at: Vector4; readonly arriving: boolean } | null): void;
  dispose(): void;
}
