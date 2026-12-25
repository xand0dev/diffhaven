import { landingLine, readDocument, resolveAgain } from '../code/document.ts';
import { NO_ALIASES, type Aliases } from '../code/aliases.ts';
import { buildGraph, directUsers } from '../code/graph.ts';
import { guide } from '../code/guide.ts';
import { review } from '../code/impact.ts';
import { createResolver, type Resolver } from '../code/resolve.ts';
import { isAbort, SourceError } from '../domain/errors.ts';
import { folderOf } from '../domain/paths.ts';
import { DEMO_REF, refKey } from '../domain/repo-ref.ts';
import type { ImportEdge, RepoRef, Snapshot, SnapshotSource } from '../domain/types.ts';
import { BUDGET, planCity } from '../layout/index.ts';
import { landsAt, quartersAt } from '../layout/signposts.ts';
import type { Mood, Stage, VoyageReport } from '../scene/port.ts';
import type { AnswerStore } from '../source/cache.ts';
import { formatAddress, parseAddress, type Address } from './address.ts';
import { nearbyAliases, survey } from './atlas.ts';
import { emphasisOf } from './emphasis.ts';
import { NO_VIEW, type View, type Visits } from './history.ts';
import type { FactReader } from './reader.ts';
import { HOURS, IDLE, INITIAL, opening, type AppState, type City, type Failure, type Look, type OpenFile, type Voyage } from './state.ts';
import { Store } from './store.ts';
import { summaryOf } from './summary.ts';
import { nextStop, tourOf } from './tour.ts';

type CityAddress = Extract<Address, { kind: 'city' }>;
type Place = Exclude<Address, { kind: 'invalid' }>;

/** The import a visitor follows from one file to another. */
interface Travel {
  readonly from: string;
  readonly names: readonly string[];
}

export interface ControllerOptions {
  readonly demo: SnapshotSource;
  readonly github: SnapshotSource;
  readonly visits: Visits;
  /** Where facts about whole projects are kept between visits. */
  readonly store: AnswerStore;
  readonly reader: () => FactReader;
  readonly compact: boolean;
  readonly reducedMotion: boolean;
}

/**
 * Decides where the visitor is. The address is the only truth about the place; the scene and the panel follow it.
 * Every move aborts the one before it, so an answer that comes late has nobody to report to.
 */
export class Controller {
  readonly store = new Store<AppState>(INITIAL);
  private readonly options: ControllerOptions;
  private stage: Stage | null = null;
  private inScene: City | null = null;
  private readonly aliases = new Map<string, Aliases>();
  private surveying: { readonly city: City; readonly abort: AbortController } | null = null;
  private move = new AbortController();
  private readonly seen = new WeakSet<City>();
  /** The look that was asked for last. */
  private wanted: Look | null = null;
  private still: boolean;
  /** The building that the visitor was in last. The boat waits at its pier. */
  private ashore: string | null = null;
  /** The visitor came to the open file over water, so the next stop is a voyage too. */
  private byBoat = false;
  private scrollTop: number | null = null;
  private insets: readonly [number, number] = [0, 0];

  constructor(options: ControllerOptions) {
    this.options = options;
    this.still = options.reducedMotion;
  }

  start(): void {
    this.options.visits.onReturn(() => this.show(this.options.visits.current().view));
    this.show(this.options.visits.current().view);
  }

  // Intentions of the visitor

  openRepository(ref: RepoRef, pull: number | null = null): void {
    this.go({ kind: 'city', ref, commitSha: null, path: null, line: null, ...(pull !== null && { pull }) });
  }

  openDemo(): void {
    this.openRepository(DEMO_REF);
  }

  /** The bundled pull request, which is unfinished on purpose. */
  openDemoChange(): void {
    this.openRepository(DEMO_REF, 1);
  }

  /** The shortest way to the helm: the demo port, seen from the water. */
  sailDemo(): void {
    this.go({ kind: 'city', ref: DEMO_REF, commitSha: null, path: null, line: null, sail: true });
  }

  openFile(path: string, line: number | null = null): void {
    const { city, file, panel, voyage } = this.state;
    if (!city || (file?.path === path && panel && line === null)) return;
    if (voyage) return this.sailTo(path);
    this.byBoat = false;
    this.go(placeIn(city, path, line));
  }

