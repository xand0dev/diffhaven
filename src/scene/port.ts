import type { Pose } from '../domain/pose.ts';
import type { CityLayout } from '../domain/types.ts';

/** What the visitor did to the scene. */
export interface StageEvents {
  onPick(parcel: number): void;
  /** The visitor took the camera during a flight. */
  onTakeover(): void;
  /** The graphics context is gone; the text version takes over. */
  onLost(): void;
  onReady(): void;
}

/** Everything the application may ask of the scene. `done` fires on arrival and never after a newer command. */
export interface Stage {
  loadCity(layout: CityLayout, marks: ReadonlySet<number>): void;
  landing(cut: boolean): void;
  /** A view of the city. Without a pose the whole city is framed, or the invited building when there is one. */
  overview(invited: number | null, pose: Pose | null, cut: boolean): void;
  approach(parcel: number, pose: Pose | null, cut: boolean, done: () => void): void;
  /** Sends the courier. Returns `false` when there is no way between the doors. */
  transit(from: number, to: number, done: () => void): boolean;
  /** Continues a journey after the visitor has let go of the camera. */
  resume(): void;
  /** Shows the last journey from above. Returns `false` when there has been none. */
  showRoute(): boolean;
  clearThread(): void;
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
}
