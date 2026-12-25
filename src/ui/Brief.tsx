import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { City, Lens } from '../app/state.ts';
import { nextStop, tourOf } from '../app/tour.ts';
import { directUsers, reachOf } from '../code/graph.ts';
import type { GuideStop } from '../code/guide.ts';
import { reasonsOf, type Finding, type Level, type ReviewStop } from '../code/impact.ts';
import { githubFileUrl, githubPullUrl } from '../domain/links.ts';
import { baseName, folderOf } from '../domain/paths.ts';
import { roleOf } from '../domain/roles.ts';
import type { Change, ChangedFile } from '../domain/types.ts';
import { useApp, useController } from './context.ts';

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/** The answer in words, beside the city that shows it in light. */
export function Brief({ city }: { city: City }) {
  const controller = useController();
  const { lens, scene } = useApp();
  const panel = useRef<HTMLElement>(null);
  const { change } = city.snapshot;

  // The camera keeps the answer in the part of the picture that stays free.
  useEffect(() => {
    const element = panel.current;
    if (!element || scene === 'absent') return;
    const measure = () => {
      const { left, top } = element.getBoundingClientRect();
      const beside = left > 40;
      controller.setInsets(beside ? 1 - left / window.innerWidth : 0, beside ? 0 : 1 - top / window.innerHeight);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      controller.setInsets(0, 0);
    };
  }, [controller, scene]);

  return (
    <aside className="brief" ref={panel} aria-labelledby="brief-title">
      {lens?.kind === 'users' ? <Users city={city} lens={lens} /> : lens?.kind === 'start' ? <Start /> : change && <PullRequest city={city} change={change} />}
    </aside>
  );
}

const STATES: Readonly<Record<Change['state'], string>> = { open: 'Open', draft: 'Draft', merged: 'Merged', closed: 'Closed' };

