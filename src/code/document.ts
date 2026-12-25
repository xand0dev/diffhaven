import { canTravelFrom } from '../domain/roles.ts';
import type { ImportEdge, SourceDocument } from '../domain/types.ts';
import { lex } from './lexer.ts';
import { toLines } from './lines.ts';
import { isRelative, type Resolver } from './resolve.ts';

/** Gives a resolver. The project's settings are worth reading only for a file that has imports without dots. */
export type ResolverFor = (bare: boolean) => Resolver | Promise<Resolver>;

function sorted(path: string, edges: readonly Omit<ImportEdge, 'resolution'>[], resolve: Resolver): Pick<SourceDocument, 'imports' | 'outside'> {
  const all = edges.map((edge): ImportEdge => ({ ...edge, resolution: resolve(path, edge.specifier) }));
  const foreign = ({ resolution }: ImportEdge) => resolution.status === 'unresolved' && resolution.reason === 'package';
  return { imports: all.filter((edge) => !foreign(edge)), outside: all.filter(foreign) };
}

/** The same document after more has become known about the project. */
export function resolveAgain(document: SourceDocument, resolve: Resolver): SourceDocument {
  const edges = [...document.imports, ...document.outside].sort((a, b) => a.range.line - b.range.line || a.range.column - b.range.column);
  return { ...document, ...sorted(document.path, edges, resolve) };
}

/** Reads one file: colours, imports with their targets, exports. The parser is fetched only when a file needs it. */
export async function readDocument(path: string, text: string, resolverFor: ResolverFor): Promise<SourceDocument> {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const plain = (travel: SourceDocument['travel']): SourceDocument => ({
    path,
    lines: toLines(clean, lex(path, clean)),
    imports: [],
    outside: [],
    exports: new Map(),
    travel,
  });
  if (!canTravelFrom(path)) return plain('unsupported-language');
  const { analyze } = await import('./analyze.ts');
  const analysis = analyze(path, clean);
  if (!analysis) return plain('syntax-error');
  return {
    path,
    lines: toLines(clean, analysis.spans),
    ...sorted(path, analysis.imports, await resolverFor(analysis.imports.some((edge) => !isRelative(edge.specifier)))),
    exports: analysis.exports,
    travel: 'supported',
  };
}

/** The line an import should land on: the one imported name that has a clear place, otherwise the first line. */
export function landingLine(document: SourceDocument, names: readonly string[]): number {
  const lines = new Set(names.map((name) => document.exports.get(name)).filter((line) => line !== undefined));
  const [line] = lines;
  return lines.size === 1 && line !== undefined ? line : 1;
}
