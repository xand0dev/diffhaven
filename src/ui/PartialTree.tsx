import type { Snapshot } from '../domain/types.ts';
import { useApp, useController } from './context.ts';

/** GitHub cuts very large trees. The visitor sees what is missing and may ask for it folder by folder. */
export function PartialTree({ snapshot }: { snapshot: Snapshot }) {
  const controller = useController();
  const { folder } = useApp();
  return (
    <details className="partial">
      <summary>Part of this city is missing</summary>
      <p>
        GitHub shortened the list of files. {snapshot.files.length.toLocaleString('en')} are shown. These folders can be loaded, one or
        two requests each:
      </p>
      <ul>
        {snapshot.pending.map((path) => (
          <li key={path}>
            <span>{path === '' ? 'Top level' : path}</span>
            <button
              type="button"
              className="button button--text"
              disabled={folder?.status === 'loading'}
              onClick={() => void controller.loadFolder(path)}
            >
              {folder?.path !== path ? 'Load' : folder.status === 'loading' ? 'Loading' : 'Failed, try again'}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
