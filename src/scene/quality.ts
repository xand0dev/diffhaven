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
  /** The first halving of the picture from which light spreads into the air: 1 is finer, 2 skips the most expensive step, 0 leaves light where it is. */
  readonly glow: 0 | 1 | 2;
  /** Metres up to which things are drawn with their finest details; beyond them bars, leaves and mouldings are fewer and larger. */
  readonly detail: number;
  /**
   * Samples per pixel at edges. The same for every graphics card: another number makes the driver build all shaders anew, which stops
   * the picture for a second or two at the very moment it is slow already.
   */
  readonly samples: number;
  /** Effort for sunlight, clouds and the light on the bottom of the sea, 0 to 3. */
  readonly light: 0 | 1 | 2 | 3;
  /** Whether varnish and chrome show the city around the boat, which is drawn once more for that. */
  readonly varnish: boolean;
  /** Density of the mesh of the sea, 0 to 2. */
  readonly mesh: 0 | 1 | 2;
  /** Frames over which the sums of the waves are spread. */
  readonly turns: 1 | 2;
}

/** What is given up besides sharpness: first the mirror, then the crowd and the wake. The route and the selection never degrade. */
export const LADDER: readonly Quality[] = [
  { tier: 0, reflectionSteps: 0, crowd: 0.35, mirror: 0, waves: 64, wake: 0, glow: 0, detail: 0, samples: 0, light: 0, varnish: false, mesh: 0, turns: 1 },
  { tier: 1, reflectionSteps: 9, crowd: 0.5, mirror: 0, waves: 128, wake: 256, glow: 1, detail: 26, samples: 4, light: 1, varnish: false, mesh: 2, turns: 1 },
  { tier: 2, reflectionSteps: 16, crowd: 0.8, mirror: 0.4, waves: 256, wake: 256, glow: 1, detail: 45, samples: 4, light: 2, varnish: true, mesh: 2, turns: 1 },
  { tier: 3, reflectionSteps: 26, crowd: 1, mirror: 0.4, waves: 256, wake: 512, glow: 1, detail: 65, samples: 4, light: 3, varnish: true, mesh: 2, turns: 1 },
];
/**
 * For phones and weak cards. A phone draws in tiles and pays for every picture it begins, however small that is. With fewer pixels alone
 * it gets no faster: the sums of the waves and the glow took forty pictures in a frame. Here they take about fifteen.
 */
export const THRIFTY: readonly Quality[] = [
  { tier: 0, reflectionSteps: 0, crowd: 0.35, mirror: 0, waves: 64, wake: 0, glow: 0, detail: 0, samples: 4, light: 0, varnish: false, mesh: 0, turns: 2 },
  { tier: 1, reflectionSteps: 8, crowd: 0.45, mirror: 0, waves: 64, wake: 256, glow: 2, detail: 18, samples: 4, light: 1, varnish: false, mesh: 1, turns: 2 },
  { tier: 2, reflectionSteps: 12, crowd: 0.6, mirror: 0.35, waves: 64, wake: 256, glow: 2, detail: 30, samples: 4, light: 1, varnish: false, mesh: 1, turns: 2 },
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
const THRIFTY_RUNGS: readonly Rung[] = [
  { tier: 2, scale: 1 }, { tier: 2, scale: 0.9 }, { tier: 2, scale: 0.8 }, { tier: 2, scale: 0.7 }, { tier: 1, scale: 0.7 }, { tier: 1, scale: 0.62 },
  { tier: 1, scale: 0.54 }, { tier: 1, scale: 0.47 }, { tier: 1, scale: 0.41 }, { tier: 1, scale: 0.35 }, { tier: 0, scale: 0.33 },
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
/** A phone that works as hard as it can gets hot and then slow, so it keeps this share of the pixels that it could just manage. */
const COOL = 0.9;

/** Steps down soon after frames get slow, and up again carefully: a screen that waits for its next picture does not tell how much time is left. */
export class QualityGovernor {
  /** Whether this is a phone or a weak card. */
  readonly thrifty: boolean;
  private readonly rungs: readonly Rung[];
  private readonly ladder: readonly Quality[];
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
    this.thrifty = power !== 'software' && (compact || power === 'weak');
    this.ladder = this.thrifty ? THRIFTY : LADDER;
    this.rungs = power === 'software' ? SOFTWARE : this.thrifty ? THRIFTY_RUNGS : RUNGS;
    this.rung = this.thrifty ? FIRST.weak : FIRST[power];
    this.patience = power === 'software' ? PATIENCE : 1;
  }

  get quality(): Quality {
    return this.ladder[this.rungs[this.rung]?.tier ?? 0] as Quality;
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
    this.patience = Math.max(PATIENCE, this.sinceBetter < 4 ? (this.thrifty ? LONGEST_PATIENCE : Math.min(LONGEST_PATIENCE, this.patience * 2)) : this.patience);
    this.sinceBetter = Infinity;
    this.descent ??= { from: this.rung, mean };
    const last = this.rungs.length - 1;
    if (this.rung < last) {
      // Time goes into pixels, so the frame tells about how many of them there may be. Never more than four steps on the word of one window.
      const fitting = this.scale * Math.sqrt(this.slow / mean) * (this.thrifty ? COOL : 1);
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
