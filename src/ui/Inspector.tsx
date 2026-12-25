import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { City, OpenFile } from '../app/state.ts';
import { nextStop, tourOf } from '../app/tour.ts';
import { directUsers } from '../code/graph.ts';
import { nameFor, reasonsOf } from '../code/impact.ts';
import { githubFileUrl } from '../domain/links.ts';
import { baseName, folderOf } from '../domain/paths.ts';
import { canTravelFrom, looksBinary, roleOf } from '../domain/roles.ts';
import type { ChangedFile, RefusalReason, SourceDocument } from '../domain/types.ts';
import { useApp, useController } from './context.ts';
import { reasonOf } from './Notices.tsx';
import { DiffView } from './DiffView.tsx';
import { Footnote, SourceView } from './SourceView.tsx';

const REFUSALS: Record<RefusalReason, string> = {
  'too-large': 'This file is larger than 128 KB, so it is not shown here.',
  binary: 'This is a binary file. It has no text to read.',
  lfs: 'Git keeps only a pointer here. The file itself is in Large File Storage.',
  symlink: 'This is a symbolic link to another path.',
  submodule: 'This is a submodule, a link to another repository.',
  encoding: 'This file is not written in UTF-8, so its text cannot be shown.',
};

/** The room behind the door. Its line-number rule is the seam of light that opened in the façade. */
export function Inspector({ city, file }: { city: City; file: OpenFile }) {
  const controller = useController();
  const { journey } = useApp();
  const panel = useRef<HTMLElement>(null);
  const rule = useRef<HTMLDivElement>(null);
  const { snapshot } = city;
  const link = githubFileUrl(snapshot, file.path, file.line);
  const folder = folderOf(file.path);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const measure = () => {
      const { left, top } = element.getBoundingClientRect();
      const beside = left > 40;
      controller.setInsets(beside ? 1 - left / window.innerWidth : 0, beside ? 0 : 1 - top / window.innerHeight);
    };
    const seam = controller.seam();
    measure();
    if (seam && rule.current) unfold(element, rule.current, seam);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      controller.setInsets(0, 0);
    };
  }, [controller]);

  useEffect(() => {
    if (file.status !== 'ready') panel.current?.focus({ preventScroll: true });
  }, [file.status]);

  return (
    <article className="inspector" ref={panel} tabIndex={-1} aria-label={file.path}>
      <header className="inspector__head">
        <button type="button" className="button button--quiet inspector__back" onClick={() => controller.back()}>
          Back
        </button>
        <h1 title={file.path}>
          {folder !== '' && <span className="inspector__folder">{folder}/</span>}
          <span>{baseName(file.path)}</span>
        </h1>
        <div className="inspector__actions">
          {journey?.walked && journey.to === file.path && (
            <button type="button" className="button button--quiet" onClick={() => controller.showRoute()}>
              See the route
            </button>
          )}
          <UsersButton path={file.path} />
          <button type="button" className="button button--quiet" onClick={() => void controller.copyLink()}>
            Copy link
          </button>
          {link && (
            <a className="button button--quiet" href={link} target="_blank" rel="noreferrer">
              Open on GitHub
            </a>
          )}
        </div>
        <NextStop path={file.path} />
      </header>
      <div className="inspector__body">
        <div className="inspector__rule" ref={rule} />
        {file.status === 'loading' && <p className="card">Reading the file</p>}
        {file.status === 'refused' && file.refusal && <p className="card">{REFUSALS[file.refusal]}</p>}
        {file.status === 'failed' && file.failure && (
          <div className="card" role="alert">
            <p>{reasonOf(file.failure)}</p>
            <button type="button" className="button button--light" onClick={() => controller.retry()}>
              Try again
            </button>
          </div>
        )}
        {file.status === 'ready' && file.document && <Reader city={city} file={file} document={file.document} changed={snapshot.change?.files.find(({ path }) => path === file.path)} />}
      </div>
    </article>
  );
}

