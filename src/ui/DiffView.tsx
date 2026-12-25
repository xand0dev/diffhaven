import { useMemo } from 'react';
import type { City, OpenFile } from '../app/state.ts';
import { roleOf } from '../domain/roles.ts';
import type { DiffLine, Hunk, SourceDocument } from '../domain/types.ts';
import { Code, Crossing, importsByLine } from './Line.tsx';
import { useReading } from './reading.ts';

interface Props {
  readonly city: City;
  readonly file: OpenFile;
  readonly document: SourceDocument;
  readonly hunks: readonly Hunk[];
}

const SIGN = { added: '+', removed: '−', context: '' } as const;
const SAID = { added: 'Added: ', removed: 'Removed: ', context: '' } as const;

/** What the pull request did to a file, with a little of what stands around it. */
export function DiffView({ city, file, document: source, hunks }: Props) {
  const imports = useMemo(() => importsByLine(source.imports), [source]);
  const { scroller, onClick } = useReading(file, (element) => (file.line ? (element.querySelector<HTMLElement>(`[data-line="${file.line}"]`)?.offsetTop ?? 0) : 0));
  const prose = roleOf(file.path) === 'document';
  const row = (line: DiffLine, index: number) => {
    const edges = line.kind === 'removed' || line.line === null ? undefined : imports.get(line.line);
    return (
      <div key={index} className="line" data-change={line.kind} data-line={line.line ?? undefined} data-old={line.line === null ? line.oldLine : undefined} data-selected={(line.line !== null && line.line === file.line) || undefined}>
        <span className="line__sign" aria-hidden="true">
          {SIGN[line.kind]}
        </span>
        <code>
          {SAID[line.kind] && <span className="hidden">{SAID[line.kind]}</span>}
          {line.line === null ? line.text : <Code tokens={source.lines[line.line - 1] ?? [{ kind: 'plain', text: line.text }]} />}
        </code>
        {edges?.map((edge) => <Crossing key={edge.id} edge={edge} city={city} from={source.path} />)}
      </div>
    );
  };
  return (
    <div className={prose ? 'source source--diff source--prose' : 'source source--diff'} ref={scroller} tabIndex={0} role="region" aria-label="Changes" onClick={onClick}>
      <div className="source__sheet">
        {hunks.map((hunk, index) => (
          <div key={index} className="hunk">
            {(index > 0 || (hunk.lines[0]?.line ?? 1) > 1) && <p className="hunk__gap">{hunk.heading === '' ? 'Unchanged lines' : hunk.heading}</p>}
            {hunk.lines.map(row)}
          </div>
        ))}
      </div>
    </div>
  );
}