  /** Shows on the whole city who imports a file. */
  askUsers(path: string): void {
    const { city } = this.state;
    if (city) this.go({ ...placeIn(city, path, null), view: 'users' });
  }

  /** Shows a first walk through the project. */
  askStart(): void {
    const { city, lens } = this.state;
    if (city && lens?.kind !== 'start') this.go({ ...placeIn(city, null, null), view: 'start' });
  }

  /** On to the next file of the route, the way the visitor travels already. */
  openNext(): void {
    const { city, file, visited } = this.state;
    const tour = tourOf(this.state);
    const next = tour && nextStop(tour, file?.path ?? this.ashore, visited);
    if (!city || !next) return;
    if (this.byBoat && this.stage) this.go({ ...placeIn(city, next, null), sail: true });
    else this.openFile(next);
  }

  /** Reads the imports again after the network failed or GitHub asked for a pause. */
  resurvey(): void {
    const { city, survey: { status } } = this.state;
    if (!city || status === 'reading') return;
    this.surveying = null;
    void this.learn(city);
  }

  /** Leaves the shore. Without a destination the way is open. */
  takeBoat(to: string | null = null): void {
    const { city, voyage } = this.state;
    if (city && !voyage && this.stage) this.go({ ...placeIn(city, to, null), sail: true });
  }

  /** Another destination is the same voyage, so one step back still leaves the boat. */
  sailTo(path: string): void {
    const { city, voyage } = this.state;
    if (city && voyage && voyage.to !== path) this.go({ ...placeIn(city, path, null), sail: true }, null, true);
  }

  /** At the destination its file opens; at any other pier the visitor chooses among the files of the quarters it serves. */
  moor(): void {
    const { city, voyage } = this.state;
    const island = voyage?.report?.alongside;
    if (!city || !voyage || island === null || island === undefined) return;
    const { layout } = city;
    if (voyage.to !== null && landsAt(layout, island, layout.parcelByPath.get(voyage.to) ?? -1)) return this.goAshore(voyage.to);
    const paths = quartersAt(layout, island).flatMap(({ parcels }) => parcels.flatMap((index) => layout.parcels[index]?.paths ?? []));
    this.store.set({ group: { label: layout.islands[island]?.label ?? '', paths, ashore: true } });
  }

  goAshore(path: string): void {
    const { city } = this.state;
    if (!city) return;
    this.byBoat = true;
    this.go(placeIn(city, path, null));
  }

  steer(throttle: number, rudder: number): void {
    this.stage?.steer(throttle, rudder);
  }

  engageAutopilot(): void {
    this.stage?.engageAutopilot();
  }

  /** Ends the way to the destination at once. */
  hurry(): void {
    this.stage?.hurry();
  }

  setMood(mood: Mood): void {
    this.store.set({ mood });
    this.stage?.setMood(mood);
  }

  /** What the visitor sees, without the interface, as a file with a name that tells what it shows. */
  async photograph(): Promise<{ readonly photo: Blob; readonly name: string } | null> {
    const photo = (await this.stage?.photograph()) ?? null;
    const { city, look, mood } = this.state;
    const ref = city?.snapshot.ref;
    return photo && { photo, name: `${['diffhaven', ref?.kind === 'github' ? ref.name : 'demo', look, mood].join('-')}.png` };
  }

  /** The scene may have to fetch a look first. Until it is here nothing changes, and without a network nothing will. */
  async setLook(look: Look): Promise<void> {
    this.wanted = look;
    try {
      await this.stage?.bringLook(look);
    } catch {
      return;
    }
    if (this.wanted !== look) return;
    const { look: before, mood: hour } = this.state;
    const mood = HOURS[look][HOURS[before].indexOf(hour)] ?? HOURS[look][0];
    this.store.set({ look, mood });
    this.stage?.setLook(look, mood);
  }

  /** Somebody points at the button of a look. What can be made ready is made ready. */
  expectLook(look: Look): void {
    if (look !== this.state.look) void this.stage?.expectLook(look).catch(() => undefined);
  }

  follow(edge: ImportEdge, path: string): void {
    const { city, file } = this.state;
    if (!city || !file) return;
    // The place to come back to is the line of the import, not wherever the file was opened.
    this.selectLine(edge.range.line);
    this.go(placeIn(city, path, null), { from: file.path, names: edge.names });
  }

