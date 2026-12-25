import { Color, Group, InstancedBufferGeometry, InstancedMesh, Vector4, type Material, type Mesh, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { PeopleBuffer } from '../simulation/people.ts';
import type { Front } from './passage.ts';
import type { Exposure, Picture } from './picture.ts';
import type { Emphasis } from './port.ts';
import type { Quality } from './quality.ts';
import { hold, programOf } from './screen.ts';
import type { BoatView, CityTheme, CourseState, FrameInfo, Mood, SelectionState, ThemeInput, ThemeInstance, ThreadState } from './themes/types.ts';

export interface Easel {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly picture: Picture;
}

/** The front crawls past the boat, crosses the streets and then runs for the horizon. */
const PACE = { start: 9, growth: 1.55 } as const;
const HORIZON = 5600;
const radiusAt = (seconds: number): number => PACE.start * (Math.exp(PACE.growth * seconds) - 1);
/** Seconds that a whole change takes. */
const SECONDS = Math.log(HORIZON / PACE.start + 1) / PACE.growth;
/** Milliseconds of a frame that may go into a look nobody sees yet. */
const SPARE = 5;
/** Seconds that a look waits for somebody who has only pointed at its button. */
const PATIENCE = 25;

/** `drawn` ends the work for this frame: the graphics card may have had to build a shader. */
type Step = 'drawn' | undefined;

/** A look on its way. */
interface Coming {
  readonly theme: CityTheme;
  readonly work: Generator<Step, ThemeInstance>;
  made: ThemeInstance | null;
  done: boolean;
  waited: number;
  /** What to do when it is ready. Without it somebody has only shown interest. */
  wish: { readonly mood: Mood; readonly from: { readonly x: number; readonly z: number }; readonly cut: boolean } | null;
}

interface Change {
  readonly before: ThemeInstance;
  readonly front: Front;
  seconds: number;
}

function runThrough<T>(work: Generator<unknown, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/**
 * The look of a city that can become another look while everything goes on. Both looks get the same news from the
 * stage during a change; the city, the boat and the people are the same.
 */
export class Look {
  readonly root = new Group();
  private readonly input: ThemeInput;
  private quality: Quality;
  private mood: Mood;
  private selection: Readonly<SelectionState> | null = null;
  private emphasis: Emphasis | null = null;
  private thread: Readonly<ThreadState> | null = null;
  private people: PeopleBuffer | null = null;
  private boat: Readonly<BoatView> | null = null;
  private course: Readonly<CourseState> | null = null;
  private frame: FrameInfo | null = null;
  private theme: CityTheme;
  private now: ThemeInstance;
  private coming: Coming | null = null;
  private change: Change | null = null;
  private easel: Easel | null = null;


  constructor(theme: CityTheme, input: ThemeInput) {
    this.input = input;
    this.theme = theme;
    this.quality = input.quality;
    this.mood = input.mood;
    this.now = runThrough(theme.build(input));
    this.root.add(this.now.root);
  }

  /** Whether another look has been asked for and is not all there yet. */
  get changing(): boolean {
    return this.change !== null || (this.coming?.wish ?? null) !== null;
  }

  /** Whether frames say little about how fast this device is. */
  get busy(): boolean {
    return this.change !== null || (this.coming !== null && !this.coming.done);
  }

  get wind(): number {
    return this.change && this.change.seconds < 1 ? this.change.before.wind : this.now.wind;
  }

  /** Begins to make a look before anybody has asked for it. */
  expect(theme: CityTheme): void {
    if (theme === this.theme || this.change || this.coming) return;
    this.coming = { theme, work: this.make(theme), made: null, done: false, waited: 0, wish: null };
  }

  /** Changes into a look, from a place outwards or, with `cut`, all at once. The look that goes keeps its hour. */
  become(theme: CityTheme, mood: Mood, from: { readonly x: number; readonly z: number }, cut: boolean): void {
    this.finish();
    if (this.coming && this.coming.theme !== theme) this.forget();
    this.mood = mood;
    if (theme === this.theme) {
      this.forget();
      this.now.setMood(mood, cut);
      return;
    }
    this.expect(theme);
    if (this.coming) this.coming.wish = { mood, from, cut };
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
    // A look that is awaited gets the hour when it is here.
    if (this.coming?.wish) this.coming.wish = { ...this.coming.wish, mood };
    else this.now.setMood(mood, cut);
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
    this.frame = frame;
    const { change, coming } = this;
    if (coming?.done && !coming.wish && (coming.waited += frame.delta) > PATIENCE) this.forget();
    if (change) {
      // A frame that took long must not swallow a street.
      change.seconds += Math.min(frame.delta, 0.05);
      change.front.at.z = radiusAt(change.seconds);
      if (change.seconds >= SECONDS) this.finish();
      else this.tellFront(change);
    }
    this.each((look) => look.update(frame));
  }

  /** Draws the frame, and between two frames a little of the look that is on its way. */
  paint(easel: Easel, seconds: number): void {
    const { renderer, scene, camera, picture } = easel;
    this.work(easel);
    const { change, now } = this;
    if (!change) {
      runThrough(now.prepare({ renderer, scene, camera, width: picture.canvas.width, height: picture.canvas.height }));
      picture.render(scene, camera, now.exposure, seconds);
      return;
    }
    const share = Math.min(1, change.seconds / (SECONDS * 0.62));
    const exposure = mix(change.before.exposure, now.exposure, share * share * (3 - 2 * share));
    picture.renderBoth(scene, camera, change.front, exposure, seconds, (side, canvas) => {
      const look = side ? now : change.before;
      change.before.root.visible = !side;
      now.root.visible = side === 1;
      runThrough(look.prepare({ renderer, scene, camera, width: canvas.width, height: canvas.height }));
    });
    change.before.root.visible = now.root.visible = true;
  }

  dispose(): void {
    this.finish();
    this.forget();
    this.now.dispose();
    this.root.removeFromParent();
  }

  private each(tell: (look: ThemeInstance) => void): void {
    if (this.change) tell(this.change.before);
    tell(this.now);
  }

  /** Tells a new look everything the old one has been told. */
  private brief(look: ThemeInstance): void {
    look.setQuality(this.quality);
    if (this.selection) look.setSelection(this.selection);
    if (this.people) look.setPeople(this.people);
    look.setEmphasis(this.emphasis);
    look.setThread(this.thread);
    look.setBoat(this.boat);
    look.setCourse(this.course);
    if (this.frame) look.update({ ...this.frame, delta: 0 });
  }

  private tellFront({ before, front: { at } }: Change): void {
    before.setFront?.({ at, arriving: false });
    this.now.setFront?.({ at, arriving: true });
  }

  /** Goes on with the look that is on its way for a few milliseconds, and lets it in when it is ready. */
  private work({ renderer, scene, camera, picture }: Easel): void {
    const { coming } = this;
    if (!coming) return;
    if (!coming.done) {
      this.easel = { renderer, scene, camera, picture };
      const until = performance.now() + SPARE;
      for (;;) {
        const step = coming.work.next();
        if (step.done) {
          coming.made = step.value;
          coming.done = true;
          break;
        }
        if (step.value === 'drawn' || performance.now() > until) return;
      }
    }
    const { wish, made } = coming;
    if (!wish || !made) return;
    this.coming = null;
    const before = this.now;
    this.theme = coming.theme;
    this.now = made;
    made.setMood(wish.mood, true);
    this.brief(made);
    made.root.visible = true;
    if (wish.cut) return before.dispose();
    // Squared, a colour is purer, and stays itself when it is bright.
    const accent = new Color(coming.theme.accent);
    this.change = { before, front: { at: new Vector4(wish.from.x, wish.from.z, 0, 0), ember: accent.clone().multiply(accent).multiplyScalar(3.4) }, seconds: 0 };
    this.tellFront(this.change);
  }

  /**
   * Builds a look and draws each of its shaders once where nobody sees it. A graphics card builds a shader for good only when it is drawn
   * for the first time, and the picture stands still for as long as that takes: a tenth of a second for the walls of a house. One in a
   * frame passes unnoticed; all of them together have held the picture for two seconds.
   */
  private *make(theme: CityTheme): Generator<Step, ThemeInstance> {
    const made = yield* theme.build({ ...this.input, quality: this.quality, mood: this.mood });
    made.root.visible = false;
    this.root.add(made.root);
    // Whoever gives up the work from here on has to release the look.
    if (this.coming) this.coming.made = made;
    this.brief(made);
    yield;
    const easel = this.easel;
    if (!easel) return made;
    const { renderer, scene, camera, picture } = easel;
    const drawn = new Map<Material, Mesh>();
    made.root.traverse((object) => {
      const { material } = object as Partial<Mesh>;
      if (material && !Array.isArray(material) && !drawn.has(material)) drawn.set(material, object as Mesh);
    });
    const onSketch = (draw: () => void) => {
      const target = renderer.getRenderTarget();
      renderer.setRenderTarget(picture.sketch);
      draw();
      renderer.setRenderTarget(target);
    };
    for (const [, mesh] of drawn) {
      onSketch(() => renderer.compile(mesh, camera, scene));
      yield;
    }
    for (const [material, mesh] of drawn) {
      if (!hold(renderer, material)) continue;
      while (programOf(renderer, material)?.isReady() === false) yield 'drawn';
      onSketch(() => drawOne(renderer, mesh, camera));
      yield 'drawn';
    }
    made.root.visible = true;
    const others = [this.now.root, ...(this.change ? [this.change.before.root] : [])];
    for (const passes = made.prepare({ renderer, scene, camera, width: picture.canvas.width, height: picture.canvas.height }); ; ) {
      // Between two passes the frame of the visitor is drawn, so each begins as if it was alone.
      others.forEach((root) => (root.visible = false));
      made.root.visible = true;
      const { done } = passes.next();
      others.forEach((root) => (root.visible = true));
      made.root.visible = false;
      if (done) return made;
      yield 'drawn';
    }
  }

  /** Lets go of a look that nobody waits for any more. */
  private forget(): void {
    const { coming } = this;
    this.coming = null;
    coming?.made?.dispose();
  }

  private finish(): void {
    const { change } = this;
    if (!change) return;
    this.change = null;
    this.now.setFront?.(null);
    change.before.dispose();
  }
}

/** One copy of a thing, wherever it is. */
function drawOne(renderer: WebGLRenderer, mesh: Mesh, camera: PerspectiveCamera): void {
  // A project may have none of a thing, say no tests and so no flags.
  if (mesh instanceof InstancedMesh && mesh.instanceMatrix.count === 0) return;
  const copies = mesh instanceof InstancedMesh ? mesh.count : mesh.geometry instanceof InstancedBufferGeometry ? mesh.geometry.instanceCount : 0;
  const limit = (count: number) => {
    if (mesh instanceof InstancedMesh) mesh.count = count;
    else if (mesh.geometry instanceof InstancedBufferGeometry) mesh.geometry.instanceCount = count;
  };
  const { visible, frustumCulled } = mesh;
  mesh.visible = true;
  mesh.frustumCulled = false;
  limit(1);
  renderer.render(mesh as Object3D, camera);
  limit(copies);
  mesh.visible = visible;
  mesh.frustumCulled = frustumCulled;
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