/** The text, and for a file of the pull request what was done to it. */
function Reader({ city, file, document: source, changed }: { city: City; file: OpenFile; document: SourceDocument; changed: ChangedFile | undefined }) {
  const hunks = changed?.hunks ?? [];
  // A link to a line outside the changes means the file, not the difference.
  const [whole, setWhole] = useState(() => hunks.length === 0 || (file.line !== null && !hunks.some(({ lines }) => lines.some(({ line }) => line === file.line))));
  return (
    <div className="reader">
      <Remark path={file.path} />
      {changed && (
        <div className="reader__modes">
          {hunks.length > 0 ? (
            <>
              <button type="button" className="button button--quiet" aria-pressed={!whole} onClick={() => setWhole(false)}>
                Changes
              </button>
              <button type="button" className="button button--quiet" aria-pressed={whole} onClick={() => setWhole(true)}>
                Whole file
              </button>
            </>
          ) : (
            <p>{changed.status === 'renamed' ? `Moved here from ${changed.previousPath ?? 'another place'}.` : 'GitHub sent no difference for this file, only the file itself.'}</p>
          )}
        </div>
      )}
      {whole ? <SourceView city={city} file={file} document={source} /> : <DiffView city={city} file={file} document={source} hunks={hunks} />}
      {whole && <Footnote document={source} />}
    </div>
  );
}

/** Why the map sends somebody to a file that the pull request does not touch. */
function Remark({ path }: { path: string }) {
  const { review } = useApp();
  const mine = (review?.findings ?? []).filter((finding) => finding.path === path && finding.level !== 'inside');
  if (mine.length === 0) return null;
  return (
    <ul className="reader__remark">
      {mine.map((finding) => {
        const { target, level, names, members, line } = finding;
        const what = members.length > 0 ? reasonsOf([finding]).slice(0, 4).join(', ') : 'its declaration';
        return (
          <li key={`${target}:${level}`}>
            Line {line} imports {names.slice(0, 4).map((name) => nameFor(name, target)).join(', ')}
            {level === 'broken' ? ', which this pull request took away from ' : `. This pull request changed ${what} in `}
            {baseName(target)}.
          </li>
        );
      })}
    </ul>
  );
}

function UsersButton({ path }: { path: string }) {
  const controller = useController();
  const { atlas, lens } = useApp();
  const asked = canTravelFrom(path) || (roleOf(path) !== 'document' && !looksBinary(path));
  if (!asked || lens) return null;
  const users = atlas ? directUsers(atlas.graph, path).length : null;
  return (
    <button type="button" className="button button--quiet" onClick={() => controller.askUsers(path)}>
      {users === null ? 'Who uses it' : `Used by ${users} ${users === 1 ? 'file' : 'files'}`}
    </button>
  );
}

/** Where the route goes on from here. */
function NextStop({ path }: { path: string }) {
  const controller = useController();
  const app = useApp();
  const tour = tourOf(app);
  if (!tour) return null;
  const next = nextStop(tour, path, app.visited);
  const at = tour.paths.indexOf(path);
  return (
    <p className="inspector__route">
      {at >= 0 && <span>Stop {at + 1} of {tour.paths.length}</span>}
      {next ? (
        <button type="button" className="button button--light" title={next} onClick={() => controller.openNext()}>
          Next: {baseName(next)}
        </button>
      ) : (
        <button type="button" className="button button--light" onClick={() => controller.openOverview()}>
          All read, back to the map
        </button>
      )}
    </p>
  );
}

const EASE = 'cubic-bezier(0.2, 0.7, 0.1, 1)';

/** The seam leaves the façade, becomes the rule, and the page opens on both sides of it. */
function unfold(panel: HTMLElement, rule: HTMLElement, seam: { x: number; y: number }): void {
  const box = rule.getBoundingClientRect();
  const page = panel.getBoundingClientRect();
  const height = Math.min(150, window.innerHeight * 0.2);
  rule.animate(
    [
      { transform: `translate(${seam.x - box.left}px, ${seam.y - height / 2 - box.top}px) scale(3, ${height / box.height})` },
      { transform: 'none' },
    ],
    { duration: 620, easing: EASE },
  );
  const at = box.left - page.left;
  const parts = panel.querySelectorAll<HTMLElement>('.inspector__head, .inspector__body > :not(.inspector__rule)');
  for (const part of parts) {
    part.animate(
      [
        { opacity: 0, clipPath: `inset(0 ${page.width - at}px 0 ${at}px)` },
        { opacity: 1, clipPath: 'inset(0 0 0 0)' },
      ],
      { duration: 460, delay: 240, easing: EASE, fill: 'backwards' },
    );
  }
  panel.animate([{ '--page': 0 }, { '--page': 1 }], { duration: 420, delay: 160, fill: 'backwards', easing: 'ease-out' });
}
