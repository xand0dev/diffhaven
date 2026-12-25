/** A note in semitones from D2, and its length in sixteenths. */
export type Note = readonly [note: number, length: number];

/** What the guitar holds for half a bar: a bass and three strings above it. */
type Grip = readonly [bass: number, low: number, middle: number, high: number];

const F: Grip = [3, 19, 22, 27];
const F2: Grip = [10, 19, 22, 27];
const Bb: Grip = [8, 20, 24, 27];
const Bb2: Grip = [15, 20, 24, 27];
const C7: Grip = [10, 20, 22, 26];
const C72: Grip = [5, 20, 22, 26];
const Dm: Grip = [12, 19, 24, 27];
const Dm2: Grip = [7, 19, 24, 27];
const Gm: Grip = [5, 17, 20, 24];
const Gm2: Grip = [12, 17, 20, 24];
const A7: Grip = [7, 17, 23, 26];
const A72: Grip = [14, 17, 23, 26];
/** The chord a semitone above home, by which one knows the south. */
const Eb: Grip = [13, 17, 20, 25];
const Eb2: Grip = [8, 17, 20, 25];

export interface Bar {
  readonly tune: readonly Note[];
  readonly grips: readonly [Grip, Grip];
}
const bar = (tune: readonly Note[], ...grips: readonly [Grip, Grip]): Bar => ({ tune, grips });

/** In the sun, in F. */
const SUN: readonly Bar[] = [
  bar([[31, 3], [32, 1], [31, 2], [34, 4], [31, 2]], F, F2),
  bar([[27, 3], [29, 1], [27, 2], [31, 6]], F, F2),
  bar([[36, 3], [34, 1], [36, 2], [39, 4], [36, 2]], Bb, Bb2),
  bar([[34, 3], [36, 1], [32, 2], [29, 6]], C7, C72),
  bar([[31, 3], [32, 1], [31, 2], [34, 4], [39, 2]], F, F2),
  bar([[36, 3], [38, 1], [36, 2], [31, 6]], Dm, Dm2),
  bar([[32, 3], [31, 1], [29, 2], [26, 3], [27, 1], [29, 2]], Gm, C7),
  bar([[27, 12]], F, F2),
];

/** In the shade, in D minor. */
const SHADE: readonly Bar[] = [
  bar([[36, 3], [38, 1], [39, 2], [36, 4], [31, 2]], Dm, Dm2),
  bar([[32, 3], [34, 1], [36, 2], [29, 6]], Gm, Gm2),
  bar([[35, 3], [36, 1], [38, 2], [35, 4], [31, 2]], A7, A72),
  bar([[39, 3], [38, 1], [36, 2], [31, 6]], Dm, Dm2),
  bar([[36, 3], [34, 1], [32, 2], [27, 4], [36, 2]], Bb, Bb2),
  bar([[37, 3], [36, 1], [37, 2], [29, 6]], Eb, Eb2),
  bar([[35, 3], [36, 1], [38, 2], [29, 3], [27, 1], [26, 2]], A7, A72),
  bar([[24, 12]], Dm, Dm2),
];

/** The guitar alone, while the other player has a drink. */
const REST: readonly Bar[] = [[F, F2], [Bb, Bb2], [F, F2], [C7, C72], [Dm, Dm2], [Bb, Bb2], [Gm, C7], [F, F2]].map(([one, two]) => bar([], one as Grip, two as Grip));

/** Sixteenths in a bar of six eighths. */
export const BAR = 12;

/**
 * A siciliana, the slow dance with a dotted step that has carried the name of the island since the seventeenth century. This
 * one was written for this harbour.
 */
export const SICILIANA: readonly Bar[] = [...REST.slice(0, 2), ...SUN, ...SUN, ...SHADE, ...SUN, ...REST];
