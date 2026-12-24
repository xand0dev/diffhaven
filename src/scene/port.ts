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

/** Everything the application may ask of the scene. `done` fires on arrival and never after a newer command. */
export interface Stage {
  loadCity(layout: CityLayout, marks: ReadonlySet<number>): void;
  landing(cut: boolean): void;
  /** A view of the city: whole, down at the invited building, or as it was left. */
  overview(invited: number | null, view: Pose | 'city' | 'invitation', cut: boolean): void;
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
  /** Rebuilds the whole city in another look, from the boat or from where the visitor stands. */
  setLook(look: string): void;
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
  /** A change from one look to another is under way. */
  readonly changing: boolean;
}
