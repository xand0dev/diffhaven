import type { City } from '../app/state.ts';
import type { BuildingKind } from '../domain/types.ts';

const KINDS: readonly (readonly [BuildingKind, string, string])[] = [
  ['tower', 'Glass and concrete', 'source file'],
  ['library', 'Colonnade', 'documentation'],
  ['workshop', 'Saw-tooth roof', 'tests'],
  ['warehouse', 'Warehouse', 'settings, data, images'],
  ['group', 'Terrace with many doors', 'small files of one folder'],
];

export function Legend({ city, onClose }: { city: City; onClose: () => void }) {
  const { snapshot, layout } = city;
  const present = new Set(layout.parcels.map((parcel) => parcel.kind));
  const { lastCommit } = snapshot;
  return (
    <section className="legend" aria-label="Legend">
      <dl>
        <div>
          <dt>Islands</dt>
          <dd>Folders. Files at the top level stand on the wharf.</dd>
        </div>
        {KINDS.filter(([kind]) => present.has(kind)).map(([kind, look, meaning]) => (
          <div key={kind}>
            <dt>{look}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
        <div>
          <dt>Height</dt>
          <dd>File size, on a logarithmic scale</dd>
        </div>
        <div>
          <dt>Thread of light</dt>
          <dd>The import you followed</dd>
        </div>
        {lastCommit && lastCommit.paths.length > 0 && (
          <div>
            <dt>Light on the roof</dt>
            <dd>
              Changed in the last commit, “{lastCommit.title}”{lastCommit.partial ? '. GitHub lists only part of it' : ''}
            </dd>
          </div>
        )}
        <div>
          <dt>Marked water</dt>
          <dd>Your course to the file you chose</dd>
        </div>
        <div>
          <dt>The rest</dt>
          <dd>Scenery. People, boats, waves, lit windows, weather and the northern light say nothing about the project.</dd>
        </div>
      </dl>
      <button type="button" className="button button--text" onClick={onClose}>
        Close
      </button>
    </section>
  );
}
