import type { City, Look } from '../app/state.ts';
import type { BuildingKind, Character } from '../domain/types.ts';
import { useApp } from './context.ts';

interface Words {
  readonly kinds: Readonly<Record<BuildingKind, string>>;
  readonly path: string;
  readonly changed: string;
  readonly course: string;
  readonly scenery: string;
  readonly quiet: string;
}

/** What the same facts look like in each look. */
const WORDS: Readonly<Record<Look, Words>> = {
  harbour: {
    kinds: { tower: 'Glass and concrete', library: 'Colonnade', workshop: 'Saw-tooth roof', warehouse: 'Warehouse', group: 'Terrace with many doors' },
    path: 'Thread of light',
    changed: 'Light on the roof',
    course: 'Marked water',
    scenery: 'People, boats, beaches, cranes and towers on squares, waves, lit windows, weather and the northern light',
    quiet: 'Dark windows',
  },
  blocks: {
    kinds: { tower: 'Broken top', library: 'Steps on all sides', workshop: 'Top like a comb', warehouse: 'Plain block', group: 'Row of small stacks' },
    path: 'Line of red cubes',
    changed: 'Red top',
    course: 'Marked water',
    scenery: 'Walking cubes, beaches, cranes and towers on squares, falling digits, digits on walls, lit panes, lamps, the disc in the sky, waves and weather',
    quiet: 'Black steel',
  },
  sicily: {
    kinds: { tower: 'House with a tiled roof', library: 'Arcade with a red dome', workshop: 'Boat sheds', warehouse: 'White cube with a blue door', group: 'Row of narrow houses' },
    path: 'Carpet of petals',
    changed: 'Flag on the roof',
    course: 'Paper lanterns on the water',
    scenery: 'People, boats, beaches, cranes and towers on squares, trees, flowers, laundry, market stalls, lamps, waves, weather, the volcano and its smoke',
    quiet: 'Faded walls',
  },
};

const MEANINGS: readonly (readonly [BuildingKind, string])[] = [
  ['tower', 'source file'],
  ['library', 'documentation'],
  ['workshop', 'tests'],
  ['warehouse', 'settings, data, images'],
  ['group', 'small files of one folder'],
];

/** What a quarter is like follows from what most stands out in it, see `layout/quarters.ts`. */
const QUARTERS: readonly (readonly [Character, string])[] = [
  ['gardens', 'gardens where there is much documentation'],
  ['shipyard', 'shipyards where there are many tests'],
  ['docks', 'docks where there are many settings, data and images'],
  ['village', 'fishing villages where there are examples and playgrounds'],
];

const sentence = (parts: readonly string[]): string => {
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export function Legend({ city, onClose }: { city: City; onClose: () => void }) {
  const { look, lens } = useApp();
  const words = WORDS[look];
  const { snapshot, layout } = city;
  const { change } = snapshot;
  const characters = new Set(layout.islands.map(({ character }) => character));
  const present = new Set(layout.parcels.map((parcel) => parcel.kind));
  const { lastCommit } = snapshot;
  return (
    <section className="legend" aria-label="Legend">
      <dl>
        {(lens || change) && (
          <>
            <div>
              <dt>Column of light</dt>
              <dd>{lens?.kind === 'users' ? 'The file you asked about' : lens ? 'A stop of the first walk' : 'Changed in the pull request. In pieces: a new file. Beating, with an exclamation mark: it imports something that is gone'}</dd>
            </div>
            {!lens && (
              <div>
                <dt>Question mark</dt>
                <dd>Not in the pull request, but the declaration of something it imports changed</dd>
              </div>
            )}
            {lens?.kind !== 'start' && (
              <div>
                <dt>Arc</dt>
                <dd>An import. Sparks run from {lens ? 'the file' : 'what changed'} to what uses it</dd>
              </div>
            )}
            <div>
              <dt>{words.quiet}</dt>
              <dd>Not part of the answer</dd>
            </div>
          </>
        )}
        <div>
          <dt>Islands</dt>
          <dd>Folders. A large folder is several quarters with narrow canals between them. Files at the top level stand on the wharf.</dd>
        </div>
        {QUARTERS.some(([character]) => characters.has(character)) && (
          <div>
            <dt>Quarters</dt>
            <dd>{sentence(QUARTERS.filter(([character]) => characters.has(character)).map(([, text]) => text))}. The rest are towns, and their colours only tell them apart.</dd>
          </div>
        )}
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
