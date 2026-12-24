import { useMemo, useState } from 'react';
import type { City } from '../app/state.ts';
import { baseName, folderOf } from '../domain/paths.ts';
import { useApp, useController } from './context.ts';

/** The city as a list, for browsers that cannot draw it. */
export function FolderBrowser({ city }: { city: City }) {
  const controller = useController();
  const { file } = useApp();
  const [folder, setFolder] = useState(() => folderOf(file?.path ?? ''));
  const { folders, files } = useMemo(() => contentsOf(city, folder), [city, folder]);
  const steps = folder === '' ? [] : folder.split('/');
  return (
    <nav className="browser" aria-label="Folders">
      <p className="browser__why">This browser cannot draw the city, because WebGL2 is not available. Everything can still be read here.</p>
      <p className="browser__path">
        <button type="button" onClick={() => setFolder('')}>
          Top level
        </button>
        {steps.map((step, index) => (
          <button key={index} type="button" onClick={() => setFolder(steps.slice(0, index + 1).join('/'))}>
            {step}
          </button>
        ))}
      </p>
      <ul>
        {folders.map((name) => (
          <li key={name}>
            <button type="button" className="browser__folder" onClick={() => setFolder(folder === '' ? name : `${folder}/${name}`)}>
              {name}/
            </button>
          </li>
        ))}
        {files.map((path) => (
          <li key={path}>
            <button type="button" aria-current={file?.path === path} onClick={() => controller.openFile(path)}>
              {baseName(path)}
            </button>
            {city.snapshot.suggestedPath === path && <span className="browser__hint">a place to start</span>}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function contentsOf({ snapshot }: City, folder: string): { folders: string[]; files: string[] } {
  const prefix = folder === '' ? '' : `${folder}/`;
  const folders = new Set<string>();
  const files: string[] = [];
  for (const { path } of snapshot.files) {
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash < 0) files.push(path);
    else folders.add(rest.slice(0, slash));
  }
  return { folders: [...folders], files };
}
