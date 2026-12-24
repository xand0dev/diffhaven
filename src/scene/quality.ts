export interface Quality {
  readonly tier: 0 | 1 | 2 | 3;
  readonly pixelRatio: number;
  /** Samples taken along a mirrored ray. Zero reflects the sky only. */
  readonly reflectionSteps: number;
  readonly crowd: number;
  /** Size of the mirrored scene as a share of the picture; zero uses rays over the plan. */
  readonly mirror: number;
  /** Side of the grid on which the wind sea is summed up; a power of two. */
  readonly waves: number;
  /** Side of the grid on which the wake spreads, a power of two; zero leaves no wake. */
  readonly wake: number;
  readonly glow: boolean;
  /** Samples per pixel at edges. */
  readonly samples: number;
}

/** What is given up first: the mirror, then the crowd and the wake, then sharpness. The route and the selection never degrade. */
export const LADDER: readonly Quality[] = [
  { tier: 0, pixelRatio: 0.8, reflectionSteps: 0, crowd: 0.35, mirror: 0, waves: 64, wake: 0, glow: false, samples: 0 },
  { tier: 1, pixelRatio: 1.25, reflectionSteps: 9, crowd: 0.5, mirror: 0, waves: 128, wake: 256, glow: true, samples: 2 },
  { tier: 2, pixelRatio: 1.75, reflectionSteps: 16, crowd: 0.8, mirror: 0.4, waves: 256, wake: 256, glow: true, samples: 2 },
  { tier: 3, pixelRatio: 2, reflectionSteps: 26, crowd: 1, mirror: 0.4, waves: 256, wake: 512, glow: true, samples: 4 },
];

export const CROWD = 90;

const SLOW = 1 / 44;
const FAST = 1 / 57;
const WINDOW = 45;

/** Steps down after a sustained slow spell and up, rarely, after a long smooth one. */
export class QualityGovernor {
  private tier: number;
  private readonly ceiling: number;
  private frames = 0;
  private total = 0;
  private smoothWindows = 0;

  /** `software` means that the processor draws in place of a graphics card, so the climb begins at the bottom. */
  constructor(compact: boolean, software = false) {
    this.ceiling = compact ? 2 : 3;
    this.tier = software ? 0 : this.ceiling;
  }

  get quality(): Quality {
    return LADDER[this.tier] ?? (LADDER[0] as Quality);
  }

  /** Returns the new quality when it changes. */
  sample(delta: number): Quality | null {
    // One long frame is a stall, not a trend; a second and a half of them is one.
    this.total += Math.min(delta, 0.25);
    this.frames++;
    if (this.frames < WINDOW && (this.total < 1.5 || this.frames < 5)) return null;
    const mean = this.total / this.frames;
    this.frames = 0;
    this.total = 0;
    if (mean > SLOW && this.tier > 0) {
      this.tier--;
      this.smoothWindows = -20;
      return this.quality;
    }
    this.smoothWindows = mean < FAST ? this.smoothWindows + 1 : 0;
    if (this.smoothWindows > 12 && this.tier < this.ceiling) {
      this.tier++;
      this.smoothWindows = 0;
      return this.quality;
    }
    return null;
  }
}
