import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { CityLayout } from '../domain/types.ts';
import { Clearance } from '../layout/clearance.ts';
import { QUAY_Y } from '../layout/metrics.ts';
import { headingAlong, pointAlong, routeBetween, type Route } from '../layout/route.ts';
import { FixedClock } from '../simulation/clock.ts';
import { Courier } from '../simulation/courier.ts';
import { createPeople, PERSON, type PeopleBuffer } from '../simulation/people.ts';
import { Residents } from '../simulation/residents.ts';
import { Voyage } from '../simulation/voyage.ts';
import { CameraRig } from './camera.ts';
import { listen } from './input.ts';
import { Labels } from './labels.ts';
import { Look } from './look.ts';
import { Picture } from './picture.ts';
import type { Emphasis, Stage, StageEvents, VoyageReport } from './port.ts';
import { CROWD, drawnRatio, powerOf, QualityGovernor } from './quality.ts';
import { seesAs } from './themes/flock.ts';
import { bringTheme, themeNamed } from './themes/index.ts';
import type { BoatView, CourseState, Mood, SelectionState } from './themes/types.ts';
import { answerPose, cityPose, invitationPose, landingAnchor, landingPose, routePose, thresholdPose } from './viewpoints.ts';

export { bringTheme };

interface City {
  readonly layout: CityLayout;
  readonly clearance: Clearance;
  readonly theme: Look;
  readonly residents: Residents;
  readonly voyage: Voyage;
}

export interface StageOptions {
  readonly canvas: HTMLCanvasElement;
  readonly labels: HTMLElement;
  readonly look: string;
  readonly compact: boolean;
  readonly reducedMotion: boolean;
  readonly mood: Mood;
  readonly events: StageEvents;
}

/** In the first frames of a city shaders are built and textures uploaded. */
const SETTLING = 20;
/** A phone shows up to 120 pictures a second. Sixty that come evenly look better than ninety that do not, and leave it cool. */
const TOO_SOON = 10.5;

/** Pixels along the longer side of a photo. */
const POSTER = 3840;

function cardOf(renderer: WebGLRenderer): string {
  const context = renderer.getContext();
  const info = context.getExtension('WEBGL_debug_renderer_info');
  return String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
}

/** Everything of an answer that can be seen, as text. */
const keyOf = (answer: Emphasis | null): string => (answer ? JSON.stringify([[...answer.focus], [...answer.around], answer.links, answer.pins, [...answer.notes]]) : '');

