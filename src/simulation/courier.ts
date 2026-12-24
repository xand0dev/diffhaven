import type { Route } from '../layout/route.ts';

/** Beyond this the camera rises above the roofs. See the clarifications in the specification. */
export const LONG_ROUTE = 260;

/** Seconds from door to door. Longer walks are faster, but never abrupt. */
export const journeySeconds = (length: number): number => Math.min(11, Math.max(4.2, 3.4 + length / 30));

const RAMP = 0.24;

/** Share of the way covered at share `t` of the time: a soft start, an even pace, a soft stop. */
export function easeJourney(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  const pace = 1 / (1 - RAMP);
  if (x < RAMP) return pace * (x / 2 - (RAMP / (2 * Math.PI)) * Math.sin((Math.PI * x) / RAMP));
  if (x > 1 - RAMP) return 1 - easeJourney(1 - x);
  return pace * (x - RAMP / 2);
}

/** Someone carrying the light from one door to another. Appears only for a resolved import. */
export class Courier {
  readonly route: Route;
  readonly seconds: number;
  private elapsed: number;

  constructor(route: Route, progress = 0) {
    this.route = route;
    this.seconds = journeySeconds(route.length);
    this.elapsed = progress * this.seconds;
  }

  get progress(): number {
    return Math.min(1, this.elapsed / this.seconds);
  }

  get distance(): number {
    return this.route.length * easeJourney(this.progress);
  }

  get arrived(): boolean {
    return this.elapsed >= this.seconds;
  }

  step(seconds: number): void {
    this.elapsed = Math.min(this.seconds, this.elapsed + seconds);
  }
}