  openOverview(): void {
    const { city } = this.state;
    if (city) this.go(placeIn(city, null, null));
  }

  openLanding(): void {
    this.go({ kind: 'landing' });
  }

  openCurrentVersion(): void {
    const address = parseAddress(this.options.visits.current().hash);
    if (address.kind === 'city') this.go({ ...address, commitSha: null, line: null });
  }

  /** One way back for the button, the Escape key and the browser. */
  back(): void {
    const { group, city, file, lens } = this.state;
    if (group) this.store.set({ group: null });
    else if (this.options.visits.current().view.depth > 0) this.options.visits.back();
    else this.go(city && (file || lens) ? placeIn(city, null, null) : { kind: 'landing' }, null, true);
  }

  retry(): void {
    this.show({ ...this.options.visits.current().view, pose: null });
  }

  selectLine(line: number): void {
    const { city, file } = this.state;
    if (!city || !file) return;
    this.store.set({ file: { ...file, line } });
    this.remember(formatAddress(placeIn(city, file.path, line)));
  }

  showRoute(): void {
    const { journey, file } = this.state;
    if (!journey?.walked || !file || !this.stage) return;
    this.remember();
    const { hash, view } = this.options.visits.current();
    this.options.visits.push(hash, { ...NO_VIEW, depth: view.depth + 1, route: true });
    this.viewRoute();
  }

  skip(): void {
    const { city, file, motion } = this.state;
    const parcel = file && city?.layout.parcelByPath.get(file.path);
    if (motion === 'still' || parcel === undefined || parcel === null) return;
    this.stage?.approach(parcel, null, true, this.guard(() => this.arrive()));
  }

  resume(): void {
    if (this.state.motion !== 'paused') return;
    this.store.set({ motion: 'transit' });
    this.stage?.resume();
  }

  pick(parcel: number): void {
    const target = this.state.phase === 'city' ? this.state.city?.layout.parcels[parcel] : undefined;
    if (!target) return;
    const [only] = target.paths;
    if (target.paths.length === 1 && only !== undefined) this.openFile(only);
    else this.store.set({ group: { label: target.label, paths: target.paths } });
  }

  async loadFolder(path: string): Promise<void> {
    const { city } = this.state;
    if (!city || this.state.folder?.status === 'loading') return;
    const { signal } = this.move;
    this.store.set({ folder: { path, status: 'loading' } });
    try {
      const snapshot = await this.sourceOf(city.snapshot.ref).loadFolder(city.snapshot, path, signal);
      signal.throwIfAborted();
      this.surveying?.abort.abort();
      this.surveying = null;
      this.store.set({ folder: null, city: this.plan(snapshot), survey: IDLE, atlas: null, guide: null, review: null });
      this.show({ ...this.options.visits.current().view, pose: null });
    } catch (error) {
      if (!isAbort(error)) this.store.set({ folder: { path, status: 'failed' } });
      else if (this.state.folder?.path === path) this.store.set({ folder: null });
    }
  }

  async copyLink(): Promise<void> {
    const link = window.location.href;
    try {
      await navigator.clipboard.writeText(link);
      this.store.set({ notice: { kind: 'copied', what: 'link' } });
    } catch {
      this.store.set({ notice: { kind: 'copy-by-hand', link } });
    }
  }

  /** The map in words, for a comment under the pull request. */
  async copySummary(): Promise<void> {
    const { city, review: order, atlas } = this.state;
    const change = city?.snapshot.change;
    if (!change || !order) return;
    const link = `${window.location.href.split('#')[0]}${formatAddress(placeIn(city, null, null))}`;
    try {
      await navigator.clipboard.writeText(summaryOf(change, order, atlas, link));
      this.store.set({ notice: { kind: 'copied', what: 'summary' } });
    } catch {
      this.store.set({ notice: { kind: 'copy-by-hand', link } });
    }
  }

  dismissNotice(): void {
    this.store.set({ notice: null });
  }

  // Reports of the interface

  reportScroll(top: number): void {
    this.scrollTop = top;
  }

  /** Writes the viewpoint into the current history entry, so that a reload or a return finds it. */
  remember(hash = this.options.visits.current().hash): void {
    const { view } = this.options.visits.current();
    this.options.visits.replace(hash, {
      ...view,
      scrollTop: this.state.panel ? this.scrollTop : view.scrollTop,
      pose: this.stage?.pose() ?? view.pose,
    });
  }

