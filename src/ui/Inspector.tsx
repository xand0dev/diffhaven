import { useEffect, useLayoutEffect, useRef } from 'react';
import type { City, OpenFile } from '../app/state.ts';
import { githubFileUrl } from '../domain/links.ts';
import { baseName, folderOf } from '../domain/paths.ts';
import type { RefusalReason } from '../domain/types.ts';
import { useApp, useController } from './context.ts';
import { reasonOf } from './Notices.tsx';
import { SourceView } from './SourceView.tsx';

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
          <button type="button" className="button button--quiet" onClick={() => void controller.copyLink()}>
            Copy link
          </button>
          {link && (
            <a className="button button--quiet" href={link} target="_blank" rel="noreferrer">
              Open on GitHub
            </a>
          )}
        </div>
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
        {file.status === 'ready' && file.document && <SourceView city={city} file={file} document={file.document} />}
      </div>
    </article>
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
