import { memo, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { City, OpenFile } from '../app/state.ts';
import { roleOf, TRAVEL_EXTENSIONS } from '../domain/roles.ts';
import type { ImportEdge, SourceDocument, Token, UnresolvedReason } from '../domain/types.ts';
import { useController } from './context.ts';

const CHUNK = 80;

/** Every line has the height that the style sheet names, so any line is found without measuring the text above it. */
const lengthOf = (element: Element, name: '--line' | '--gutter') => parseFloat(getComputedStyle(element).getPropertyValue(name));

const WHY_NOT: Record<UnresolvedReason, string> = {
  'not-found': 'not in this repository',
  'outside-repository': 'outside the repository',
  'partial-tree': 'not in the part GitHub listed',
};

interface Props {
  readonly city: City;
  readonly file: OpenFile;
  readonly document: SourceDocument;
}

export function SourceView({ city, file, document: source }: Props) {
  const controller = useController();
  const scroller = useRef<HTMLDivElement>(null);
  const { line, scrollTop } = file;
  const prose = roleOf(file.path) === 'document';

  const imports = useMemo(() => {
    const byLine = new Map<number, ImportEdge[]>();
    for (const edge of source.imports) byLine.set(edge.range.endLine, [...(byLine.get(edge.range.endLine) ?? []), edge]);
    return byLine;
  }, [source]);
  const chunks = useMemo(
    () => Array.from({ length: Math.ceil(source.lines.length / CHUNK) }, (_, index) => source.lines.slice(index * CHUNK, (index + 1) * CHUNK)),
    [source],
  );

  const settle = useEffectEvent(() => {
    const element = scroller.current;
    if (!element) return;
    // Prose wraps, so the place of its lines has to be measured. Code does not.
    const top = !line ? 0 : prose ? (element.querySelector<HTMLElement>(`[data-line="${line}"]`)?.offsetTop ?? 0) : (line - 1) * lengthOf(element, '--line');
    element.scrollTop = scrollTop ?? top - element.clientHeight * 0.3;
    controller.reportScroll(element.scrollTop);
    // Someone who comes back stands again at the import they took.
    const origin = scrollTop === null || !line ? null : element.querySelector<HTMLElement>(`[data-imports-at="${line}"] button`);
    (origin ?? element).focus({ preventScroll: true });
    controller.remember();
  });
  useLayoutEffect(() => settle(), [source]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let timer = 0;
    const onScroll = () => {
      controller.reportScroll(element.scrollTop);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => controller.remember(), 250);
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      element.removeEventListener('scroll', onScroll);
    };
  }, [controller]);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement) || event.target.closest('button')) return;
    const row = event.target.closest<HTMLElement>('[data-line]');
    const element = scroller.current;
    if (!row || !element) return;
    const gutter = event.clientX - element.getBoundingClientRect().left;
    if (gutter < lengthOf(element, '--gutter')) controller.selectLine(Number(row.dataset.line));
  };

  return (
    <>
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
      <Footnote document={source} />
    </>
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
              {tokens.map((token, at) =>
                token.kind === 'plain' ? token.text : (
                  <span key={at} data-kind={token.kind}>
                    {token.text}
                  </span>
                ),
              )}
            </code>
            {edges?.map((edge) => <Crossing key={edge.id} edge={edge} city={city} from={from} />)}
          </div>
        );
      })}
    </div>
  );
});

/** What can be done with an import: go there, choose between several, or read why it leads nowhere. */
function Crossing({ edge, city, from }: { edge: ImportEdge; city: City; from: string }) {
  const controller = useController();
  const [choosing, setChoosing] = useState(false);
  const { resolution } = edge;
  if (resolution.status === 'unresolved') return <span className="crossing crossing--none">{WHY_NOT[resolution.reason]}</span>;
  if (resolution.status === 'ambiguous') {
    return (
      <span className="crossing" data-imports-at={edge.range.line}>
        {choosing ? (
          resolution.candidates.map((path) => (
            <button key={path} type="button" onClick={() => controller.follow(edge, path)}>
              {path}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setChoosing(true)}>
            {resolution.candidates.length} files match
          </button>
        )}
      </span>
    );
  }
  const { path } = resolution;
  return (
    <span className="crossing" data-imports-at={edge.range.line}>
      <button type="button" title={path} aria-label={`Follow import to ${path}`} onClick={() => controller.follow(edge, path)}>
        <Way over={crossesWater(city, from, path)} />
        <span>Follow import</span>
      </button>
    </span>
  );
}

/** A bridge when the target stands on another island, a street when it is on this one. */
function Way({ over }: { over: boolean }) {
  return (
    <svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true">
      <path d={over ? 'M1 8.5C6 1 15 1 20 7.5' : 'M1 5H20'} />
      <path d={over ? 'M20.6 3.6V8.1H16.2' : 'M17 1.8 20.4 5 17 8.2'} />
    </svg>
  );
}

function crossesWater({ layout }: City, from: string, to: string): boolean {
  const island = (path: string) => layout.parcels[layout.parcelByPath.get(path) ?? -1]?.island;
  return island(from) !== island(to);
}

const NAMES = TRAVEL_EXTENSIONS.slice(0, 2).join(', ');

function Footnote({ document: source }: { document: SourceDocument }) {
  const text =
    source.travel === 'unsupported-language' && ['source', 'test'].includes(roleOf(source.path))
      ? `Imports can be followed in JavaScript and TypeScript (${NAMES} and relatives), not in this language yet.`
      : source.travel === 'syntax-error'
        ? 'This file could not be parsed, so its imports are not offered.'
        : source.external.length > 0
          ? `Packages outside this city: ${source.external.join(', ')}`
          : null;
  return text && <p className="source__note">{text}</p>;
}