  setInsets(right: number, bottom: number): void {
    this.insets = [right, bottom];
    this.stage?.setInsets(right, bottom);
  }

  setReducedMotion(reduced: boolean): void {
    this.still = reduced;
    this.stage?.setReducedMotion(reduced);
  }

  seam(): { x: number; y: number } | null {
    return this.still ? null : (this.stage?.seamOnScreen() ?? null);
  }

  // Reports of the scene

  attachStage(stage: Stage): void {
    this.stage = stage;
    stage.setInsets(...this.insets);
    stage.setReducedMotion(this.still);
    this.place(this.options.visits.current().view, true);
  }

  sceneReady(): void {
    this.store.set({ scene: 'ready' });
  }

  loseStage(): void {
    this.stage?.dispose();
    this.stage = null;
    this.inScene = null;
    this.store.set({ scene: 'absent' });
    if (this.state.voyage) this.show(this.options.visits.current().view);
    else if (this.state.file) this.arrive();
  }

  reportVoyage(report: VoyageReport): void {
    const { voyage } = this.state;
    if (voyage) this.store.set({ voyage: { ...voyage, report } });
  }

  takenOver(): void {
    const { motion } = this.state;
    if (motion === 'transit') this.store.set({ motion: 'paused' });
    else if (motion === 'approach') this.arrive();
  }

  // The course of a visit

  private get state(): AppState {
    return this.store.get();
  }

  private go(place: Place, travel: Travel | null = null, replace = false): void {
    const { visits } = this.options;
    this.remember();
    const { depth } = visits.current().view;
    if (replace) visits.replace(formatAddress(place), { ...NO_VIEW, depth });
    else visits.push(formatAddress(place), { ...NO_VIEW, depth: depth + 1 });
    this.show(NO_VIEW, travel);
  }

  /** Brings everything to the place that the address names. */
  private show(view: View, travel: Travel | null = null): void {
    this.move.abort();
    this.move = new AbortController();
    this.scrollTop = view.scrollTop;
    this.store.set({ group: null, notice: null, folder: null, routeView: false, failure: null, stage: null });
    const address = parseAddress(this.options.visits.current().hash);
    if (address.kind !== 'city' || !address.sail || this.state.scene === 'absent') this.store.set({ voyage: null });
    if (address.kind !== 'city' || !this.state.city || !isIn(this.state.city, address)) this.forget();
    if (address.kind === 'invalid') {
      this.store.set({ phase: 'failed', target: null, file: null, panel: false, motion: 'still', failure: { kind: 'invalid-link', resetAt: null } });
    } else if (address.kind === 'landing') {
      this.store.set({ phase: 'landing', city: null, file: null, panel: false, motion: 'still', journey: null });
      void this.dressLanding();
    } else if (this.state.city && isIn(this.state.city, address)) {
      this.enter(address, view, travel);
    } else {
      void this.load(address, view);
    }
  }

  /** The landing is the demo port itself, seen from the water. */
  private async dressLanding(): Promise<void> {
    if (!this.stage) return;
    const { signal } = this.move;
    const cut = this.inScene === null;
    try {
      if (this.inScene?.snapshot.ref.kind !== 'demo') {
        const snapshot = await this.options.demo.load({ ref: DEMO_REF, commitSha: null }, signal, () => undefined);
        signal.throwIfAborted();
        this.furnish(this.plan(snapshot));
      }
      this.stage.landing(cut);
    } catch {
      // The still picture stays. The address field does not depend on the scene.
    }
  }

  private async load(address: CityAddress, view: View): Promise<void> {
    const { signal } = this.move;
    const { visits } = this.options;
    const pinned = address.commitSha !== null;
    this.store.set({
      phase: 'loading', target: { ref: address.ref, pinned, pull: address.pull ?? null }, city: null, file: null, panel: false, motion: 'still', journey: null,
    });
    try {
      const report = (stage: AppState['stage']) => !signal.aborted && this.store.set({ stage });
      const snapshot = await this.sourceOf(address.ref).load(address, signal, report);
      signal.throwIfAborted();
      this.store.set({ stage: 'plan' });
      // One turn of the event loop lets the name of the stage appear before the plan takes the thread.
      await new Promise((resolve) => setTimeout(resolve));
      signal.throwIfAborted();
      const city = this.plan(snapshot);
      const pin = { ...placeIn(city, address.path, address.line), ...(address.sail && { sail: true }), ...(address.view && { view: address.view }) };
      visits.replace(formatAddress(pin), visits.current().view);
      this.store.set({ phase: 'city', city, target: null, stage: null });
      this.enter(pin, view, null);
    } catch (error) {
      if (!signal.aborted) this.store.set({ phase: 'failed', stage: null, failure: toFailure(error) });
    }
  }

