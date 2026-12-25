/** What the ear should know about the scene. */
export interface Heard {
  readonly aboard: boolean;
  readonly knots: number;
  /** Share of the motor in use, 0 to 1. */
  readonly power: number;
  readonly rain: boolean;
  /** The sun is low. */
  readonly dawn: boolean;
  /** A new look is a city taken apart and built again. */
  readonly look: string;
}

/** What is played in one part of the world. It goes on by itself; `compose` is called twice a second while it is heard. */
export interface Band {
  follow(heard: Heard, here: boolean): void;
  compose(now: number): void;
}

const ROOT = 73.42;
/** Hertz of a note, in semitones from D2. */
export const pitch = (semitones: number): number => ROOT * 2 ** (semitones / 12);
