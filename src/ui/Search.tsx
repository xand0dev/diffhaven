import { useDeferredValue, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { searchPaths } from '../app/search.ts';
import type { City } from '../app/state.ts';
import { baseName, folderOf } from '../domain/paths.ts';
import { useController } from './context.ts';

export const SEARCH_ID = 'find-file';
const LIST_ID = 'found-files';

export function Search({ city }: { city: City }) {
  const controller = useController();
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const asked = useDeferredValue(query);
  const found = useMemo(() => searchPaths(city.snapshot.files, asked), [city, asked]);
  const shown = open && query.trim() !== '';

  const choose = (path: string | undefined) => {
    if (path === undefined) return;
    setOpen(false);
    setQuery('');
    field.current?.blur();
    controller.openFile(path);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step !== 0 && found.length > 0) {
      event.preventDefault();
      setActive((active + step + found.length) % found.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // The list may still be a keystroke behind; Enter means what is in the field.
      choose((asked === query ? found : searchPaths(city.snapshot.files, query))[active]);
    } else if (event.key === 'Escape' && (query !== '' || open)) {
      event.preventDefault();
      setQuery('');
      setOpen(false);
      field.current?.blur();
    }
  };

  return (
    <div className="search" role="search">
      <input
        ref={field}
        id={SEARCH_ID}
        type="text"
        role="combobox"
        aria-label="Find a file"
        aria-expanded={shown}
        aria-controls={LIST_ID}
        aria-autocomplete="list"
        aria-activedescendant={shown && found.length > 0 ? `${LIST_ID}-${active}` : undefined}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Find a file"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <kbd aria-hidden="true">/</kbd>
      <ul id={LIST_ID} role="listbox" aria-label="Files" hidden={!shown}>
        {shown &&
          found.map((path, index) => (
            <li
              key={path}
              id={`${LIST_ID}-${index}`}
              role="option"
              aria-selected={index === active}
              ref={(item) => {
                if (index === active) item?.scrollIntoView({ block: 'nearest' });
              }}
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(path)}
            >
              <span>{baseName(path)}</span>
              <span className="search__folder">{folderOf(path)}</span>
            </li>
          ))}
        {shown && found.length === 0 && <li className="search__none">No path matches</li>}
      </ul>
    </div>
  );
}