  private enter(address: CityAddress, view: View, travel: Travel | null): void {
    const { city, file, panel } = this.state;
    if (!city) return;
    this.store.set({ phase: 'city', lens: null });
    const record = address.path === null ? undefined : city.snapshot.files.find((item) => item.path === address.path);
    if (address.path !== null && record && !address.sail) this.ashore = address.path;
    if (address.sail && this.state.scene !== 'absent') return this.embark(city, record?.path ?? null, view);
    if (address.path === null || !record || address.view) {
      const lens = address.view === 'start' ? { kind: 'start' as const } : address.view === 'users' && record ? { kind: 'users' as const, path: record.path } : null;
      this.store.set({ file: null, panel: false, motion: 'still', journey: null, lens });
      this.answer(city);
      if (address.path !== null && !record) {
        this.store.set({ notice: { kind: 'missing-file', path: address.path, partial: !city.snapshot.complete } });
      }
      this.place(view, false);
      return;
    }
    this.store.set({ visited: new Set([...this.state.visited, record.path]) });
    this.answer(city);
    const known = file?.path === record.path && file.status !== 'failed' && file.status !== 'loading';
    const previous = panel ? file?.path : undefined;
    const open = known ? { ...file, line: address.line, scrollTop: view.scrollTop } : opening(record.path, address.line, view.scrollTop);
    const { journey } = this.state;
    this.store.set({
      file: open,
      journey: travel ? { from: travel.from, to: record.path, walked: false } : journey?.to === record.path ? journey : null,
    });
    if (!known) void this.read(city, open, travel);
    this.place(view, false, travel, previous);
  }

  private embark(city: City, to: string | null, view: View): void {
    const { voyage } = this.state;
    const next: Voyage = voyage ? { ...voyage, to } : { to, choices: choicesOf(city, this.state, this.ashore), report: null };
    this.store.set({ file: null, panel: false, motion: 'still', journey: null, voyage: next });
    this.answer(city);
    this.place(view, false);
  }

  private async read(city: City, file: OpenFile, travel: Travel | null): Promise<void> {
    const { signal } = this.move;
    const { snapshot } = city;
    const report = (change: Partial<OpenFile>) => {
      const current = this.state.file;
      if (!signal.aborted && current?.path === file.path) this.store.set({ file: { ...current, ...change } });
    };
    try {
      const record = snapshot.files.find((item) => item.path === file.path);
      if (!record) return;
      const content = await this.sourceOf(snapshot.ref).readFile(snapshot, record, signal);
      if (content.kind === 'refused') return report({ status: 'refused', refusal: content.reason });
      const document = await readDocument(file.path, content.text, (bare) => this.resolverFor(city, file.path, bare, signal));
      const last = document.lines.length;
      const wanted = file.line ?? (travel ? landingLine(document, travel.names) : null);
      const line = wanted === null ? null : Math.min(wanted, last);
      report({ status: 'ready', document, line });
      if (!signal.aborted && line !== file.line) this.remember(formatAddress(placeIn(city, file.path, line)));
    } catch (error) {
      if (!signal.aborted) report({ status: 'failed', failure: toFailure(error) });
    }
  }

