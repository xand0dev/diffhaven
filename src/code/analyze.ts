import { parse, type ParserOptions } from '@babel/parser';
import { extensionOf } from '../domain/paths.ts';
import type { ImportEdge, SourceRange } from '../domain/types.ts';
import type { Span } from './lines.ts';

/** What the syntax of one JavaScript or TypeScript file says. Resolution against the tree happens elsewhere. */
export interface Analysis {
  readonly spans: readonly Span[];
  readonly imports: readonly Omit<ImportEdge, 'resolution'>[];
  readonly exports: ReadonlyMap<string, number>;
}

export type Parsed = ReturnType<typeof parse>;
type Statement = Parsed['program']['body'][number];
export type Name = { type: string; name?: string; value?: string };

/** `null` when the file cannot be read as syntax at all. */
export function parseSource(path: string, text: string, tokens: boolean): Parsed | null {
  const extension = extensionOf(path);
  const typed = /^[mc]?tsx?$/.test(extension);
  const plugins: ParserOptions['plugins'] = ['decorators-legacy'];
  if (typed) plugins.push('typescript');
  // In plain .ts files angle brackets are type assertions, not elements.
  if (!typed || extension === 'tsx') plugins.push('jsx');
  // Plain JavaScript may carry Flow annotations, as React itself does.
  if (!typed) plugins.push('flow');
  try {
    return parse(text, {
      sourceType: 'unambiguous',
      plugins,
      tokens,
      errorRecovery: true,
      allowReturnOutsideFunction: true,
    });
  } catch {
    return null;
  }
}

export function analyze(path: string, text: string): Analysis | null {
  const file = parseSource(path, text, true);
  if (!file) return null;
  return { spans: toSpans(file, text), imports: findImports(file), exports: findExports(file) };
}

export const nameOf = (node: Name): string => node.name ?? node.value ?? '';

function findImports(file: Parsed): Omit<ImportEdge, 'resolution'>[] {
  const edges: Omit<ImportEdge, 'resolution'>[] = [];
  for (const node of file.program.body) {
    let names: string[];
    let kind: ImportEdge['kind'];
    if (node.type === 'ImportDeclaration') {
      kind = 'import';
      names = node.specifiers.map((item) =>
        item.type === 'ImportSpecifier' ? nameOf(item.imported as Name) : item.type === 'ImportDefaultSpecifier' ? 'default' : '*',
      );
    } else if (node.type === 'ExportNamedDeclaration' && node.source) {
      kind = 'reexport';
      names = node.specifiers.map((item) => (item.type === 'ExportSpecifier' ? nameOf(item.local as Name) : '*'));
    } else if (node.type === 'ExportAllDeclaration') {
      kind = 'reexport';
      names = ['*'];
    } else {
      continue;
    }
    const source = node.source;
    if (!source?.loc) continue;
    const range: SourceRange = {
      line: source.loc.start.line,
      column: source.loc.start.column,
      endLine: source.loc.end.line,
      endColumn: source.loc.end.column,
    };
    edges.push({ id: `${range.line}:${range.column}`, specifier: source.value, names, kind, range });
  }
  return edges;
}

/** Export names with one clear place. A name that is declared twice for different reasons is left out. */
function findExports(file: Parsed): Map<string, number> {
  const places = new Map<string, { line: number; overload: boolean }>();
  const unclear = new Set<string>();
  const local = new Map<string, number>();
  const add = (name: string, line: number | undefined, overload = false) => {
    if (!name || line === undefined) return;
    const known = places.get(name);
    if (known && !(known.overload && overload)) unclear.add(name);
    else if (!known) places.set(name, { line, overload });
  };
  const lineOf = (node: { loc?: { start: { line: number } } | null }) => node.loc?.start.line;

  for (const node of file.program.body) for (const [name, line] of declared(node)) if (!local.has(name)) local.set(name, line);
  for (const node of file.program.body) {
    if (node.type === 'ExportDefaultDeclaration') {
      add('default', lineOf(node), node.declaration.type === 'TSDeclareFunction');
    } else if (node.type === 'ExportNamedDeclaration') {
      if (node.declaration) {
        const overload = node.declaration.type === 'TSDeclareFunction' || node.declaration.type === 'FunctionDeclaration';
        for (const [name, line] of declared(node.declaration)) add(name, line, overload);
      }
      for (const item of node.specifiers) {
        const own = item.type === 'ExportSpecifier' && !node.source ? local.get(nameOf(item.local as Name)) : undefined;
        add(nameOf(item.exported as Name), own ?? lineOf(item));
      }
    }
  }
  return new Map([...places].filter(([name]) => !unclear.has(name)).map(([name, place]) => [name, place.line]));
}

/** Names a top-level statement introduces, with the line of each. */
function declared(node: Statement | NonNullable<Extract<Statement, { type: 'ExportNamedDeclaration' }>['declaration']>): [string, number][] {
  if (node.type === 'ExportNamedDeclaration') return node.declaration ? declared(node.declaration) : [];
  if (node.type === 'VariableDeclaration') {
    return node.declarations.flatMap((item) =>
      item.id.type === 'Identifier' && item.loc ? [[item.id.name, item.loc.start.line] as [string, number]] : [],
    );
  }
  const id = 'id' in node ? (node.id as Name | null | undefined) : null;
  return id?.type === 'Identifier' && id.name && node.loc ? [[id.name, node.loc.start.line]] : [];
}

const CONTEXTUAL = new Set(
  'abstract as asserts async await declare from get global implements infer interface is keyof module namespace of out override private protected public readonly satisfies set static type unique'.split(' '),
);
const PRIMITIVE = new Set('any bigint boolean never number object string symbol undefined unknown void'.split(' '));

interface RawToken {
  readonly type: string | { readonly label: string; readonly keyword?: string };
  readonly start: number;
  readonly end: number;
}

function toSpans(file: Parsed, text: string): Span[] {
  const tokens = (file.tokens ?? []) as unknown as readonly RawToken[];
  const spans: Span[] = [];
  tokens.forEach((token, i) => {
    const { start, end } = token;
    if (end <= start) return;
    const add = (kind: Span['kind']) => spans.push({ start, end, kind });
    if (typeof token.type === 'string') return add('comment');
    const { label, keyword } = token.type;
    if (keyword) return add('keyword');
    if (label === 'string' || label === 'regexp' || label.startsWith('...') || label === 'template') return add('string');
    if (label === 'num' || label === 'bigint') return add('number');
    if (label === 'jsxName') return add('type');
    if (label === 'jsxText' || label === 'eof') return;
    if (label !== 'name' && label !== '#name') return add('punctuation');
    const word = text.slice(start, end);
    const next = tokens[i + 1];
    const following = next ? text.charAt(next.start) : '';
    const before = tokens[i - 1];
    const member = before ? text.charAt(before.start) === '.' : false;
    if (!member && CONTEXTUAL.has(word) && /[\w{*'"[$]/.test(following)) return add('keyword');
    if (!member && PRIMITIVE.has(word)) return add('type');
    if (following === '(') return add('call');
    if (/^[A-Z]/.test(word)) return add('type');
  });
  return spans;
}
