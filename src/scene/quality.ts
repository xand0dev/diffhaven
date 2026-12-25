export interface Quality {
  readonly tier: 0 | 1 | 2 | 3;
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
  /** Metres up to which things are drawn with their finest details; beyond them bars, leaves and mouldings are fewer and larger. */
  readonly detail: number;
  /**
   * Samples per pixel at edges. The same for every graphics card: another number makes the driver build all shaders anew, which stops
   * the picture for a second or two at the very moment it is slow already.
   */
  readonly samples: number;
}

/** What is given up besides sharpness: first the mirror, then the crowd and the wake. The route and the selection never degrade. */
export const LADDER: readonly Quality[] = [
  { tier: 0, reflectionSteps: 0, crowd: 0.35, mirror: 0, waves: 64, wake: 0, glow: false, detail: 0, samples: 0 },
  { tier: 1, reflectionSteps: 9, crowd: 0.5, mirror: 0, waves: 128, wake: 256, glow: true, detail: 26, samples: 4 },
  { tier: 2, reflectionSteps: 16, crowd: 0.8, mirror: 0.4, waves: 256, wake: 256, glow: true, detail: 45, samples: 4 },
  { tier: 3, reflectionSteps: 26, crowd: 1, mirror: 0.4, waves: 256, wake: 512, glow: true, detail: 65, samples: 4 },
];

export const CROWD = 90;

interface Rung {
  readonly tier: number;
  /** Side of the drawn picture as a share of the best one. */
  readonly scale: number;
}

/** From the best picture down. Nearly all the time of a frame goes into pixels, so a few of them are given up before anything else. */
const RUNGS: readonly Rung[] = [
  { tier: 3, scale: 1 }, { tier: 3, scale: 0.9 }, { tier: 3, scale: 0.81 }, { tier: 3, scale: 0.73 }, { tier: 3, scale: 0.66 },
  { tier: 2, scale: 0.6 }, { tier: 2, scale: 0.54 }, { tier: 1, scale: 0.54 }, { tier: 1, scale: 0.46 }, { tier: 1, scale: 0.39 }, { tier: 1, scale: 0.33 },
];
/** The processor draws in place of a graphics card. */
const SOFTWARE: readonly Rung[] = [{ tier: 2, scale: 0.6 }, { tier: 1, scale: 0.5 }, { tier: 0, scale: 0.4 }];

/** What the name of a graphics card promises. `software` means that the processor draws. */
export type Power = 'software' | 'weak' | 'fair' | 'strong';

/** The first guess. A wrong one is corrected within seconds, but nobody should begin with a second of stutter. */
export function powerOf(card: string): Power {
  if (/swiftshader|llvmpipe|softpipe|basic render/i.test(card)) return 'software';
  if (/apple m\d|\brtx\b|radeon (rx|pro)|\barc\b.*\b[ab]\d{3}\b|quadro rtx/i.test(card)) return 'strong';
  if (/intel|\buhd\b|mali|adreno|powervr|xclipse|videocore|geforce (mx|[2-9]\d\dm?\b|gt )|radeon(\(tm\))? (graphics|r\d|hd|vega)/i.test(card)) return 'weak';
  return 'fair';
}
const FIRST: Readonly<Record<Power, number>> = { software: SOFTWARE.length - 1, weak: 6, fair: 2, strong: 0 };

/** Pixels of the best picture. More of them cannot be told apart on a large screen, but cost as much as all the others. */
const PIXELS = 5.4e6;
/** A screen with large pixels shows a picture that has been drawn finer: edges and glitter on water stay calm. */
const FINEST = 2;
const FINER = 1.5;

/** Pixels drawn for one pixel of the page, at a `scale` of the best picture. */
export function drawnRatio(width: number, height: number, screen: number, scale: number): number {
  const best = Math.min(FINEST, Math.max(FINER, screen));
  return Math.min(best, Math.sqrt(PIXELS / (width * height))) * scale;
}

/** Longest mean frame that still looks smooth on a screen of 60 pictures a second. */
const SLOW = 1 / 54;
const WINDOW = 40;
/** The slowest tenth of a window are stalls, not a trend. */
const STALLS = 0.1;
/** Smooth windows before something better is tried. Doubles with every try that fails. */
const PATIENCE = 5;
const LONGEST_PATIENCE = 80;

/** Steps down soon after frames get slow, and up again carefully: a screen that waits for its next picture does not tell how much time is left. */
export class QualityGovernor {
  private readonly rungs: readonly Rung[];
  private rung: number;
  private slow = SLOW;
  private readonly times: number[] = [];
  private total = 0;
  private smooth = 0;
  /** Until the first slow window the first guess is taken for too careful, and every smooth window is a step up. */
  private patience: number;
  /** Windows since the last step up. */
  private sinceBetter = Infinity;
  /** The rung and the mean frame at which the present way down began. */
  private descent: { from: number; mean: number } | null = null;

  constructor(compact: boolean, power: Power = 'strong') {
    this.rungs = power === 'software' ? SOFTWARE : compact ? RUNGS.map(({ tier, scale }) => ({ tier: Math.min(2, tier), scale })) : RUNGS;
    this.rung = FIRST[power];
    this.patience = power === 'software' ? PATIENCE : 1;
  }

  get quality(): Quality {
    return LADDER[this.rungs[this.rung]?.tier ?? 0] as Quality;
  }

  get scale(): number {
    return this.rungs[this.rung]?.scale ?? 1;
  }

  /** Whether the quality or the scale has changed. */
  sample(delta: number): boolean {
    const { times } = this;
    const time = Math.min(delta, 0.25);
    this.total += time;
    times.push(time);
    if (times.length < WINDOW && (this.total < 1 || times.length < 5)) return false;
    const kept = times.sort((a, b) => a - b).slice(0, times.length - Math.ceil(times.length * STALLS));
    const mean = kept.reduce((sum, value) => sum + value, 0) / kept.length;
    times.length = this.total = 0;
    this.sinceBetter++;
    return mean > this.slow ? this.worsen(mean) : this.improve();
  }

  private worsen(mean: number): boolean {
    this.smooth = 0;
    this.patience = Math.max(PATIENCE, this.sinceBetter < 4 ? Math.min(LONGEST_PATIENCE, this.patience * 2) : this.patience);
    this.sinceBetter = Infinity;
    this.descent ??= { from: this.rung, mean };
    const last = this.rungs.length - 1;
    if (this.rung < last) {
      // Time goes into pixels, so the frame tells about how many of them there may be. Never more than four steps on the word of one window.
      const fitting = this.scale * Math.sqrt(this.slow / mean);
      const next = this.rungs.findIndex(({ scale }, i) => i > this.rung && scale <= fitting);
      this.rung = Math.min(last, this.rung + 4, next < 0 ? last : next);
      return true;
    }
    // A fraction of the pixels and not a bit faster: the browser itself holds back, to save the battery for one. Then a poor picture is no help.
    const { from, mean: before } = this.descent;
    if (from === last || mean < before * 0.94 || mean > 1 / 24) return false;
    this.slow = mean * 1.12;
    this.rung = from;
    this.descent = null;
    return true;
  }

  private improve(): boolean {
    this.descent = null;
    if (++this.smooth < this.patience || this.rung === 0) return false;
    this.smooth = 0;
    this.sinceBetter = 0;
    this.rung--;
    return true;
  }
}