function PullRequest({ city, change }: { city: City; change: Change }) {
  const controller = useController();
  const { review, survey } = useApp();
  const link = githubPullUrl(city.snapshot);
  const removed = change.files.filter(({ status }) => status === 'removed');
  const [added, deleted] = [sum(change.files, 'additions'), sum(change.files, 'deletions')];
  const ready = survey.status === 'ready';
  return (
    <>
      <header>
        <p className="brief__kind">
          {STATES[change.state]} pull request {link ? <a href={link} target="_blank" rel="noreferrer">#{change.number}</a> : `#${change.number}`}
        </p>
        <h2 id="brief-title">{change.title}</h2>
        <p className="brief__facts">
          {count(change.total, 'changed file')}, {added.toLocaleString('en')} lines in, {deleted.toLocaleString('en')} out{change.author && `, by ${change.author}`}
        </p>
        {change.outdated && (
          <p className="brief__news">
            The pull request has newer commits.{' '}
            <button type="button" className="button--text" onClick={() => controller.openRepository(city.snapshot.ref, change.number)}>
              Show the newest
            </button>
          </p>
        )}
        {change.total > change.files.length && <p className="brief__facts">GitHub lists {change.files.length.toLocaleString('en')} of them.</p>}
      </header>
      <Actions verb="review">
        <button type="button" className="button button--quiet" onClick={() => void controller.copySummary()}>
          Copy as Markdown
        </button>
      </Actions>
      <Reading />
      {ready && review && survey.total > 0 && <Findings findings={review.findings} />}
      {review && review.stops.length > 0 && (
        <section>
          <h3>Read in this order</h3>
          <Long
            items={review.stops}
            most={12}
            list="ol"
            render={(stop) => <Stop key={stop.path} path={stop.path} note={ready ? standing(stop) : null} file={change.files.find(({ path }) => path === stop.path)} />}
          />
        </section>
      )}
      {removed.length > 0 && (
        <section>
          <h3>Removed</h3>
          <Long items={removed} most={6} list="ul" render={({ path, deletions }) => <li key={path} className="brief__gone">{path} <span className="brief__size">−{deletions}</span></li>} />
        </section>
      )}
      <Coverage />
    </>
  );
}

const sum = (files: readonly ChangedFile[], key: 'additions' | 'deletions') => files.reduce((all, file) => all + file[key], 0);

function standing({ kind, users, reach, tests }: ReviewStop): string | null {
  if (kind !== 'source') return null;
  if (reach === 0) return 'nothing imports it';
  const by = `${count(users, 'file')} ${users === 1 ? 'imports' : 'import'} it`;
  const on = reach === users ? by : `${by}, ${reach.toLocaleString('en')} stand on it`;
  return tests === 0 ? `${on}, none of them a test` : on;
}

/** Places outside the change, the certain ones first. */
function Findings({ findings }: { findings: readonly Finding[] }) {
  const of = (level: Level) => findings.filter((finding) => finding.level === level);
  const [broken, shape, inside] = [of('broken'), of('shape'), of('inside')];
  return (
    <section>
      <h3>Look at these</h3>
      {broken.length + shape.length === 0 && <p>No file outside the pull request imports anything that is now gone or declared in another way.</p>}
      {group(broken).map(([target, list]) => (
        <Group key={target} target={target} findings={list} alarm says={(names) => `${names === baseName(target) ? `${names} is gone` : `${names} ${names.includes(',') ? 'are' : 'is'} gone from ${baseName(target)}`}. Still imported by:`} />
      ))}
      {group(shape).map(([target, list]) => (
        <Group key={target} target={target} findings={list} says={(names) => `The declaration of ${names} changed in ${baseName(target)}. Not updated with it:`} />
      ))}
      {inside.length > 0 && (
        <details>
          <summary>{count(new Set(inside.map(({ path }) => path)).size, 'more file')} import changed code and may go on using it as before</summary>
          <Long items={inside} most={20} list="ul" render={(finding) => <Place key={`${finding.path}:${finding.target}`} finding={finding} />} />
        </details>
      )}
    </section>
  );
}

function group(findings: readonly Finding[]): [string, Finding[]][] {
  const groups = new Map<string, Finding[]>();
  for (const finding of findings) groups.set(finding.target, [...(groups.get(finding.target) ?? []), finding]);
  return [...groups];
}

const NAMES = 3;

function Group({ target, findings, says, alarm = false }: { target: string; findings: readonly Finding[]; says: (names: string) => string; alarm?: boolean }) {
  const names = reasonsOf(findings);
  const said = names.slice(0, NAMES).join(', ') + (names.length > NAMES ? ` and ${names.length - NAMES} more` : '');
  return (
    <div className="finding" data-alarm={alarm || undefined}>
      <p title={target}>
        {says(said)}
      </p>
      <Long items={findings} most={5} list="ul" render={(finding) => <Place key={`${finding.path}:${finding.line}`} finding={finding} />} />
    </div>
  );
}

function Place({ finding: { path, line } }: { finding: Finding }) {
  const controller = useController();
  return (
    <li>
      <button type="button" className="brief__file" title={`${path}, line ${line}`} onClick={() => controller.openFile(path, line)}>
        <span className="brief__folder">{shortFolder(path)}</span>
        {baseName(path)}
        <span className="brief__line">:{line}</span>
      </button>
    </li>
  );
}

function Stop({ path, note, file }: { path: string; note: string | null; file?: ChangedFile | undefined }) {
  const controller = useController();
  const { visited } = useApp();
  return (
    <li data-visited={visited.has(path) || undefined}>
      <button type="button" className="brief__file" title={path} onClick={() => controller.openFile(path)}>
        <span className="brief__folder">{shortFolder(path)}</span>
        {baseName(path)}
      </button>
      {file && (
        <span className="brief__size">
          {file.status === 'added' ? 'new ' : file.status === 'renamed' ? 'moved ' : ''}
          {file.additions > 0 && `+${file.additions}`} {file.deletions > 0 && `−${file.deletions}`}
        </span>
      )}
      {note && <span className="brief__note">{note}</span>}
      {visited.has(path) && <span className="hidden">, visited</span>}
    </li>
  );
}

/** Two folders say enough about a place; the title of the button holds the rest. */
function shortFolder(path: string): string {
  const parts = folderOf(path).split('/').filter(Boolean);
  if (parts.length === 0) return '';
  return `${parts.length > 2 ? '…/' : ''}${parts.slice(-2).join('/')}/`;
}

/** Shows the beginning of a list, and the rest when it is asked for. */
function Long<T>({ items, most, list: List, render }: { items: readonly T[]; most: number; list: 'ol' | 'ul'; render: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  // One hidden entry is not worth a button.
  const shown = all || items.length <= most + 1 ? items : items.slice(0, most);
  return (
    <>
      <List>{shown.map(render)}</List>
      {shown.length < items.length && (
        <button type="button" className="button button--text" onClick={() => setAll(true)}>
          Show {(items.length - shown.length).toLocaleString('en')} more
        </button>
      )}
    </>
  );
}

/** Begin or go on with the route, on foot or by boat. */
function Actions({ verb, children }: { verb: 'review' | 'walk'; children?: ReactNode }) {
  const controller = useController();
  const app = useApp();
  const tour = tourOf(app);
  const next = tour && nextStop(tour, null, app.visited);
  const begun = tour?.paths.some((path) => app.visited.has(path)) ?? false;
  return (
    <div className="brief__actions">
      {next && (
        <button type="button" className="button button--light" title={next} onClick={() => controller.openFile(next)}>
          {begun ? `Go on with ${baseName(next)}` : `Start the ${verb}`}
        </button>
      )}
      {next && app.scene === 'ready' && (
        <button type="button" className="button button--quiet" onClick={() => controller.takeBoat(next)}>
          Sail the route
        </button>
      )}
      {children}
      <button type="button" className="button button--quiet" onClick={() => void controller.copyLink()}>
        Copy link
      </button>
    </div>
  );
}

/** How far the reading of imports has come. A number, because it may take half a minute. */
function Reading() {
  const controller = useController();
  const { survey: { status, read, total } } = useApp();
  if (status === 'failed') {
    return (
      <p className="brief__news" role="alert">
        The imports could not be read, so this map shows the files alone.{' '}
        <button type="button" className="button--text" onClick={() => controller.resurvey()}>
          Try again
        </button>
      </p>
    );
  }
  if (status !== 'reading') return null;
  return (
    <div className="reading">
      <p>Reading imports to see what depends on what{total > 0 && `: ${read.toLocaleString('en')} of ${count(total, 'file')}`}</p>
      <progress max={Math.max(1, total)} value={read} aria-label="Files read" />
    </div>
  );
}

/** What the answer rests on, so that nobody takes it for more. */
function Coverage() {
  const { survey: { status, read, total } } = useApp();
  if (status !== 'ready') return null;
  if (total === 0) return <p className="brief__facts">Imports are read in JavaScript and TypeScript. This project has neither, so nothing is known about what depends on what.</p>;
  return (
    <p className="brief__facts">
      From the imports of {read === total ? '' : `${read.toLocaleString('en')} of `}
      {count(total, 'JavaScript or TypeScript file')}. What is called by other means, or checked by types alone, is not seen here.
    </p>
  );
}

function Users({ city, lens }: { city: City; lens: Extract<Lens, { kind: 'users' }> }) {
  const controller = useController();
  const { atlas, survey } = useApp();
  const users = atlas ? directUsers(atlas.graph, lens.path) : [];
  const reach = atlas ? reachOf(atlas.graph, lens.path) : new Set<string>();
  const uses = (atlas?.graph.users.get(lens.path) ?? []).filter((use, i, all) => all.findIndex((other) => other.path === use.path) === i);
  const sorted = [...uses].sort((a, b) => Number(roleOf(a.path) === 'test') - Number(roleOf(b.path) === 'test'));
  const tests = [...reach].filter((path) => roleOf(path) === 'test').length;
  const link = githubFileUrl(city.snapshot, lens.path, null);
  return (
    <>
      <header>
        <p className="brief__kind">Who uses</p>
        <h2 id="brief-title" title={lens.path}>{baseName(lens.path)}</h2>
        <p className="brief__facts">{folderOf(lens.path)}</p>
      </header>
      <div className="brief__actions">
        <button type="button" className="button button--light" onClick={() => controller.openFile(lens.path)}>
          Open the file
        </button>
        <button type="button" className="button button--quiet" onClick={() => void controller.copyLink()}>
          Copy link
        </button>
        {link && (
          <a className="button button--quiet" href={link} target="_blank" rel="noreferrer">
            Open on GitHub
          </a>
        )}
      </div>
      <Reading />
      {survey.status === 'ready' && (
        <section>
          <p>
            {users.length === 0
              ? 'No file here imports it.'
              : `${count(users.length, 'file')} ${users.length === 1 ? 'imports' : 'import'} it. With everything that stands on them it is ${count(reach.size, 'file')}, ${tests === 0 ? 'and no test' : `${count(tests, 'test')} among them`}.`}
          </p>
          <Long
            items={sorted}
            most={16}
            list="ul"
            render={({ path, line, names }) => (
              <li key={path}>
                <button type="button" className="brief__file" title={`${path}, line ${line}`} onClick={() => controller.openFile(path, line)}>
                  <span className="brief__folder">{shortFolder(path)}</span>
                  {baseName(path)}
                </button>
                <span className="brief__note">{names.includes('*') || names.length === 0 ? 'the whole file' : names.join(', ')}</span>
              </li>
            )}
          />
        </section>
      )}
      <Coverage />
    </>
  );
}

const REASONS: Readonly<Record<GuideStop['why'], (stop: GuideStop) => string>> = {
  readme: () => 'what the project says about itself',
  entry: () => 'by its name, the way in',
  hub: ({ count: users }) => `${users} files import it`,
  conductor: ({ count: parts }) => `brings ${parts} other files together`,
  test: ({ of }) => `shows ${baseName(of ?? '')} in use`,
};

function Start() {
  const { guide } = useApp();
  return (
    <>
      <header>
        <p className="brief__kind">Where to start</p>
        <h2 id="brief-title">A first walk through the project</h2>
      </header>
      {guide && <Actions verb="walk" />}
      <Reading />
      {guide && (
        <section>
          <ol>
            {guide.map((stop) => (
              <Stop key={stop.path} path={stop.path} note={REASONS[stop.why](stop)} />
            ))}
          </ol>
          <p className="brief__facts">Chosen by counting imports, so it knows what is central and not what is important.</p>
        </section>
      )}
      <Coverage />
    </>
  );
}