  /** Moves the scene to the current place, or arrives at once when there is no scene. */
  private place(view: View, cut: boolean, travel: Travel | null = null, previous?: string): void {
    const { stage } = this;
    const { phase, city, file } = this.state;
    if (phase === 'landing') return void this.dressLanding();
    if (phase !== 'city' || !city) return;
    this.furnish(city);
    const { voyage } = this.state;
    if (voyage) {
      const parcel = (path: string | null) => (path === null ? null : (city.layout.parcelByPath.get(path) ?? null));
      if (stage) this.seen.add(city);
      return stage?.sail(parcel(this.ashore), parcel(voyage.to), cut);
    }
    if (!file) {
      const { suggestedPath, ref } = city.snapshot;
      const invited = suggestedPath === null ? null : (city.layout.parcelByPath.get(suggestedPath) ?? null);
      stage?.clearThread();
      if (this.state.lens || city.snapshot.change) {
        stage?.overview(null, view.pose ?? 'answer', cut);
        if (stage) this.seen.add(city);
        return;
      }
      // The first sight of the demo leads down to its first door; a real project is first seen whole.
      const invitation = ref.kind === 'demo' && !this.seen.has(city);
      stage?.overview(invited, view.pose ?? (invitation ? 'invitation' : 'city'), cut);
      if (stage) this.seen.add(city);
      return;
    }
    const to = city.layout.parcelByPath.get(file.path);
    if (!stage || to === undefined) return this.arrive();
    if (view.route && this.state.journey?.walked) return this.viewRoute();

    const from = travel ? city.layout.parcelByPath.get(travel.from) : undefined;
    if (previous !== undefined && city.layout.parcelByPath.get(previous) === to && !view.pose) return this.arrive();
    this.store.set({ panel: false, motion: travel ? 'transit' : 'approach' });
    const arrive = this.guard(() => this.arrive());
    if (from !== undefined && stage.transit(from, to, arrive)) return;
    if (!this.state.journey) stage.clearThread();
    this.store.set({ motion: 'approach' });
    stage.approach(to, view.pose, cut, arrive);
  }

  private arrive(): void {
    const { journey } = this.state;
    const walked = this.stage !== null && this.state.motion === 'transit';
    this.store.set({ panel: true, motion: 'still', journey: journey && { ...journey, walked: journey.walked || walked } });
  }

  private viewRoute(): void {
    if (!this.stage?.showRoute()) return this.arrive();
    this.store.set({ routeView: true, panel: false, motion: 'still' });
  }

  /** Arrivals of a journey that has been replaced are not arrivals. */
  private guard(done: () => void): () => void {
    const { signal } = this.move;
    return () => {
      if (!signal.aborted) done();
    };
  }

  /** Builds the city in the scene unless it already stands there. */
  private furnish(city: City): void {
    if (!this.stage) return;
    const known = this.inScene;
    const same = known?.layout.hash === city.layout.hash && refKey(known.snapshot.ref) === refKey(city.snapshot.ref);
    if (!same) {
      const marks = new Set<number>();
      for (const path of city.snapshot.lastCommit?.paths ?? []) {
        const parcel = city.layout.parcelByPath.get(path);
        if (parcel !== undefined) marks.add(parcel);
      }
      this.stage.loadCity(city.layout, marks);
    }
    this.inScene = city;
    this.stage.setEmphasis(this.state.phase === 'city' ? emphasisOf(this.state) : null);
  }

  // What the project says about itself as a whole

  /** Prepares the answer that this place needs. Plain visits never start the long reading. */
  private answer(city: City): void {
    const { change } = city.snapshot;
    if (change && !this.state.review) {
      const nothing = buildGraph({ facts: new Map(), total: 0, resolve: createResolver(city.snapshot) });
      this.store.set({ review: review(change, nothing) });
    }
    if (this.state.lens?.kind === 'start') this.plotGuide(city);
    if (change || this.state.lens) void this.learn(city);
  }

  private plotGuide(city: City): void {
    const { atlas, guide: known } = this.state;
    if (atlas && !known) this.store.set({ guide: guide(city.snapshot, atlas.graph) });
  }

