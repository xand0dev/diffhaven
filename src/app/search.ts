import { baseName, comparePaths } from '../domain/paths.ts';
import type { FileRecord } from '../domain/types.ts';

/** Ranks paths against typed text: exact name, start of a name, part of a name, part of a path, letters in order. */
export function searchPaths(files: readonly FileRecord[], query: string, limit = 40): string[] {
  const needle = query.trim().toLowerCase().replace(/\s+/g, '');
  if (needle === '') return [];
  const found: { path: string; score: number }[] = [];
  for (const { path } of files) {
    const score = scoreOf(path.toLowerCase(), needle);
    if (score !== null) found.push({ path, score });
  }
  return found
    .sort((a, b) => a.score - b.score || a.path.length - b.path.length || comparePaths(a.path, b.path))
    .slice(0, limit)
    .map((item) => item.path);
}

function scoreOf(path: string, needle: string): number | null {
  const name = baseName(path);
  if (name === needle || path === needle) return 0;
  if (name.replace(/\.[^.]+$/, '') === needle) return 0.5;
  if (name.startsWith(needle)) return 1;
  if (name.includes(needle)) return 2;
  if (path.includes(needle)) return 3;
  let at = -1;
  let gaps = 0;
  for (const letter of needle) {
    const next = path.indexOf(letter, at + 1);
    if (next < 0) return null;
    if (at >= 0) gaps += next - at - 1;
    at = next;
  }
  return 4 + gaps / 100;
}
