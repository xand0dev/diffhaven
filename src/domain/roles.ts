import { baseName, extensionOf } from './paths.ts';
import type { FileRecord, FileRole } from './types.ts';

const DOCUMENTS = new Set(['md', 'mdx', 'rst', 'adoc', 'txt', 'tex', 'org']);
const DOCUMENT_NAMES = /^(readme|license|licence|copying|changelog|authors|contributing|notice|security|support)\b/i;

const SOURCES = new Set(
  (
    'ts tsx mts cts js jsx mjs cjs vue svelte astro py rb go rs swift kt kts java scala c h cc cpp cxx hpp hh m mm cs fs ' +
    'php pl lua r jl dart ex exs erl hrl hs elm clj cljs ml mli zig nim v sol sh bash zsh fish ps1 sql graphql gql proto ' +
    'css scss sass less html htm glsl wgsl vert frag metal asm s wat vim el lisp scm tf nix cmake gradle groovy'
  ).split(' '),
);

const BINARIES = new Set(
  (
    'png jpg jpeg gif webp avif bmp ico icns tif tiff psd ai sketch fig pdf zip gz tgz bz2 xz 7z rar tar jar war class o a ' +
    'so dylib dll exe bin dat db sqlite wasm mp3 mp4 mov avi mkv webm ogg wav flac aac m4a ttf otf woff woff2 eot glb ' +
    'blend fbx pyc node pack keystore p12'
  ).split(' '),
);

const TEST_PATH = /(^|\/)(tests?|__tests__|specs?|e2e|testing)\//i;
const TEST_NAME = /([._-](test|spec)\.[^.]+$)|(^test_.+)|(Tests?\.(swift|java|kt|cs)$)|(_test\.(go|py|rb|exs)$)/;

export function roleOf(path: string): FileRole {
  const extension = extensionOf(path);
  const isSource = SOURCES.has(extension);
  if (isSource && (TEST_PATH.test(path) || TEST_NAME.test(baseName(path)))) return 'test';
  if (isSource) return 'source';
  if (DOCUMENTS.has(extension) || DOCUMENT_NAMES.test(baseName(path))) return 'document';
  return 'resource';
}

export const looksBinary = (path: string): boolean => BINARIES.has(extensionOf(path));

/** Languages whose relative imports can be read as syntax. */
export const TRAVEL_EXTENSIONS = ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'] as const;

export const canTravelFrom = (path: string): boolean =>
  (TRAVEL_EXTENSIONS as readonly string[]).includes(extensionOf(path));

export const isRegular = (file: FileRecord): boolean => file.mode === 'regular' || file.mode === 'executable';
