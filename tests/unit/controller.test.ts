import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Controller } from '../../src/app/controller.ts';
import { NO_VIEW, type View, type Visits } from '../../src/app/history.ts';
import { SourceError } from '../../src/domain/errors.ts';
import { poseFrom, type Pose } from '../../src/domain/pose.ts';
import type { FileContent, Snapshot, SnapshotSource } from '../../src/domain/types.ts';
import { plainReader } from '../../src/app/reader.ts';
import type { Emphasis, Stage } from '../../src/scene/port.ts';
import { MemoryStore } from '../../src/source/cache.ts';
import { COMMIT, REF, snapshotOf } from './support.ts';

const FILES: Record<string, string> = {
  'src/a.ts': "import { b } from './far/b';\nimport { missing } from './missing';\n",
  'src/far/b.ts': '// first\n\nexport const b = 1;\n',
  'lib/c.ts': 'export {};\n',
  'README.md': '# Hello\n',
};
const pose = (x: number): Pose => poseFrom({ x, y: 5, z: 9 }, { x: 0, y: 0, z: 0 }, 40);

class FakeVisits implements Visits {
  entries: { hash: string; view: View }[];
  at = 0;
  private listener: () => void = () => undefined;
  constructor(hash: string) {
    this.entries = [{ hash, view: NO_VIEW }];
  }
  current = () => this.entries[this.at] ?? { hash: '', view: NO_VIEW };
  push = (hash: string, view: View) => {
    this.entries = [...this.entries.slice(0, ++this.at), { hash, view }];
  };
  replace = (hash: string, view: View) => void (this.entries[this.at] = { hash, view });
  back = () => this.travel(-1);
  onReturn = (listener: () => void) => void (this.listener = listener);
  travel(steps: number): void {
    this.at += steps;
    this.listener();
  }
}

/** Records what it is told and arrives only when the test says so. */
class FakeStage implements Stage {
  log: string[] = [];
  arrive: () => void = () => undefined;
  view = pose(1);
  loadCity = () => void this.log.push('build');
  landing = () => void this.log.push('landing');
  overview = (_: number | null, view: Pose | string) => void this.log.push(typeof view === 'string' ? view : 'overview');
  approach = (_: number, to: Pose | null, cut: boolean, done: () => void) => {
    this.log.push(to ? 'return' : cut ? 'cut' : 'approach');
    if (to) this.view = to;
    if (cut) done();
    else this.arrive = done;
  };
  transit = (_: number, __: number, done: () => void) => {
    this.log.push('transit');
    this.arrive = done;
    return true;
  };
  voyages: (readonly [from: number | null, to: number | null])[] = [];
  sail = (from: number | null, to: number | null) => {
    this.log.push('sail');
    this.voyages.push([from, to]);
  };
  steer = () => undefined;
  engageAutopilot = () => undefined;
  hurry = () => undefined;
  setMood = () => undefined;
  photograph = () => Promise.resolve(new Blob(['photo']));
  looks: string[] = [];
  bringLook: Stage['bringLook'] = () => Promise.resolve();
  expectLook = () => Promise.resolve();
  setLook = (look: string, mood: string) => void this.looks.push(`${look} ${mood}`);
  emphasis: Emphasis | null = null;
  setEmphasis = (emphasis: Emphasis | null) => void (this.emphasis = emphasis);
  resume = () => void this.log.push('resume');
  showRoute = () => true;
  clearThread = () => void this.log.push('clear');
  pose = () => this.view;
  setInsets = () => undefined;
  setReducedMotion = () => undefined;
  seamOnScreen = () => null;
  probe = () => expect.fail('not used');
  dispose = () => void this.log.push('dispose');
}

const settle = () => vi.waitFor(() => undefined).then(() => new Promise((resolve) => setTimeout(resolve, 15)));

