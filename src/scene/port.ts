import type { Pose } from '../domain/pose.ts';
import type { CityLayout } from '../domain/types.ts';
import type { CourseStatus } from '../simulation/voyage.ts';
import type { Mood } from './themes/types.ts';

export type { Mood } from './themes/types.ts';

/** What the visitor did to the scene. */
export interface StageEvents {
  onPick(parcel: number): void;
  /** The visitor took the camera during a flight. */
  onTakeover(): void;
  /** The graphics context is gone; the text version takes over. */
  onLost(): void;
  onReady(): void;
  /** News from the helm, a few times a second at most. */
  onVoyage(report: VoyageReport): void;
  /** The visitor took the boat that lies at anchor in the first frame. */
  onBoard(): void;
}

export interface VoyageReport {
  /** Whole knots. */
  readonly knots: number;
  /** Share of the motor in use, 0 to 1. */
  readonly power: number;
  readonly autopilot: boolean;
  readonly course: CourseStatus;
  /** Metres to the pier, in steps of ten. */
  readonly remaining: number;
  /** The island whose pier is within reach. */
  readonly alongside: number | null;
  /** Where the boat is, in whole metres, and where it points, in radians. For the chart. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

/** `steady` belongs to the answer, `added` was not there before, `alarm` should be looked at. */
export type Signal = 'steady' | 'added' | 'alarm';

/** The answer to a question about the project, in buildings. The rest of the city steps back. */
export interface Emphasis {
  readonly focus: ReadonlyMap<number, Signal>;
  /** Buildings that stand next to the answer: they stay lit and carry no signal. */
  readonly around: ReadonlySet<number>;
  readonly links: readonly { readonly from: number; readonly to: number; readonly alarm: boolean }[];
  readonly pins: readonly { readonly parcel: number; readonly text: string; readonly tone?: 'alarm' | 'doubt' }[];
  /** A few words under the name of an island. */
  readonly notes: ReadonlyMap<number, string>;
}

/** Everything the application may ask of the scene. `done` fires on arrival and never after a newer command. */
export interface Stage {
  loadCity(layout: CityLayout, marks: ReadonlySet<number>): void;
  /** Lights an answer in the city, or gives the city back to itself. */
  setEmphasis(emphasis: Emphasis | null): void;
  landing(cut: boolean): void;
  /** A view of the city: whole, down at the invited building, on the answer alone, or as it was left. */
  overview(invited: number | null, view: Pose | 'city' | 'invitation' | 'answer', cut: boolean): void;
  approach(parcel: number, pose: Pose | null, cut: boolean, done: () => void): void;
  /** Sends the courier. Returns `false` when there is no way between the doors. */
  transit(from: number, to: number, done: () => void): boolean;
  /** Continues a journey after the visitor has let go of the camera. */
  resume(): void;
  /** Shows the last journey from above. Returns `false` when there has been none. */
  showRoute(): boolean;
  clearThread(): void;
  /**
   * Takes the boat. Aboard already, it only lays a new course. `from` is the building the visitor comes from, `to` the
   * one they go to; `null` leaves the way open.
   */
  sail(from: number | null, to: number | null, cut: boolean): void;
  /** Both from -1 to 1. Any value but zero takes the helm from the autopilot. */
  steer(throttle: number, rudder: number): void;
  engageAutopilot(): void;
  /** Ends the voyage at the pier without the way there. */
  hurry(): void;
  setMood(mood: Mood): void;
  /** Fetches a look that does not travel with the scene. Rejects when it cannot be had. */
  bringLook(look: string): Promise<void>;
  /** Somebody is about to ask for a look: it begins to be made in what is left of each frame. */
  expectLook(look: string): Promise<void>;
  /** Rebuilds the whole city in another look at one of its hours, from the boat or from where the visitor stands. */
  setLook(look: string, mood: Mood): void;
  /** The next picture, larger than the screen where the device can take it, without the interface. `null` when there is none. */
  photograph(): Promise<Blob | null>;
  pose(): Pose;
  /** Shares of the viewport covered by the interface on the right and at the bottom. */
  setInsets(right: number, bottom: number): void;
  setReducedMotion(reduced: boolean): void;
  /** Where the seam of the selected building is on screen, in CSS pixels. */
  seamOnScreen(): { x: number; y: number } | null;
  probe(): StageProbe;
  dispose(): void;
}

export interface StageProbe {
  readonly pose: Pose;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly tier: number;
  readonly pixelRatio: number;
  readonly frames: number;
  /** What the browser says about the graphics card. */
  readonly card: string;
  /** Milliseconds of a frame that go into the page itself, on the average. */
  readonly script: number;
  /** A change from one look to another is under way. */
  readonly changing: boolean;
}
