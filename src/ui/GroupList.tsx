import { baseName } from '../domain/paths.ts';
import { useController } from './context.ts';

/** The directory at the entrance of a building that many small files share. */
export function GroupList({ label, paths }: { label: string; paths: readonly string[] }) {
  const controller = useController();
  return (
    <section className="group" aria-labelledby="group-title">
      <h2 id="group-title">{label === '' ? 'Top level' : label}</h2>
      <p>{paths.length.toLocaleString('en')} small files share this building.</p>
      <ul>
        {paths.map((path, index) => (
          <li key={path}>
            <button type="button" autoFocus={index === 0} title={path} onClick={() => controller.openFile(path)}>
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