  private async learn(city: City): Promise<void> {
    if (this.surveying?.city === city) return;
    this.surveying?.abort.abort();
    const mine = { city, abort: new AbortController() };
    this.surveying = mine;
    const { signal } = mine.abort;
    const reader = this.options.reader();
    let shown = -1;
    this.store.set({ survey: { ...IDLE, status: 'reading' } });
    try {
      const source = this.sourceOf(city.snapshot.ref);
      const atlas = await survey(city.snapshot, { source, store: this.options.store, reader }, signal, (read, total) => {
        const step = total === 0 ? 0 : Math.floor((read / total) * 50);
        if (signal.aborted || step === shown) return;
        shown = step;
        this.store.set({ survey: { status: 'reading', read, total } });
      });
      const { read, total } = atlas.graph;
      if (read === 0 && total > 0) throw new SourceError('network', 'No file could be read');
      const { change } = city.snapshot;
      const { file } = this.state;
      this.store.set({
        atlas,
        survey: { status: 'ready', read, total },
        ...(change && { review: review(change, atlas.graph) }),
        ...(file?.document && { file: { ...file, document: resolveAgain(file.document, atlas.resolve) } }),
      });
      if (this.state.lens?.kind === 'start') this.plotGuide(city);
      this.stage?.setEmphasis(emphasisOf(this.state));
    } catch (error) {
      if (!isAbort(error) && !signal.aborted) this.store.set({ survey: { ...this.state.survey, status: 'failed' } });
    } finally {
      reader.close();
    }
  }

  /** Another city, or none: nothing that was learned about this one holds any more. */
  private forget(): void {
    this.surveying?.abort.abort();
    this.surveying = null;
    this.byBoat = false;
    this.ashore = null;
    this.aliases.clear();
    this.store.set({ survey: IDLE, atlas: null, review: null, guide: null, lens: null, visited: new Set() });
  }

  private plan(snapshot: Snapshot): City {
    return { snapshot, layout: planCity(snapshot, this.options.compact ? BUDGET.compact : BUDGET.desktop) };
  }

  private sourceOf(ref: RepoRef): SnapshotSource {
    return ref.kind === 'demo' ? this.options.demo : this.options.github;
  }

  /** One open file needs only the settings above it, and only if it imports something by name. */
  private async resolverFor({ snapshot }: City, path: string, bare: boolean, signal: AbortSignal): Promise<Resolver> {
    const { atlas } = this.state;
    if (atlas) return atlas.resolve;
    if (!bare) return createResolver(snapshot);
    const folder = folderOf(path);
    const known = this.aliases.get(folder) ?? (await nearbyAliases(snapshot, path, this.sourceOf(snapshot.ref), signal).catch(() => NO_ALIASES));
    signal.throwIfAborted();
    this.aliases.set(folder, known);
    return this.state.atlas?.resolve ?? createResolver(snapshot, known);
  }
}

const MOST_CHOICES = 5;

/** Where a boat could go from here. Only files that stand in this city are offered. */
function choicesOf(city: City, state: AppState, ashore: string | null): Voyage['choices'] {
  const { file, lens, atlas, visited } = state;
  const { parcelByPath } = city.layout;
  const known = (paths: readonly string[]) => [...new Set(paths)].filter((path) => path !== ashore && parcelByPath.has(path)).slice(0, MOST_CHOICES);
  if (lens?.kind === 'users' && atlas) return { why: 'users', paths: known(directUsers(atlas.graph, lens.path)) };
  const tour = tourOf(state);
  const ahead = tour === null ? [] : known(tour.paths.filter((path) => !visited.has(path)));
  if (tour && ahead.length > 0) return { why: tour.kind, paths: ahead };
  const imports = known(
    (file?.document?.imports ?? []).flatMap(({ resolution }) => (resolution.status === 'resolved' ? [resolution.path] : [])),
  );
  if (imports.length > 0) return { why: 'imports', paths: imports };
  const changes = known(city.snapshot.lastCommit?.paths ?? []);
  if (changes.length > 0) return { why: 'changes', paths: changes };
  return { why: 'start', paths: known(city.snapshot.suggestedPath === null ? [] : [city.snapshot.suggestedPath]) };
}

function placeIn(city: City, path: string | null, line: number | null): CityAddress {
  const { ref, id, change } = city.snapshot;
  return { kind: 'city', ref, commitSha: id.kind === 'github' ? id.commitSha : null, path, line, ...(change && { pull: change.number }) };
}

/** An address without a commit asks for the current version, which only GitHub can name. */
function isIn(city: City, address: CityAddress): boolean {
  const { ref, id, change } = city.snapshot;
  return refKey(ref) === refKey(address.ref) && change?.number === address.pull && (id.kind === 'github' ? id.commitSha : null) === address.commitSha;
}

function toFailure(error: unknown): Failure {
  return error instanceof SourceError ? { kind: error.kind, resetAt: error.resetAt } : { kind: 'malformed', resetAt: null };
}
