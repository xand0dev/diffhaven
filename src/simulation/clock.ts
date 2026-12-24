export const STEP = 1 / 60;

/** Turns uneven frames into equal steps. Long pauses are forgotten, not replayed. */
export class FixedClock {
  private debt = 0;

  advance(elapsed: number, step: (seconds: number) => void): void {
    this.debt += Math.min(Math.max(elapsed, 0), 0.25);
    while (this.debt >= STEP) {
      this.debt -= STEP;
      step(STEP);
    }
  }
}
