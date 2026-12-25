import { useEffect } from 'react';
import type { Failure, FailureKind } from '../app/state.ts';
import { useApp, useController } from './context.ts';

const REASONS: Record<FailureKind, string> = {
  'not-found': 'GitHub has no public repository at this address. It may be private, renamed or misspelled.',
  'no-pull': 'There is no pull request with this number here, or the repository is private.',
  empty: 'This repository has no files yet, so there is nothing to build.',
  'rate-limited': 'GitHub allows 60 anonymous requests an hour, and they are used up.',
  refused: 'GitHub does not give access to this repository.',
  network: 'GitHub did not answer. Check the connection and try again.',
  'snapshot-gone': 'The commit in this link is no longer on GitHub.',
  malformed: 'GitHub sent an answer that could not be read.',
  'invalid-link': 'The address of this page is damaged. Open a repository from the start instead.',
};

export function reasonOf({ kind, resetAt }: Failure): string {
  if (kind !== 'rate-limited' || resetAt === null) return REASONS[kind];
  const time = new Date(resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${REASONS[kind]} The limit resets at ${time}.`;
}

export function FailureMessage() {
  const { failure } = useApp();
  const controller = useController();
  if (!failure) return null;
  const { kind } = failure;
  return (
    <div className="failure" role="alert">
      <p>{reasonOf(failure)}</p>
      <div className="failure__actions">
        {kind === 'snapshot-gone' && (
          <button type="button" className="button button--light" onClick={() => controller.openCurrentVersion()}>
            Open current version
          </button>
        )}
        {(kind === 'network' || kind === 'malformed' || kind === 'rate-limited') && (
          <button type="button" className="button button--light" onClick={() => controller.retry()}>
            Try again
          </button>
        )}
        <button type="button" className="button button--text" onClick={() => controller.openLanding()}>
          Choose another repository
        </button>
        {kind === 'rate-limited' && (
          <button type="button" className="button button--text" onClick={() => controller.openDemo()}>
            Try the demo
          </button>
        )}
      </div>
    </div>
  );
}

/** One line for things that happened and need no decision. */
export function NoticeLine() {
  const { notice } = useApp();
  const controller = useController();
  useEffect(() => {
    if (notice?.kind !== 'copied') return;
    const timer = window.setTimeout(() => controller.dismissNotice(), 2600);
    return () => window.clearTimeout(timer);
  }, [notice, controller]);
  if (!notice) return null;
  return (
    <div className="notice" role="status">
      {notice.kind === 'copied' && <p>{notice.what === 'link' ? 'Link copied' : 'Copied as Markdown'}</p>}
      {notice.kind === 'copy-by-hand' && (
        <p>
          The browser did not allow copying. Take the link from here:
          <input readOnly aria-label="Link to this place" value={notice.link} onFocus={(event) => event.target.select()} />
        </p>
      )}
      {notice.kind === 'missing-file' && (
        <p>
          <code>{notice.path}</code> is not in this version
          {notice.partial ? ', or belongs to the part of the tree that GitHub left out' : ''}.
        </p>
      )}
      {notice.kind !== 'copied' && (
        <button type="button" className="button button--text" onClick={() => controller.dismissNotice()}>
          Close
        </button>
      )}
    </div>
  );
}
