import { memo, useMemo } from 'react';
import type { City, OpenFile } from '../app/state.ts';
import { roleOf, TRAVEL_EXTENSIONS } from '../domain/roles.ts';
import type { ImportEdge, SourceDocument, Token } from '../domain/types.ts';
import { Code, Crossing, importsByLine } from './Line.tsx';
import { lengthOf, useReading } from './reading.ts';

const CHUNK = 80;

interface Props {
  readonly city: City;
  readonly file: OpenFile;
  readonly document: SourceDocument;
}

export function SourceView({ city, file, document: source }: Props) {
  const { line } = file;
  const prose = roleOf(file.path) === 'document';

  const imports = useMemo(() => importsByLine(source.imports), [source]);
  const chunks = useMemo(
    () => Array.from({ length: Math.ceil(source.lines.length / CHUNK) }, (_, index) => source.lines.slice(index * CHUNK, (index + 1) * CHUNK)),
    [source],
  );

  const { scroller, onClick } = useReading(file, (element) => {
    if (!line) return 0;
    // Prose wraps, so the place of its lines has to be measured. Code does not.
    return prose ? (element.querySelector<HTMLElement>(`[data-line="${line}"]`)?.offsetTop ?? 0) : (line - 1) * lengthOf(element, '--line');
  });

  return (
    <div className={prose ? 'source source--prose' : 'source'} ref={scroller} tabIndex={0} role="region" aria-label="Source" onClick={onClick}>
      <div className="source__sheet">
        {chunks.map((lines, index) => (
          <Chunk
            key={index}
            first={index * CHUNK + 1}
            lines={lines}
            selected={line !== null && line > index * CHUNK && line <= (index + 1) * CHUNK ? line : null}
            imports={imports}
            city={city}
            from={source.path}
          />
        ))}
      </div>
    </div>
  );
}

interface ChunkProps {
  readonly first: number;
  readonly lines: readonly (readonly Token[])[];
  readonly selected: number | null;
  readonly imports: ReadonlyMap<number, readonly ImportEdge[]>;
  readonly city: City;
  readonly from: string;
}

const Chunk = memo(function Chunk({ first, lines, selected, imports, city, from }: ChunkProps) {
  return (
    <div className="source__chunk" style={{ containIntrinsicBlockSize: `calc(var(--line) * ${lines.length})` }}>
      {lines.map((tokens, index) => {
        const number = first + index;
        const edges = imports.get(number);
        return (
          <div key={number} className="line" data-line={number} data-selected={number === selected || undefined}>
            <code>
              <Code tokens={tokens} />
            </code>
            {edges?.map((edge) => <Crossing key={edge.id} edge={edge} city={city} from={from} />)}
          </div>
        );
      })}
    </div>
  );
});

const NAMES = TRAVEL_EXTENSIONS.slice(0, 2).join(', ');

export function Footnote({ document: source }: { document: SourceDocument }) {
  const text =
    source.travel === 'unsupported-language' && ['source', 'test'].includes(roleOf(source.path))
      ? `Imports can be followed in JavaScript and TypeScript (${NAMES} and relatives), not in this language yet.`
      : source.travel === 'syntax-error'
        ? 'This file could not be parsed, so its imports are not offered.'
        : source.outside.length > 0
          ? `Packages outside this city: ${[...new Set(source.outside.map((edge) => edge.specifier))].join(', ')}`
          : null;
  return text && <p className="source__note">{text}</p>;
}