describe('Controller', () => {
  let visits: FakeVisits;
  let stage: FakeStage;
  let read: (path: string, signal: AbortSignal) => Promise<FileContent>;
  let loads: ((result: Snapshot | Error) => void)[];
  let held: boolean;

  const snapshot = snapshotOf(Object.keys(FILES));
  const source: SnapshotSource = {
    load: (_, signal, onStage) =>
      new Promise((resolve, reject) => {
        onStage('commit');
        signal.addEventListener('abort', () => reject(signal.reason));
        const finish = (result: Snapshot | Error) => (result instanceof Error ? reject(result) : resolve(result));
        if (held) loads.push(finish);
        else finish(snapshot);
      }),
    readFile: (_, file, signal) => read(file.path, signal),
    skim: (_, file, signal) => read(file.path, signal),
    loadFolder: async () => snapshotOf([...Object.keys(FILES), 'more/d.ts']),
  };
  const open = (hash = `#/repo/some/project/${COMMIT}`, withStage = true) => {
    visits = new FakeVisits(hash);
    stage = new FakeStage();
    const controller = new Controller({ demo: source, github: source, visits, store: new MemoryStore(), reader: plainReader, compact: false, reducedMotion: false });
    controller.start();
    if (withStage) controller.attachStage(stage);
    return controller;
  };

  beforeEach(() => {
    held = false;
    loads = [];
    read = async (path) => ({ kind: 'text', text: FILES[path] ?? '' });
  });

  it('names a photo after the project, the look and the hour', async () => {
    const app = open();
    await vi.waitFor(() => expect(app.store.get().phase).toBe('city'));
    app.setMood('rain');
    expect((await app.photograph())?.name).toBe('diffhaven-project-harbour-rain.png');
  });

  it('answers who uses a file on the whole city, and re-reads the open file with what it learned', async () => {
    const app = open();
    await settle();
    app.askUsers('src/far/b.ts');
    await vi.waitFor(() => expect(app.store.get().survey.status).toBe('ready'));
    const b = app.store.get().city?.layout.parcelByPath.get('src/far/b.ts');
    expect(visits.current().hash).toBe(`#/repo/some/project/${COMMIT}?file=src%2Ffar%2Fb.ts&view=users`);
    expect(app.store.get()).toMatchObject({ file: null, lens: { kind: 'users', path: 'src/far/b.ts' }, survey: { status: 'ready', read: 3, total: 3 } });
    expect(stage.emphasis?.focus.get(b ?? -1)).toBe('steady');
    expect(stage.emphasis?.links).toEqual([expect.objectContaining({ from: b, alarm: false })]);
    app.back();
    expect(app.store.get().lens).toBeNull();
    expect(stage.emphasis).toBeNull();
  });

  it('puts a change in order, sails its route and forgets it with the city', async () => {
    const change = { number: 7, title: 'x', author: null, state: 'open', total: 2, outdated: false, files: [
      { path: 'gone.ts', previousPath: null, status: 'removed', additions: 0, deletions: 1, hunks: null },
      { path: 'lib/c.ts', previousPath: null, status: 'added', additions: 1, deletions: 0, hunks: null },
      { path: 'src/far/b.ts', previousPath: null, status: 'modified', additions: 1, deletions: 1, hunks: null },
    ] } as const;
    const app = open(`#/repo/some/project?pull=7`);
    held = true;
    app.retry();
    loads[0]?.({ ...snapshot, change });
    await vi.waitFor(() => expect(app.store.get().survey.status).toBe('ready'));
    expect(visits.current().hash).toBe(`#/repo/some/project/${COMMIT}?pull=7`);
    expect(app.store.get().review).toMatchObject({ stops: [{ path: 'src/far/b.ts', reach: 1 }, { path: 'lib/c.ts' }], findings: [{ path: 'src/a.ts', line: 1, level: 'inside' }] });
    app.sceneReady();
    app.takeBoat('src/far/b.ts');
    expect(app.store.get().voyage?.choices).toEqual({ why: 'review', paths: ['src/far/b.ts', 'lib/c.ts'] });
    app.goAshore('src/far/b.ts');
    app.openNext();
    expect(app.store.get().voyage?.to).toBe('lib/c.ts');
    app.goAshore('lib/c.ts');
    app.openNext();
    expect(app.store.get().file?.path).toBe('lib/c.ts');
    app.openLanding();
    expect(app.store.get()).toMatchObject({ review: null, atlas: null, survey: { status: 'idle' } });
  });

  it('walks to a file, follows its import and returns to the same place', async () => {
    const app = open();
    await settle();
    expect(app.store.get()).toMatchObject({ phase: 'city', file: null });

    app.openFile('src/a.ts');
    expect(app.store.get()).toMatchObject({ motion: 'approach', panel: false });
    stage.arrive();
    await settle();
    expect(app.store.get()).toMatchObject({ motion: 'still', panel: true, file: { path: 'src/a.ts', status: 'ready' } });

    app.reportScroll(140);
    stage.view = pose(33);
    const edge = app.store.get().file?.document?.imports[0] ?? expect.fail();
    app.follow(edge, 'src/far/b.ts');
    expect(app.store.get()).toMatchObject({ motion: 'transit', panel: false, journey: { from: 'src/a.ts', to: 'src/far/b.ts' } });
    stage.view = pose(80);
    await settle();
    stage.arrive();
    expect(app.store.get()).toMatchObject({ panel: true, file: { path: 'src/far/b.ts', line: 3 }, journey: { walked: true } });
    expect(visits.current().hash).toContain('file=src%2Ffar%2Fb.ts&line=3');

    app.back();
    expect(app.store.get()).toMatchObject({ panel: false, file: { path: 'src/a.ts', line: 1, scrollTop: 140 } });
    expect(stage.log.at(-1)).toBe('return');
    expect(stage.view).toEqual(pose(33));
    stage.arrive();
    await settle();
    expect(app.store.get()).toMatchObject({ panel: true, file: { status: 'ready', scrollTop: 140 } });
  });

  it('lets a drag pause the journey, and Back cancel it', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?file=src/a.ts`);
    await settle();
    stage.arrive();
    await settle();
    const edge = app.store.get().file?.document?.imports[0] ?? expect.fail();
    app.follow(edge, 'src/far/b.ts');
    const late = stage.arrive;
    app.takenOver();
    expect(app.store.get().motion).toBe('paused');
    app.resume();
    expect(app.store.get().motion).toBe('transit');
    expect(stage.log.at(-1)).toBe('resume');
    app.back();
    late();
    expect(app.store.get()).toMatchObject({ file: { path: 'src/a.ts' }, panel: false });
    stage.arrive();
    expect(app.store.get().panel).toBe(true);
  });

  it('sails from the last file to one of its imports, moors, and comes back the same way', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?file=src/a.ts`);
    await settle();
    stage.arrive();
    await settle();
    const { layout } = app.store.get().city ?? expect.fail();
    const parcel = (path: string) => layout.parcelByPath.get(path) ?? expect.fail();

    app.takeBoat();
    expect(visits.current().hash).toContain('sail=1');
    expect(app.store.get()).toMatchObject({ file: null, panel: false, voyage: { to: null, choices: { why: 'imports', paths: ['src/far/b.ts'] } } });
    expect(stage.voyages).toEqual([[parcel('src/a.ts'), null]]);

    app.openFile('README.md');
    app.sailTo('src/far/b.ts');
    expect(visits.current().hash).toContain('file=src%2Ffar%2Fb.ts&sail=1');
    expect(stage.voyages.at(-1)).toEqual([parcel('src/a.ts'), parcel('src/far/b.ts')]);

    const report = { knots: 0, power: 0, autopilot: true, course: 'arrived', remaining: 0, alongside: null, x: 0, z: 0, heading: 0 } as const;
    app.reportVoyage(report);
    app.moor();
    expect(app.store.get().voyage).not.toBeNull();
    app.reportVoyage({ ...report, alongside: layout.parcels[parcel('src/far/b.ts')]?.island ?? null });
    app.moor();
    expect(app.store.get()).toMatchObject({ voyage: null, motion: 'approach', file: { path: 'src/far/b.ts' } });

    app.back();
    expect(app.store.get()).toMatchObject({ voyage: { to: 'src/far/b.ts' }, file: null });
    app.back();
    expect(app.store.get()).toMatchObject({ voyage: null, file: { path: 'src/a.ts' } });
  });

  it('offers the files of an island at a pier that was not the destination', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?sail=1`);
    await settle();
    const { layout } = app.store.get().city ?? expect.fail();
    const island = layout.parcels[layout.parcelByPath.get('lib/c.ts') ?? -1]?.island ?? expect.fail();
    app.reportVoyage({ knots: 0, power: 0, autopilot: false, course: 'none', remaining: 0, alongside: island, x: 0, z: 0, heading: 0 });
    app.moor();
    expect(app.store.get().group).toMatchObject({ ashore: true, paths: expect.arrayContaining(['lib/c.ts']) as string[] });
    app.goAshore('lib/c.ts');
    expect(app.store.get()).toMatchObject({ voyage: null, file: { path: 'lib/c.ts' } });
  });

  it('opens the destination of a voyage as text when there is no scene', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?file=src/a.ts&sail=1`, false);
    app.loseStage();
    await settle();
    expect(app.store.get()).toMatchObject({ voyage: null, panel: true, file: { path: 'src/a.ts', status: 'ready' } });
  });

  it('opens at once when skipped or when the visitor takes over near the door', async () => {
    const app = open();
    await settle();
    app.openFile('lib/c.ts');
    app.skip();
    expect(app.store.get().panel).toBe(true);
    app.openFile('README.md');
    app.takenOver();
    expect(app.store.get()).toMatchObject({ panel: true, motion: 'still' });
  });

  it('never lets a late answer change a newer place', async () => {
    held = true;
    const app = open('#/repo/some/project');
    app.openRepository({ ...REF, name: 'other' });
    held = false;
    loads[0]?.(snapshot);
    await settle();
    expect(app.store.get()).toMatchObject({ phase: 'loading', target: { ref: { name: 'other' } } });
    loads[1]?.(snapshotOf(['only.ts']));
    await settle();
    expect(app.store.get().city?.snapshot.files).toHaveLength(1);

    let answer: (content: FileContent) => void = () => undefined;
    read = (path) => (path === 'only.ts' ? new Promise((resolve) => (answer = resolve)) : Promise.resolve({ kind: 'text', text: 'new' }));
    app.openFile('only.ts');
    app.openOverview();
    answer({ kind: 'text', text: 'late' });
    await settle();
    expect(app.store.get().file).toBeNull();
  });

  it('pins the address of the default branch without a new entry', async () => {
    open('#/repo/some/project?file=src/a.ts&line=2');
    await settle();
    expect(visits.entries).toHaveLength(1);
    expect(visits.current().hash).toBe(`#/repo/some/project/${COMMIT}?file=src%2Fa.ts&line=2`);
  });

  it('explains a failure and tries again only when asked', async () => {
    held = true;
    const app = open();
    loads[0]?.(new SourceError('snapshot-gone', 'gone'));
    await settle();
    expect(app.store.get()).toMatchObject({ phase: 'failed', failure: { kind: 'snapshot-gone' } });
    expect(loads).toHaveLength(1);
    app.openCurrentVersion();
    expect(visits.current().hash).toBe('#/repo/some/project');
    expect(app.store.get().phase).toBe('loading');
  });

  it('reports a damaged link and a missing file', async () => {
    expect(open('#/repo/x').store.get()).toMatchObject({ phase: 'failed', failure: { kind: 'invalid-link' } });
    const app = open(`#/repo/some/project/${COMMIT}?file=nowhere.ts`);
    await settle();
    expect(app.store.get()).toMatchObject({ phase: 'city', file: null, notice: { kind: 'missing-file', path: 'nowhere.ts' } });
  });

  it('makes the same moves without a scene', async () => {
    const app = open(`#/repo/some/project/${COMMIT}`, false);
    app.loseStage();
    await settle();
    app.openFile('src/a.ts');
    await settle();
    expect(app.store.get()).toMatchObject({ scene: 'absent', panel: true, file: { status: 'ready' } });
    const edge = app.store.get().file?.document?.imports[0] ?? expect.fail();
    app.follow(edge, 'src/far/b.ts');
    await settle();
    expect(app.store.get()).toMatchObject({ panel: true, file: { path: 'src/far/b.ts', line: 3 } });
    app.back();
    await settle();
    expect(app.store.get()).toMatchObject({ panel: true, file: { path: 'src/a.ts', line: 1 } });
  });

  it('keeps reading when the scene is lost on the way', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?file=src/a.ts`);
    await settle();
    app.loseStage();
    expect(app.store.get()).toMatchObject({ scene: 'absent', panel: true });
    expect(stage.log.at(-1)).toBe('dispose');
  });

  it('shows the route as a place of its own', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?file=src/a.ts`);
    await settle();
    stage.arrive();
    await settle();
    app.follow(app.store.get().file?.document?.imports[0] ?? expect.fail(), 'src/far/b.ts');
    await settle();
    stage.arrive();
    const entries = visits.entries.length;
    app.showRoute();
    expect(app.store.get()).toMatchObject({ routeView: true, panel: false });
    expect(visits.entries).toHaveLength(entries + 1);
    app.back();
    stage.arrive();
    expect(app.store.get()).toMatchObject({ routeView: false, panel: true, file: { path: 'src/far/b.ts', line: 3 } });
  });

  it('changes the look without touching the place or the history', async () => {
    const app = open(`#/repo/some/project/${COMMIT}?file=src/a.ts`);
    await settle();
    stage.arrive();
    await settle();
    const { file, panel } = app.store.get();
    const { hash } = visits.current();
    await app.setLook('blocks');
    expect(stage.looks).toEqual(['blocks night']);
    expect(app.store.get()).toMatchObject({ look: 'blocks', file, panel });
    expect(visits.current().hash).toBe(hash);
    expect(stage.log.filter((entry) => entry === 'build')).toHaveLength(1);
  });

  it('keeps the place in the list of hours when the new look has hours of its own', async () => {
    const app = open();
    await settle();
    app.setMood('rain');
    await app.setLook('sicily');
    expect(app.store.get()).toMatchObject({ look: 'sicily', mood: 'shower' });
    app.setMood('sunset');
    await app.setLook('harbour');
    expect(app.store.get()).toMatchObject({ look: 'harbour', mood: 'dawn' });
    await app.setLook('blocks');
    expect(stage.looks).toEqual(['sicily shower', 'harbour dawn', 'blocks dawn']);
  });

  it('changes nothing until a look has been fetched, and then only to the one that was asked for last', async () => {
    const app = open();
    await settle();
    const roads: ((problem?: Error) => void)[] = [];
    stage.bringLook = (look) =>
      new Promise((resolve, reject) => {
        if (look === 'sicily') roads.push((problem) => (problem ? reject(problem) : resolve()));
        else resolve();
      });
    const first = app.setLook('sicily');
    expect(app.store.get().look).toBe('harbour');
    await app.setLook('blocks');
    roads[0]?.();
    await first;
    expect(app.store.get().look).toBe('blocks');
    const second = app.setLook('sicily');
    roads[1]?.(new Error('offline'));
    await second;
    expect(app.store.get()).toMatchObject({ look: 'blocks', mood: 'night' });
    expect(stage.looks).toEqual(['blocks night']);
  });

  it('redraws the city when a folder is loaded', async () => {
    const app = open();
    await settle();
    await app.loadFolder('');
    expect(app.store.get().city?.snapshot.files).toHaveLength(5);
    expect(stage.log.filter((entry) => entry === 'build')).toHaveLength(2);
  });
});
