import { canTravelFrom } from '../domain/roles.ts';
import type { SourceDocument } from '../domain/types.ts';
import { lex } from './lexer.ts';
import { toLines } from './lines.ts';
import { isRelative, type Resolver } from './resolve.ts';

/** Reads one file: colours, imports with their targets, exports. The parser is fetched only when a file needs it. */
export async function readDocument(path: string, text: string, resolve: Resolver): Promise<SourceDocument> {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const plain = (travel: SourceDocument['travel']): SourceDocument => ({
    path,
    lines: toLines(clean, lex(path, clean)),
    imports: [],
    external: [],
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
    imports: analysis.imports
      .filter((edge) => isRelative(edge.specifier))
      .map((edge) => ({ ...edge, resolution: resolve(path, edge.specifier) })),
    external: [...new Set(analysis.imports.filter((edge) => !isRelative(edge.specifier)).map((edge) => edge.specifier))],
    exports: analysis.exports,
    travel: 'supported',
  };
}

/** The line an import should land on: the single imported name when the target declares it, otherwise the first line. */
export function landingLine(document: SourceDocument, names: readonly string[]): number {
  const lines = names.map((name) => document.exports.get(name)).filter((line) => line !== undefined);
  return names.length === 1 || lines.length === 1 ? (lines[0] ?? 1) : Math.min(...lines, Infinity) === Infinity ? 1 : Math.min(...lines);
}
