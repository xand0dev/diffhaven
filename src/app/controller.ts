import { landingLine, readDocument } from '../code/document.ts';
import { createResolver, type Resolver } from '../code/resolve.ts';
import { isAbort, SourceError } from '../domain/errors.ts';
import { DEMO_REF, refKey } from '../domain/repo-ref.ts';
import type { ImportEdge, RepoRef, Snapshot, SnapshotSource } from '../domain/types.ts';
import { BUDGET, planCity } from '../layout/index.ts';
import type { Mood, Stage, VoyageReport } from '../scene/port.ts';
import { formatAddress, parseAddress, type Address } from './address.ts';
import { NO_VIEW, type View, type Visits } from './history.ts';
import { INITIAL, opening, type AppState, type City, type Failure, type Look, type OpenFile, type Voyage } from './state.ts';
import { Store } from './store.ts';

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
  private resolver: { readonly city: City; readonly resolve: Resolver } | null = null;
  private move = new AbortController();
  private readonly seen = new WeakSet<City>();
  private still: boolean;
  /** The building that the visitor was in last. The boat waits at its pier. */
  private ashore: string | null = null;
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

  openRepository(ref: RepoRef): void {
    this.go({ kind: 'city', ref, commitSha: null, path: null, line: null });
  }

  openDemo(): void {
    this.openRepository(DEMO_REF);
  }

  /** The shortest way to the helm: the demo port, seen from the water. */
  sailDemo(): void {
    this.go({ kind: 'city', ref: DEMO_REF, commitSha: null, path: null, line: null, sail: true });
  }

  openFile(path: string, line: number | null = null): void {
    const { city, file, panel, voyage } = this.state;
    if (!city || (file?.path === path && panel && line === null)) return;
    if (voyage) this.sailTo(path);
    else this.go(placeIn(city, path, line));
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

  /** At the destination its file opens; at any other pier the visitor chooses among the files of the island. */
  moor(): void {
    const { city, voyage } = this.state;
    const island = voyage?.report?.alongside;
    if (!city || !voyage || island === null || island === undefined) return;
    const target = voyage.to === null ? undefined : city.layout.parcels[city.layout.parcelByPath.get(voyage.to) ?? -1];
    if (voyage.to !== null && target?.island === island) return this.goAshore(voyage.to);
    const { label, parcels } = city.layout.islands[island] ?? { label: '', parcels: [] };
    const paths = parcels.flatMap((index) => city.layout.parcels[index]?.paths ?? []);
    this.store.set({ group: { label, paths, ashore: true } });
  }

  goAshore(path: string): void {
    const { city } = this.state;
    if (city) this.go(placeIn(city, path, null));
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

  setLook(look: Look): void {
    this.store.set({ look });
    this.stage?.setLook(look);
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
    const { group, city, file } = this.state;
    if (group) this.store.set({ group: null });
    else if (this.options.visits.current().view.depth > 0) this.options.visits.back();
    else this.go(city && file ? placeIn(city, null, null) : { kind: 'landing' }, null, true);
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
      this.store.set({ folder: null, city: this.plan(snapshot) });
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
      this.store.set({ notice: { kind: 'copied' } });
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
      phase: 'loading', target: { ref: address.ref, pinned }, city: null, file: null, panel: false, motion: 'still', journey: null,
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
      const pin = { ...placeIn(city, address.path, address.line), ...(address.sail && { sail: true }) };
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
    this.store.set({ phase: 'city' });
    const record = address.path === null ? undefined : city.snapshot.files.find((item) => item.path === address.path);
    if (address.path !== null && record && !address.sail) this.ashore = address.path;
    if (address.sail && this.state.scene !== 'absent') return this.embark(city, record?.path ?? null, view);
    if (address.path === null || !record) {
      this.store.set({ file: null, panel: false, motion: 'still', journey: null });
      if (address.path !== null) {
        this.store.set({ notice: { kind: 'missing-file', path: address.path, partial: !city.snapshot.complete } });
      }
      this.place(view, false);
      return;
    }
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
    const { voyage, file } = this.state;
    const next: Voyage = voyage ? { ...voyage, to } : { to, choices: choicesOf(city, file, this.ashore), report: null };
    this.store.set({ file: null, panel: false, motion: 'still', journey: null, voyage: next });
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
      const document = await readDocument(file.path, content.text, this.resolverOf(city));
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
  }

  private plan(snapshot: Snapshot): City {
    return { snapshot, layout: planCity(snapshot, this.options.compact ? BUDGET.compact : BUDGET.desktop) };
  }

  private sourceOf(ref: RepoRef): SnapshotSource {
    return ref.kind === 'demo' ? this.options.demo : this.options.github;
  }

  private resolverOf(city: City): Resolver {
    if (this.resolver?.city !== city) this.resolver = { city, resolve: createResolver(city.snapshot) };
    return this.resolver.resolve;
  }
}

const MOST_CHOICES = 5;

/** Where a boat could go from here. Only files that stand in this city are offered. */
function choicesOf(city: City, file: OpenFile | null, ashore: string | null): Voyage['choices'] {
  const { parcelByPath } = city.layout;
  const known = (paths: readonly string[]) => [...new Set(paths)].filter((path) => path !== ashore && parcelByPath.has(path)).slice(0, MOST_CHOICES);
  const imports = known(
    (file?.document?.imports ?? []).flatMap(({ resolution }) => (resolution.status === 'resolved' ? [resolution.path] : [])),
  );
  if (imports.length > 0) return { why: 'imports', paths: imports };
  const changes = known(city.snapshot.lastCommit?.paths ?? []);
  if (changes.length > 0) return { why: 'changes', paths: changes };
  return { why: 'start', paths: known(city.snapshot.suggestedPath === null ? [] : [city.snapshot.suggestedPath]) };
}

function placeIn(city: City, path: string | null, line: number | null): CityAddress {
  const { ref, id } = city.snapshot;
  return { kind: 'city', ref, commitSha: id.kind === 'github' ? id.commitSha : null, path, line };
}

/** An address without a commit asks for the current version, which only GitHub can name. */
function isIn(city: City, address: CityAddress): boolean {
  const { ref, id } = city.snapshot;
  return refKey(ref) === refKey(address.ref) && (id.kind === 'github' ? id.commitSha : null) === address.commitSha;
}

function toFailure(error: unknown): Failure {
  return error instanceof SourceError ? { kind: error.kind, resetAt: error.resetAt } : { kind: 'malformed', resetAt: null };
}