/** Owns the renderer, the frame loop and everything that must be released. Knows nothing about files or history. */
export function createStage({ canvas, labels: labelHost, look: firstLook, compact, reducedMotion, mood: firstMood, events }: StageOptions): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  // The check waits for the whole queue of the graphics process, which freezes the picture for a second.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  // A frame is several passes; the numbers are those of all of them together.
  renderer.info.autoReset = false;
  renderer.autoClear = false;
  const picture = new Picture(renderer);
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.4, 5200);
  seesAs(camera, 'eye');
  const rig = new CameraRig(camera);
  const card = cardOf(renderer);
  const power = powerOf(card);
  const software = power === 'software';
  const governor = new QualityGovernor(compact, power);
  const easel = { renderer, scene, camera, picture };
  const labels = new Labels(labelHost, (parcel) => events.onPick(parcel), () => events.onBoard());
  const people: PeopleBuffer = createPeople(CROWD + 1);
  const clock = new FixedClock();
  const selection: SelectionState = { selected: null, hovered: null, invited: null, seam: 0 };
  const ray = new Vector3();
  const point = { x: 0, y: 0, z: 0 };

  let city: City | null = null;
  let courier: Courier | null = null;
  let thread: { route: Route; lit: number } | null = null;
  const boat: BoatView = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, speed: 0, power: 0, rudder: 0 };
  let course: CourseState | null = null;
  let aboard = false;
  let mood = firstMood;
  let look = firstLook;
  let lastReport: VoyageReport | null = null;
  let sinceReport = 0;
  let answer: Emphasis | null = null;
  /** The camera shows the answer and nobody has moved it since. */
  let framed = false;
  let insets: readonly [number, number] = [0, 0];
  let still = reducedMotion;
  let time = 0;
  let previous = 0;
  let request = 0;
  let frames = 0;
  /** Milliseconds that the page itself needs for a frame, on the average. */
  let script = 0;
  /** Frames since the city was built. */
  let settled = 0;
  let ready = false;
  let showDistricts = false;
  /** The boat at anchor waits for somebody to step aboard. */
  let offered = false;
  let size = { width: 1, height: 1 };
  let calls = 0;
  /** Those who wait for the next picture as a file. */
  let sitters: ((photo: Blob | null) => void)[] = [];
  let triangles = 0;

  const aspect = () => size.width / size.height;

  /** A canvas is empty from the moment it gets a new size until it is drawn, so the size changes only right before a drawing. */
  let fits = false;

  function measure(): void {
    size = { width: Math.max(1, canvas.clientWidth), height: Math.max(1, canvas.clientHeight) };
    fits = false;
  }

  /** Pixels drawn for one pixel of the page. */
  let ratio = 1;

  /**
   * The canvas keeps every pixel of the screen whatever the quality is, so that the picture and not the browser decides how it is enlarged.
   * Only a processor that draws by itself has no time for that.
   */
  function fit(photo?: number): void {
    const { width, height } = size;
    const screen = window.devicePixelRatio || 1;
    ratio = photo ?? (software ? governor.scale * 2 : drawnRatio(width, height, screen, governor.scale));
    const shown = photo ?? (software ? ratio : Math.min(2, screen));
    if (renderer.getPixelRatio() !== shown || canvas.width !== Math.floor(width * shown) || canvas.height !== Math.floor(height * shown)) {
      renderer.setPixelRatio(shown);
      renderer.setSize(width, height, false);
    }
    picture.resize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)), governor.quality);
    fits = true;
  }

  function select(change: Partial<SelectionState>): void {
    Object.assign(selection, change);
    if (!city) return;
    city.theme.setSelection(selection);
    const { parcels } = city.layout;
    labels.sign('invited', selection.invited === null ? null : (parcels[selection.invited] ?? null));
    const hovered = selection.hovered === selection.invited || selection.hovered === selection.selected ? null : selection.hovered;
    labels.sign('hovered', hovered === null ? null : (parcels[hovered] ?? null));
  }

  function draw(now: number): void {
    request = requestAnimationFrame(draw);
    if (governor.thrifty && previous !== 0 && now - previous < TOO_SOON) return;
    const began = performance.now();
    const delta = previous === 0 ? 1 / 60 : Math.min(0.25, (now - previous) / 1000);
    previous = now;
    if (!city) return;
    if (sitters.length > 0) fit(posterRatio());
    else if (!fits) fit();
    const { voyage } = city;
    const moving = !still || aboard;
    if (moving) time += delta;
    if (moving) {
      let ahead = -Math.min(delta, 0.25);
      clock.advance(delta, (step) => {
        if (!still) city?.residents.step(step);
        voyage.step(step, time + (ahead += step), aboard);
      });
    }
    placeBoat(city);
    if (aboard) {
      const target = selection.selected === null ? undefined : city.layout.parcels[selection.selected];
      const there = target !== undefined && voyage.status === 'arrived';
      rig.sight(there ? Math.atan2(target.x - boat.x, target.z - boat.z) : null, still);
      // At the pier the name on the wall takes over.
      labels.sign('target', there ? null : (target ?? null));
    }
    rig.update(delta, aspect(), size.width, size.height);
    city.residents.write(people);
    people.count = Math.max(1, Math.round(people.count * governor.quality.crowd));
    if (courier) placeCourier(courier);
    if (thread && courier) {
      thread.lit = courier.distance;
      city.theme.setThread(thread);
    }
    city.theme.setPeople(people);
    city.theme.update({
      time,
      delta,
      eye: camera.position,
      pixelsPerRadian: (size.height * ratio) / ((camera.fov * Math.PI) / 180),
    });
    renderer.info.reset();
    city.theme.paint(easel, still ? 0 : time);
    if (sitters.length > 0) develop();
    if (aboard) report(voyage, delta);
    calls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    if (offered) labels.boat(boat);
    labels.update(camera, size.width, size.height, showDistricts);
    frames++;
    if (!ready) {
      ready = true;
      events.onReady();
    }
    script += (performance.now() - began - script) * 0.05;
    // Neither the first frames of a city nor two looks at once say anything about the next minute.
    if (fits && !city.theme.busy && ++settled > SETTLING) {
      const { quality } = governor;
      if (governor.sample(delta)) fits = false;
      if (governor.quality !== quality) city.theme.setQuality(governor.quality);
    }
  }

  /** Wide enough for a large screen. A phone gives as much as its own screen can show. */
  function posterRatio(): number {
    const now = Math.min(2, window.devicePixelRatio || 1);
    return compact ? Math.max(now, Math.min(3, window.devicePixelRatio || 1)) : Math.max(now, Math.min(POSTER, renderer.capabilities.maxTextureSize) / Math.max(size.width, size.height));
  }

  /** Must run right after a drawing: the canvas is empty again as soon as the browser has shown it. */
  function develop(): void {
    const waiting = sitters;
    sitters = [];
    canvas.toBlob((photo) => waiting.forEach((take) => take(photo)), 'image/png');
    fits = false;
  }

  /** Hands the boat and its course to the theme. */
  function placeBoat({ voyage, theme }: City): void {
    const { boat: hull } = voyage;
    voyage.sea.wind = theme.wind;
    Object.assign(boat, { x: hull.x, y: hull.heave, z: hull.z, heading: hull.heading, pitch: hull.pitch, roll: hull.roll });
    Object.assign(boat, { speed: hull.speed, power: hull.power, rudder: hull.rudder });
    theme.setBoat(boat);
    if (course?.course !== voyage.course) course = voyage.course && { course: voyage.course, progress: 0 };
    if (course) course.progress = voyage.progress;
    theme.setCourse(aboard ? course : null);
  }

  function report(voyage: Voyage, delta: number): void {
    sinceReport += delta;
    if (sinceReport < 0.2) return;
    sinceReport = 0;
    const news: VoyageReport = {
      knots: Math.round(Math.abs(voyage.boat.speed) * 1.944),
      power: Math.round(Math.abs(voyage.boat.power) * 10) / 10,
      autopilot: voyage.autopilot,
      course: voyage.status,
      remaining: Math.round(voyage.remaining / 10) * 10,
      alongside: voyage.alongside,
      x: Math.round(voyage.boat.x),
      z: Math.round(voyage.boat.z),
      heading: Math.round(voyage.boat.heading * 20) / 20,
    };
    if (lastReport && (Object.keys(news) as (keyof VoyageReport)[]).every((key) => news[key] === lastReport?.[key])) return;
    lastReport = news;
    events.onVoyage(news);
  }

  /** Takes the invitation away at once: a slow frame must not leave it beside the button of the next screen. */
  const withdraw = () => {
    offered = false;
    labels.boat(null);
  };

  const goAshore = () => {
    aboard = false;
    withdraw();
    lastReport = null;
    city?.voyage.drop();
  };

  /** The courier is the last person in the buffer and the only one with a lantern of rank two. */
  function placeCourier(who: Courier): void {
    const base = people.count * PERSON.stride;
    pointAlong(who.route, who.distance, point);
    people.data[base + PERSON.x] = point.x;
    people.data[base + PERSON.y] = point.y;
    people.data[base + PERSON.z] = point.z;
    people.data[base + PERSON.heading] = headingAlong(who.route, who.distance);
    people.data[base + PERSON.phase] = who.distance * 1.15;
    people.data[base + PERSON.gait] = who.arrived ? 0 : 1.15;
    people.data[base + PERSON.presence] = 1;
    people.data[base + PERSON.light] = 2;
    people.count++;
  }

  const start = () => {
    if (request === 0 && !document.hidden) {
      previous = 0;
      request = requestAnimationFrame(draw);
    }
  };
  const halt = () => {
    cancelAnimationFrame(request);
    request = 0;
  };

  const listeners = new AbortController();
  document.addEventListener('visibilitychange', () => (document.hidden ? halt() : start()), { signal: listeners.signal });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    halt();
    events.onLost();
  }, { signal: listeners.signal });
  const observer = new ResizeObserver(measure);
  observer.observe(canvas);

  const pickAt = (x: number, y: number): number | null => {
    if (!city) return null;
    const box = canvas.getBoundingClientRect();
    ray.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2, 0.5).unproject(camera).sub(camera.position);
    return city.clearance.pick(camera.position, ray);
  };
  const unlisten = listen(canvas, rig, {
    onTap: (x, y) => {
      const parcel = pickAt(x, y);
      if (parcel !== null) events.onPick(parcel);
    },
    onHover: (x, y) => {
      const parcel = pickAt(x, y);
      canvas.style.cursor = parcel === null ? 'grab' : 'pointer';
      if (parcel !== selection.hovered) select({ hovered: parcel });
    },
    onLeave: () => selection.hovered !== null && select({ hovered: null }),
    onGrab: () => {
      framed = false;
      if (!rig.release()) return;
      if (!courier && selection.selected !== null) select({ seam: 1 });
      events.onTakeover();
    },
  });

  /** The answer as a picture. Neighbours come into it only while they are few. */
  const viewOfAnswer = (layout: CityLayout) => {
    const pick = (indices: Iterable<number>) => [...indices].flatMap((index) => layout.parcels[index] ?? []);
    const focus = pick(answer?.focus.keys() ?? []);
    const around = pick(answer?.around ?? []);
    const shown = around.length <= 40 ? [...focus, ...around] : focus;
    return shown.length === 0 ? cityPose(layout, aspect()) : answerPose(shown, aspect(), insets);
  };

  const reframe = () => {
    if (!framed || !city) return;
    if (still) rig.cut(viewOfAnswer(city.layout));
    else rig.fly(viewOfAnswer(city.layout), undefined, 1.15);
  };

  const dropCity = () => {
    if (!city) return;
    goAshore();
    city.theme.dispose();
    labels.clear();
    city = null;
    answer = null;
    courier = null;
    thread = null;
  };

  const endJourney = () => {
    if (courier && thread) city?.theme.setThread({ ...thread, lit: thread.route.length });
    courier = null;
    labels.sign('target', null);
  };

  measure();
  fit();
  start();

  return {
    loadCity(layout, marks) {
      dropCity();
      settled = 0;
      const clearance = new Clearance(layout);
      const instance = new Look(themeNamed(look), { layout, marks, quality: governor.quality, mood });
      scene.add(instance.root);
      city = { layout, clearance, theme: instance, residents: new Residents(layout, clearance, CROWD), voyage: new Voyage(layout) };
      rig.setCity(layout, clearance);
      labels.setCity(layout);
      Object.assign(selection, { selected: null, hovered: null, invited: null, seam: 0 });
      instance.setSelection(selection);
    },

    setEmphasis(next) {
      // The same answer comes again with every step of the visitor. Its light must not start anew.
      if (!city || keyOf(answer) === keyOf(next)) return;
      answer = next;
      city.theme.setEmphasis(next);
      labels.answer(next, city.layout.parcels);
      if (next) reframe();
    },

    landing(cut) {
      if (!city) return;
      framed = false;
      endJourney();
      goAshore();
      offered = true;
      const anchor = landingAnchor(city.layout, aspect());
      city.voyage.anchor(anchor.x, anchor.z, anchor.heading);
      this.clearThread();
      showDistricts = false;
      select({ selected: null, hovered: null, invited: null, seam: 0 });
      const pose = landingPose(city.layout, aspect());
      if (cut || still) rig.cut(pose);
      else rig.fly(pose);
    },

    overview(invited, view, cut) {
      if (!city) return;
      endJourney();
      goAshore();
      showDistricts = true;
      select({ selected: null, invited, seam: 0 });
      const parcel = invited === null ? undefined : city.layout.parcels[invited];
      framed = view === 'answer';
      const pose =
        typeof view === 'object' ? view
          : view === 'answer' ? viewOfAnswer(city.layout)
            : view === 'invitation' && parcel ? invitationPose(parcel) : cityPose(city.layout, aspect());
      if (cut || still) rig.cut(pose);
      else rig.fly(pose, undefined, 1.15);
    },

    approach(index, pose, cut, done) {
      const parcel = city?.layout.parcels[index];
      if (!parcel) return done();
      framed = false;
      endJourney();
      goAshore();
      showDistricts = false;
      select({ selected: index, invited: null, hovered: null, seam: 0 });
      const arrive = () => {
        select({ seam: 1 });
        done();
      };
      const view = pose ?? thresholdPose(parcel);
      if (cut || still) {
        rig.cut(view);
        arrive();
      } else {
        rig.fly(view, arrive);
      }
    },

    transit(from, to, done) {
      if (!city) return false;
      const target = city.layout.parcels[to];
      const route = routeBetween(city.layout, city.clearance, from, to);
      if (!route || !target || route.length < 1) return false;
      framed = false;
      endJourney();
      showDistricts = false;
      courier = new Courier(route);
      thread = { route, lit: 0 };
      select({ selected: to, invited: null, hovered: null, seam: 0 });
      if (still) {
        endJourney();
        rig.cut(thresholdPose(target));
        select({ seam: 1 });
        done();
        return true;
      }
      labels.sign('target', target);
      rig.follow(courier, thresholdPose(target), () => {
        endJourney();
        select({ seam: 1 });
        done();
      });
      return true;
    },

    sail(from, to, cut) {
      if (!city) return;
      framed = false;
      const { voyage, layout: { parcels } } = city;
      const [start, target] = [from === null ? undefined : parcels[from], to === null ? undefined : parcels[to]];
      endJourney();
      this.clearThread();
      showDistricts = true;
      select({ selected: to, invited: null, hovered: null, seam: 0 });
      const board = () => {
        if (target) voyage.setCourse(target);
        else voyage.drop();
        if (still && target) voyage.hurry();
      };
      if (aboard) return board();
      if (start) voyage.moorAt(start);
      else voyage.home();
      aboard = true;
      withdraw();
      placeBoat(city);
      const embark = () => {
        board();
        if (city) placeBoat(city);
        rig.chase(boat);
      };
      if (cut || still) {
        embark();
      } else {
        rig.fly(rig.boarding(boat), embark, 0.8);
      }
    },

    steer: (throttle, rudder) => city?.voyage.steer(throttle, rudder),
    engageAutopilot: () => city?.voyage.engage(),
    hurry: () => city?.voyage.hurry(),
    setMood(next) {
      mood = next;
      city?.theme.setMood(next, still);
    },

    bringLook: bringTheme,

    async expectLook(next) {
      await bringTheme(next);
      city?.theme.expect(themeNamed(next));
    },

    setLook(next, hour) {
      look = next;
      mood = hour;
      if (!city) return;
      const { x, z } = aboard || offered ? boat : rig.settledPose;
      const weak = governor.quality.tier === 0;
      city.theme.become(themeNamed(next), hour, { x, z }, still || weak);
    },

    resume: () => rig.resume(),

    showRoute() {
      if (!thread || !city) return false;
      thread.lit = thread.route.length;
      city.theme.setThread(thread);
      showDistricts = true;
      const view = routePose(thread.route, aspect());
      if (still) rig.cut(view);
      else rig.fly(view);
      return true;
    },

    clearThread() {
      thread = null;
      city?.theme.setThread(null);
    },

    photograph: () => new Promise((resolve) => (city && request !== 0 ? sitters.push(resolve) : resolve(null))),
    pose: () => rig.settledPose,
    setInsets(right, bottom) {
      const changed = insets[0] !== right || insets[1] !== bottom;
      insets = [right, bottom];
      rig.setInsets(right, bottom);
      if (changed) reframe();
    },
    setReducedMotion: (reduced) => (still = reduced),

    seamOnScreen() {
      const parcel = selection.selected === null ? undefined : city?.layout.parcels[selection.selected];
      if (!parcel) return null;
      const p = ray.set(parcel.door.x, QUAY_Y + 2, parcel.door.z).project(camera);
      if (p.z > 1) return null;
      return { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height };
    },

    probe: () => ({
      pose: rig.pose,
      drawCalls: calls,
      triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      tier: governor.quality.tier,
      pixelRatio: ratio,
      frames,
      card,
      script,
      changing: city?.theme.changing ?? false,
    }),

    dispose() {
      halt();
      for (const take of sitters) take(null);
      unlisten();
      listeners.abort();
      observer.disconnect();
      dropCity();
      picture.dispose();
      renderer.dispose();
    },
  };
}
