import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Controller } from '../../src/app/controller.ts';
import { NO_VIEW, type View, type Visits } from '../../src/app/history.ts';
import { SourceError } from '../../src/domain/errors.ts';
import { poseFrom, type Pose } from '../../src/domain/pose.ts';
import type { FileContent, Snapshot, SnapshotSource } from '../../src/domain/types.ts';
import type { Stage } from '../../src/scene/port.ts';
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
    loadFolder: async () => snapshotOf([...Object.keys(FILES), 'more/d.ts']),
  };
  const open = (hash = `#/repo/some/project/${COMMIT}`, withStage = true) => {
    visits = new FakeVisits(hash);
    stage = new FakeStage();
    const controller = new Controller({ demo: source, github: source, visits, compact: false, reducedMotion: false });
    controller.start();
    if (withStage) controller.attachStage(stage);
    return controller;
  };

  beforeEach(() => {
    held = false;
    loads = [];
    read = async (path) => ({ kind: 'text', text: FILES[path] ?? '' });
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

  it('redraws the city when a folder is loaded', async () => {
    const app = open();
    await settle();
    await app.loadFolder('');
    expect(app.store.get().city?.snapshot.files).toHaveLength(5);
    expect(stage.log.filter((entry) => entry === 'build')).toHaveLength(2);
  });
});
