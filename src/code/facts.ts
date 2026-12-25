import type { FileFacts, ImportFact, Member, Part } from '../domain/graph.ts';
import { nameOf, parseSource, type Name } from './analyze.ts';

interface Node {
  readonly type: string;
  readonly loc?: { readonly start: { readonly line: number }; readonly end: { readonly line: number } } | null;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';
const start = (node: Node) => node.loc?.start.line ?? 1;
const end = (node: Node) => node.loc?.end.line ?? start(node);

function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  for (const key in node) {
    if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments' || key === 'innerComments' || key === 'tokens') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) walk(item, visit);
    } else if (isNode(value)) walk(value, visit);
  }
}

type Lines = [from: number, to: number];

/** The lines of a declaration that its users do not see. */
function hidden(node: Node): Lines[] {
  const value = node.type === 'VariableDeclarator' ? (node.init as Node | null) : null;
  // A value may change without anybody using it in another way. A type beside the name is part of the use.
  if (value && !/Function|Class/.test(value.type)) return [[(node.id as Node).typeAnnotation ? start(value) + 1 : start(node), end(node)]];
  const found: Lines[] = [];
  const look = (item: Node) => {
    const body = item.body;
    if (/^Class(Private)?(Method|Property)$/.test(item.type) && (item.type.startsWith('ClassPrivate') || item.accessibility === 'private')) {
      found.push([start(item), end(item)]);
    } else if (/Function|Method$/.test(item.type) && isNode(body)) {
      const block = body.type === 'BlockStatement';
      const head = Math.max(start(item), ...((item.params as Node[] | undefined) ?? []).map(end), isNode(item.returnType) ? end(item.returnType) : 0);
      found.push([Math.max(head, block ? start(body) : start(body) - 1) + 1, block ? end(body) - 1 : end(body)]);
    } else if (item.type === 'ClassBody' || /^Class(Declaration|Expression)$/.test(item.type)) {
      for (const inner of [body].flat()) if (isNode(inner)) look(inner);
    }
  };
  look(value ?? (node.type === 'ExportDefaultDeclaration' ? (node.declaration as Node) : node));
  return found.filter(([from, to]) => to >= from);
}

/** The lines of members that concern nobody when they are new. A changed member is another matter. */
function optional(node: Node): Lines[] {
  const found: Lines[] = [];
  walk(node, (item) => {
    const optionalMember = /^TS(Property|Method)Signature$/.test(item.type) && item.optional === true;
    if (optionalMember || (/^Class(Method|Property|AccessorProperty)$/.test(item.type) && item.abstract !== true && item.kind !== 'constructor')) found.push([start(item), end(item)]);
  });
  return found;
}

/** The name in a key that is written out, as in `a: 1` or `'a': 1`. */
const plain = (key: unknown): string | null => (!isNode(key) ? null : key.type === 'Identifier' ? String(key.name) : key.type === 'StringLiteral' ? String(key.value) : null);

function membersOf(node: Node): Member[] {
  const bodies: Node[] = [];
  const look = (item: unknown) => {
    if (!isNode(item)) return;
    if (/^Class(Declaration|Expression)$|^TSInterfaceDeclaration$/.test(item.type) || item.type === 'TSTypeLiteral') bodies.push(item);
    else if (item.type === 'TSIntersectionType') (item.types as Node[]).forEach(look);
    else look(item.type === 'TSTypeAliasDeclaration' ? item.typeAnnotation : item.type === 'VariableDeclarator' ? item.init : item.type === 'ExportDefaultDeclaration' ? item.declaration : null);
  };
  look(node);
  return bodies
    .flatMap((item) => (item.type === 'TSTypeLiteral' ? (item.members as Node[]) : ((item.body as Node).body as Node[])))
    .flatMap((item) => {
      const name = item.computed === true || item.kind === 'constructor' ? null : plain(item.key);
      const required = item.type.startsWith('TS') ? item.optional !== true : item.abstract === true;
      return name === null ? [] : [{ name, from: start(item), to: end(item), required }];
    });
}

/** Names that a pattern binds: `a`, `{ a, b: c }`, `[a, ...b]`. */
function bound(pattern: Node): string[] {
  switch (pattern.type) {
    case 'Identifier':
      return [String(pattern.name)];
    case 'ObjectPattern':
      return (pattern.properties as Node[]).flatMap((item) => bound((item.type === 'RestElement' ? item.argument : item.value) as Node));
    case 'ArrayPattern':
      return (pattern.elements as (Node | null)[]).flatMap((item) => (item ? bound(item) : []));
    case 'AssignmentPattern':
      return bound(pattern.left as Node);
    case 'RestElement':
      return bound(pattern.argument as Node);
    default:
      return [];
  }
}

/**
 * What other files can learn from one file: whom it imports, by which names, and which lines stand behind every name it
 * exports. The text itself is not kept.
 */
