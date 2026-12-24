import { extensionOf } from '../domain/paths.ts';
import type { Span } from './lines.ts';

const words = (text: string): ReadonlySet<string> => new Set(text.split(' '));

const KEYWORDS = words(
  'abstract actor alias and as assert async await base begin bool break byte case catch chan char class const continue ' +
    'def default defer del delete do double elif else elsif end enum except export extends extension extern false final ' +
    'finally float fn for from func function get go goto guard if impl implements import in init inline int interface ' +
    'internal is lambda let long loop match mod module move mut mutating namespace new nil none not null operator or ' +
    'override package pass private protected protocol pub public raise readonly ref repeat require return rescue select ' +
    'self Self set short signed sizeof static strict struct super switch template then this throw throws trait true try ' +
    'type typealias typedef typename union unless unsafe unsigned until use using val var virtual void when where while with yield',
);

interface Dialect {
  readonly line: readonly string[];
  readonly block: readonly (readonly [string, string])[];
  readonly quotes: string;
  readonly keywords: boolean;
}

const C_LIKE: Dialect = { line: ['//'], block: [['/*', '*/']], quotes: '"\'`', keywords: true };
const HASH: Dialect = { line: ['#'], block: [['"""', '"""'], ["'''", "'''"]], quotes: '"\'', keywords: true };
const MARKUP: Dialect = { line: [], block: [['<!--', '-->']], quotes: '"', keywords: false };
const PROSE: Dialect = { line: [], block: [['```', '```']], quotes: '', keywords: false };
const DATA: Dialect = { line: ['#'], block: [], quotes: '"\'', keywords: false };
const DASHES: Dialect = { line: ['--'], block: [['/*', '*/'], ['--[[', ']]']], quotes: '"\'', keywords: true };
const CSS: Dialect = { line: [], block: [['/*', '*/']], quotes: '"\'', keywords: false };
const NONE: Dialect = { line: [], block: [], quotes: '', keywords: false };

const DIALECTS: Readonly<Record<string, Dialect>> = {
  ...group('py rb sh bash zsh fish pl r jl ex exs nix cmake tf ps1', HASH),
  ...group('html htm xml svg vue svelte plist xib storyboard', MARKUP),
  ...group('md mdx markdown rst adoc', PROSE),
  ...group('yml yaml toml ini cfg conf env properties strings gitignore', DATA),
  ...group('sql lua hs elm', DASHES),
  ...group('css scss sass less', CSS),
  ...group('txt csv tsv log', NONE),
};

function group(extensions: string, dialect: Dialect): Record<string, Dialect> {
  return Object.fromEntries(extensions.split(' ').map((extension) => [extension, dialect]));
}

/** A modest reader for every language without a parser here. It colours; it never claims to understand. */
export function lex(path: string, text: string): Span[] {
  const extension = extensionOf(path);
  const dialect = DIALECTS[extension] ?? (extension === '' ? NONE : C_LIKE);
  const spans: Span[] = [];
  const word = /[\p{L}_$][\p{L}\p{N}_$]*/uy;
  const number = /\d[\w.]*/y;
  let i = 0;
  while (i < text.length) {
    const block = dialect.block.find(([open]) => text.startsWith(open, i));
    if (block) {
      const close = text.indexOf(block[1], i + block[0].length);
      const end = close < 0 ? text.length : close + block[1].length;
      spans.push({ start: i, end, kind: dialect === PROSE ? 'string' : 'comment' });
      i = end;
      continue;
    }
    if (dialect.line.some((open) => text.startsWith(open, i))) {
      const end = endOfLine(text, i);
      spans.push({ start: i, end, kind: 'comment' });
      i = end;
      continue;
    }
    const character = text.charAt(i);
    if (dialect === PROSE && character === '#' && (i === 0 || text.charAt(i - 1) === '\n')) {
      const end = endOfLine(text, i);
      spans.push({ start: i, end, kind: 'keyword' });
      i = end;
      continue;
    }
    if (dialect.quotes.includes(character)) {
      const end = endOfString(text, i, character);
      spans.push({ start: i, end, kind: 'string' });
      i = end;
      continue;
    }
    word.lastIndex = i;
    const name = word.exec(text)?.[0];
    if (name) {
      const next = text.charAt(i + name.length);
      if (dialect.keywords && KEYWORDS.has(name)) spans.push({ start: i, end: i + name.length, kind: 'keyword' });
      else if (dialect.keywords && next === '(') spans.push({ start: i, end: i + name.length, kind: 'call' });
      else if (dialect.keywords && /^\p{Lu}/u.test(name)) spans.push({ start: i, end: i + name.length, kind: 'type' });
      i += name.length;
      continue;
    }
    number.lastIndex = i;
    const digits = dialect === NONE || dialect === PROSE ? undefined : number.exec(text)?.[0];
    if (digits) {
      spans.push({ start: i, end: i + digits.length, kind: 'number' });
      i += digits.length;
      continue;
    }
    i++;
  }
  return spans;
}

function endOfLine(text: string, from: number): number {
  const end = text.indexOf('\n', from);
  return end < 0 ? text.length : end;
}

/** Strings end on their line unless written with back quotes, so that one stray mark cannot colour the file. */
function endOfString(text: string, from: number, quote: string): number {
  for (let i = from + 1; i < text.length; i++) {
    const character = text.charAt(i);
    if (character === '\\') i++;
    else if (character === quote) return i + 1;
    else if (character === '\n' && quote !== '`') return i;
  }
  return text.length;
}
