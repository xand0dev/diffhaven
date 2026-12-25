import { Color, Group, type PerspectiveCamera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { PeopleBuffer } from '../simulation/people.ts';
import { Costume, createFront } from './front.ts';
import type { Exposure } from './picture.ts';
import type { Emphasis } from './port.ts';
import type { Quality } from './quality.ts';
import type { BoatView, CityTheme, CourseState, FrameInfo, Mood, PrepareInfo, SelectionState, ThemeInput, ThemeInstance, ThreadState } from './themes/types.ts';

/** What is needed to make shaders ready before they are seen. */
export interface Workshop {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly target: WebGLRenderTarget;
}

/** The front crawls past the boat, crosses the streets in two seconds and then runs for the horizon. */
const PACE = { start: 11, growth: 0.92 } as const;
const HORIZON = 5600;
const radiusAt = (seconds: number): number => PACE.start * (Math.exp(PACE.growth * seconds) - 1);
/** Seconds that a whole change takes. */
const SECONDS = Math.log(HORIZON / PACE.start + 1) / PACE.growth;

interface Change {
  readonly before: ThemeInstance;
  readonly costumes: readonly [Costume, Costume];
  /** Negative while shaders are being made. */
  seconds: number;
}

/**
 * The look of a city that can become another look while everything goes on. Both looks get the same news from the
 * stage during a change; the city, the boat and the people are the same.
 */
export class Look implements ThemeInstance {
  readonly root = new Group();
  private readonly input: ThemeInput;
  private readonly front = createFront();
  private quality: Quality;
  private mood: Mood;
  private selection: Readonly<SelectionState> | null = null;
  private emphasis: Emphasis | null = null;
  private thread: Readonly<ThreadState> | null = null;
  private people: PeopleBuffer | null = null;
  private boat: Readonly<BoatView> | null = null;
  private course: Readonly<CourseState> | null = null;
  private theme: CityTheme;
  private now: ThemeInstance;
  private change: Change | null = null;

  constructor(theme: CityTheme, input: ThemeInput) {
    this.input = input;
    this.theme = theme;
    this.quality = input.quality;
    this.mood = input.mood;
    this.now = theme.create(input);
    this.root.add(this.now.root);
  }

  get changing(): boolean {
    return this.change !== null;
  }

  get exposure(): Exposure {
    const { change, now } = this;
    if (!change) return now.exposure;
    const share = Math.min(1, Math.max(0, change.seconds / (SECONDS * 0.62)));
    return mix(change.before.exposure, now.exposure, share * share * (3 - 2 * share));
  }

  get wind(): number {
    return this.change && this.change.seconds < 1 ? this.change.before.wind : this.now.wind;
  }

  /** Starts a change at a place, or makes it at once. The look that goes keeps its hour. */
  become(theme: CityTheme, mood: Mood, from: { readonly x: number; readonly z: number }, cut: boolean, workshop: Workshop): void {
    if (theme === this.theme) return this.setMood(mood, cut);
    this.finish();
    const before = this.now;
    this.theme = theme;
    this.mood = mood;
    this.now = theme.create({ ...this.input, quality: this.quality, mood: this.mood });
    this.root.add(this.now.root);
    this.brief(this.now);
    if (cut) {
      before.dispose();
      return;
    }
    this.front.uFront.value.set(from.x, from.z, 0, 0);
    // Squared, a colour is purer, and stays itself when it is bright.
    const accent = new Color(theme.accent);
    this.front.uEmber.value.copy(accent).multiply(accent).multiplyScalar(3.4);
    const change: Change = {
      before,
      costumes: [new Costume(before.root, 'leaving', this.front), new Costume(this.now.root, 'arriving', this.front)],
      seconds: -1,
    };
    this.change = change;
    this.now.root.visible = false;
    void this.rehearse(change, workshop).then(() => {
      if (this.change !== change) return;
      change.seconds = 0;
      this.now.root.visible = true;
      for (const costume of change.costumes) costume.wear();
    });
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.each((look) => look.setQuality(quality));
  }

  setSelection(selection: Readonly<SelectionState>): void {
    this.selection = selection;
    this.each((look) => look.setSelection(selection));
  }

  setEmphasis(emphasis: Emphasis | null): void {
    this.emphasis = emphasis;
    this.each((look) => look.setEmphasis(emphasis));
  }

  setThread(thread: Readonly<ThreadState> | null): void {
    this.thread = thread;
    this.each((look) => look.setThread(thread));
  }

  setPeople(people: PeopleBuffer): void {
    this.people = people;
    this.each((look) => look.setPeople(people));
  }

  setMood(mood: Mood, cut: boolean): void {
    this.mood = mood;
    this.now.setMood(mood, cut);
  }

  setBoat(boat: Readonly<BoatView> | null): void {
    this.boat = boat;
    this.each((look) => look.setBoat(boat));
  }

  setCourse(course: Readonly<CourseState> | null): void {
    this.course = course;
    this.each((look) => look.setCourse(course));
  }

  update(frame: FrameInfo): void {
    const { change } = this;
    if (change && change.seconds >= 0) {
      // A frame that took long must not swallow a street.
      change.seconds += Math.min(frame.delta, 0.05);
      this.front.uFront.value.z = radiusAt(change.seconds);
      if (change.seconds >= SECONDS) this.finish();
      else for (const costume of change.costumes) costume.wear();
    }
    this.each((look) => look.update(frame));
  }

  prepare(info: PrepareInfo): void {
    if (this.change && this.change.seconds < 0) this.change.before.prepare(info);
    else this.each((look) => look.prepare(info));
  }

  dispose(): void {
    this.finish();
    this.now.dispose();
    this.root.removeFromParent();
  }

  private each(tell: (look: ThemeInstance) => void): void {
    if (this.change) tell(this.change.before);
    tell(this.now);
  }

  /** Tells a new look everything the old one has been told. */
  private brief(look: ThemeInstance): void {
    if (this.selection) look.setSelection(this.selection);
    if (this.people) look.setPeople(this.people);
    look.setEmphasis(this.emphasis);
    look.setThread(this.thread);
    look.setBoat(this.boat);
    look.setCourse(this.course);
  }

  private finish(): void {
    const { change } = this;
    if (!change) return;
    this.change = null;
    for (const costume of change.costumes) costume.dispose();
    change.before.dispose();
    this.now.root.visible = true;
  }

  /** Has all shaders made in the background, so that the change does not begin with a frozen picture. */
  private async rehearse({ before, costumes }: Change, { renderer, scene, camera, target }: Workshop): Promise<void> {
    const seen = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const ready = [renderer.compileAsync(this.now.root, camera, scene)];
    for (const costume of costumes) costume.wear();
    ready.push(renderer.compileAsync(this.now.root, camera, scene), renderer.compileAsync(before.root, camera, scene));
    for (const costume of costumes) costume.takeOff();
    renderer.setRenderTarget(seen);
    await Promise.all(ready);
  }
}

function mix(a: Exposure, b: Exposure, t: number): Exposure {
  const between = (from: number, to: number) => from + (to - from) * t;
  return {
    brightness: between(a.brightness, b.brightness),
    glow: between(a.glow, b.glow),
    vignette: between(a.vignette, b.vignette),
    contrast: between(a.contrast, b.contrast),
    shadows: [between(a.shadows[0], b.shadows[0]), between(a.shadows[1], b.shadows[1]), between(a.shadows[2], b.shadows[2])],
  };
}