export function factsOf(path: string, text: string): FileFacts | null {
  const file = parseSource(path, text.charCodeAt(0) === 0xfeff ? text.slice(1) : text, false);
  if (!file) return null;
  const imports: ImportFact[] = [];
  const parts: { names: string[]; from: number; to: number; uses: Set<string>; inner: Lines[]; extra: Lines[]; members: Member[] }[] = [];
  const exports: Record<string, string> = {};
  /** Local names that belong to another file. */
  const borrowed = new Map<string, { specifier: string; name: string; line: number }>();
  let closed = true;
  let modern = false;

  const addPart = (names: string[], node: Node) => {
    const uses = new Set<string>();
    walk(node, (item) => {
      if (item.type === 'Identifier' || item.type === 'JSXIdentifier') uses.add(String(item.name));
    });
    for (const name of names) uses.delete(name);
    parts.push({ names, from: start(node), to: end(node), uses, inner: hidden(node), extra: optional(node), members: membersOf(node) });
    return names;
  };
  const declare = (node: Node): string[] => {
    if (node.type === 'VariableDeclaration') return (node.declarations as Node[]).flatMap((item) => addPart(bound(item.id as Node), item));
    const id = node.id as Node | null | undefined;
    if (id?.type === 'Identifier') return addPart([String(id.name)], node);
    // `declare module`, `namespace a.b` and the like say something that this reader does not follow.
    if (node.type.startsWith('TS') && node.type !== 'TSDeclareFunction') closed = false;
    return [];
  };

  for (const raw of file.program.body) {
    const node = raw as unknown as Node;
    const source = isNode(node.source) ? String(node.source.value) : null;
    const typeOnly = node.importKind === 'type' || node.importKind === 'typeof' || node.exportKind === 'type';
    const specifiers = (node.specifiers as Node[] | undefined) ?? [];
    if (node.type === 'ImportDeclaration' && source !== null) {
      modern = true;
      const line = start(node.source as Node);
      const names = specifiers.map((item) => (item.type === 'ImportSpecifier' ? nameOf(item.imported as Name) : item.type === 'ImportDefaultSpecifier' ? 'default' : '*'));
      imports.push({ specifier: source, line, kind: 'import', names, as: [], typeOnly });
      specifiers.forEach((item, i) => borrowed.set(nameOf(item.local as Name), { specifier: source, name: names[i] ?? '*', line }));
    } else if (node.type === 'ExportAllDeclaration' && source !== null) {
      modern = true;
      closed = false;
      imports.push({ specifier: source, line: start(node.source as Node), kind: 'reexport', names: ['*'], as: ['*'], typeOnly });
    } else if (node.type === 'ExportNamedDeclaration') {
      modern = true;
      if (source !== null) {
        const names = specifiers.map((item) => (item.type === 'ExportSpecifier' ? nameOf(item.local as Name) : '*'));
        const as = specifiers.map((item) => nameOf(item.exported as Name));
        imports.push({ specifier: source, line: start(node.source as Node), kind: 'reexport', names, as, typeOnly });
        for (const name of as) exports[name] = '';
      } else if (isNode(node.declaration)) {
        for (const name of declare(node.declaration)) exports[name] = name;
      } else {
        for (const item of specifiers) exports[nameOf(item.exported as Name)] = nameOf(item.local as Name);
      }
    } else if (node.type === 'ExportDefaultDeclaration') {
      modern = true;
      const value = node.declaration as Node;
      if (value.type === 'Identifier') exports.default = String(value.name);
      else {
        exports.default = declare(value)[0] ?? 'default';
        if (exports.default === 'default') addPart(['default'], node);
      }
    } else if (node.type === 'ExpressionStatement') {
      // `Component.displayName = …` and `registry.push(…)` change what they mention.
      addPart([], node);
    } else {
      declare(node);
    }
  }

  // Imports of a local name that is only passed on count as passing it on.
  for (const [name, local] of Object.entries(exports)) {
    const origin = local === '' ? undefined : borrowed.get(local);
    if (!origin) continue;
    imports.push({ specifier: origin.specifier, line: origin.line, kind: 'reexport', names: [origin.name], as: [name], typeOnly: false });
    exports[name] = '';
  }

  const mentions = new Set<string>();
  const builds = new Set<string>();
  const mention = (name: string | null) => name !== null && mentions.add(name);
  walk(file.program as unknown as Node, (node) => {
    if (/MemberExpression$/.test(node.type)) mention(node.computed === true && (node.property as Node).type === 'Identifier' ? null : plain(node.property));
    else if (node.type === 'JSXAttribute') mention(String((node.name as Node).name));
    else if (node.type === 'TSIndexedAccessType') mention(plain((node.indexType as Node).literal));
    else if (/^(Object|Class|TS)\w*(Property|Method|PropertySignature|MethodSignature)$/.test(node.type) && node.computed !== true) mention(plain(node.key));
    if (node.type === 'ObjectExpression') for (const item of node.properties as Node[]) if (item.computed !== true && plain(item.key) !== null) builds.add(plain(item.key) ?? '');
    const [first] = (node.arguments as Node[] | undefined) ?? [];
    const callee = node.callee as Node | undefined;
    const lazy = node.type === 'ImportExpression' ? (node.source as Node) : node.type === 'CallExpression' && callee?.type === 'Import' ? first : undefined;
    const required = node.type === 'CallExpression' && callee?.type === 'Identifier' && callee.name === 'require' ? first : undefined;
    const target = lazy ?? required;
    if (target?.type === 'StringLiteral') {
      imports.push({ specifier: String(target.value), line: start(target), kind: 'dynamic', names: ['*'], as: [], typeOnly: false });
    }
    if (node.type === 'MemberExpression') {
      const [object, property] = [node.object as Node, node.property as Node];
      if ((object.type === 'Identifier' && object.name === 'module' && property.name === 'exports') || (object.type === 'Identifier' && object.name === 'exports')) closed = false;
    }
    if (node.type === 'TSExportAssignment') closed = false;
  });

  const known = new Set(parts.flatMap(({ names }) => names));
  return {
    imports,
    parts: parts.map(({ names, from, to, uses, inner, extra, members }): Part => ({ names, from, to, inner, extra, members, uses: [...uses].filter((name) => known.has(name)) })),
    exports,
    closed: closed && modern,
    mentions: [...mentions],
    builds: [...builds],
  };
}
