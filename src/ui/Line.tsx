import { useState } from 'react';
import type { City } from '../app/state.ts';
import type { ImportEdge, Token, UnresolvedReason } from '../domain/types.ts';
import { useController } from './context.ts';

const WHY_NOT: Record<UnresolvedReason, string> = {
  'not-found': 'not in this repository',
  'outside-repository': 'outside the repository',
  'partial-tree': 'not in the part GitHub listed',
  package: 'a package from outside',
};

/** The coloured text of one line. */
export function Code({ tokens }: { tokens: readonly Token[] }) {
  return tokens.map((token, at) =>
    token.kind === 'plain' ? token.text : (
      <span key={at} data-kind={token.kind}>
        {token.text}
      </span>
    ),
  );
}

/** What can be done with an import: go there, choose between several, or read why it leads nowhere. */
export function Crossing({ edge, city, from }: { edge: ImportEdge; city: City; from: string }) {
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

/** Imports by the line on which each one ends. */
export function importsByLine(imports: readonly ImportEdge[]): ReadonlyMap<number, readonly ImportEdge[]> {
  const byLine = new Map<number, ImportEdge[]>();
  for (const edge of imports) byLine.set(edge.range.endLine, [...(byLine.get(edge.range.endLine) ?? []), edge]);
  return byLine;
}
