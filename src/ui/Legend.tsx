import type { City, Look } from '../app/state.ts';
import type { BuildingKind } from '../domain/types.ts';
import { useApp } from './context.ts';

interface Words {
  readonly kinds: Readonly<Record<BuildingKind, string>>;
  readonly path: string;
  readonly changed: string;
  readonly course: string;
  readonly scenery: string;
}

/** What the same facts look like in each look. */
const WORDS: Readonly<Record<Look, Words>> = {
  harbour: {
    kinds: { tower: 'Glass and concrete', library: 'Colonnade', workshop: 'Saw-tooth roof', warehouse: 'Warehouse', group: 'Terrace with many doors' },
    path: 'Thread of light',
    changed: 'Light on the roof',
    course: 'Marked water',
    scenery: 'People, boats, waves, lit windows, weather and the northern light',
  },
  blocks: {
    kinds: { tower: 'Broken top', library: 'Steps on all sides', workshop: 'Top like a comb', warehouse: 'Plain block', group: 'Row of small stacks' },
    path: 'Line of red cubes',
    changed: 'Red top',
    course: 'Marked water',
    scenery: 'Walking cubes, falling digits, digits on walls, waves and weather',
  },
};

const MEANINGS: readonly (readonly [BuildingKind, string])[] = [
  ['tower', 'source file'],
  ['library', 'documentation'],
  ['workshop', 'tests'],
  ['warehouse', 'settings, data, images'],
  ['group', 'small files of one folder'],
];

export function Legend({ city, onClose }: { city: City; onClose: () => void }) {
  const words = WORDS[useApp().look];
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
        {MEANINGS.filter(([kind]) => present.has(kind)).map(([kind, meaning]) => (
          <div key={kind}>
            <dt>{words.kinds[kind]}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
        <div>
          <dt>Height</dt>
          <dd>File size, on a logarithmic scale</dd>
        </div>
        <div>
          <dt>{words.path}</dt>
          <dd>The import you followed</dd>
        </div>
        {lastCommit && lastCommit.paths.length > 0 && (
          <div>
            <dt>{words.changed}</dt>
            <dd>
              Changed in the last commit, “{lastCommit.title}”{lastCommit.partial ? '. GitHub lists only part of it' : ''}
            </dd>
          </div>
        )}
        <div>
          <dt>{words.course}</dt>
          <dd>Your course to the file you chose</dd>
        </div>
        <div>
          <dt>The rest</dt>
          <dd>Scenery. {words.scenery} say nothing about the project.</dd>
        </div>
      </dl>
      <button type="button" className="button button--text" onClick={onClose}>
        Close
      </button>
    </section>
  );
}
