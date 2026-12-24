import { baseName } from '../domain/paths.ts';
import { useController } from './context.ts';

/** The directory at the entrance of a building that many small files share. */
export function GroupList({ label, paths, ashore = false }: { label: string; paths: readonly string[]; ashore?: boolean }) {
  const controller = useController();
  return (
    <section className="group" aria-labelledby="group-title">
      <h2 id="group-title">{label === '' ? 'Top level' : label}</h2>
      <p>
        {ashore
          ? `${paths.length.toLocaleString('en')} ${paths.length === 1 ? 'file' : 'files'} on this island. Choose where to go ashore.`
          : `${paths.length.toLocaleString('en')} small files share this building.`}
      </p>
      <ul>
        {paths.map((path, index) => (
          <li key={path}>
            <button type="button" autoFocus={index === 0} title={path} onClick={() => (ashore ? controller.goAshore(path) : controller.openFile(path))}>
              {baseName(path)}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="button button--text" onClick={() => controller.back()}>
        Close
      </button>
    </section>
  );
}
