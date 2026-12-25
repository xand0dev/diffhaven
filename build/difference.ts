import type { ChangedFile } from '../src/domain/types.ts';
import { parsePatch } from '../src/source/patch.ts';

type Row = readonly [sign: ' ' | '+' | '-', text: string];
const AROUND = 3;

const linesOf = (text: string): string[] => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));

/** The longest common lines stay, the rest is taken out or put in. Enough for files of a hundred lines. */
function rowsOf(before: readonly string[], after: readonly string[]): Row[] {
  const [n, m] = [before.length, after.length];
  const common = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const at = (i: number, j: number) => common[i]?.[j] ?? 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) (common[i] ?? [])[j] = before[i] === after[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  }
  const rows: Row[] = [];
  let [i, j] = [0, 0];
  while (i < n || j < m) {
    if (i < n && j < m && before[i] === after[j]) {
      rows.push([' ', before[i++] ?? '']);
      j++;
    } else if (i < n && (j >= m || at(i + 1, j) >= at(i, j + 1))) rows.push(['-', before[i++] ?? '']);
    else rows.push(['+', after[j++] ?? '']);
  }
  return rows;
}

/** A unified difference, as Git writes it. */
export function patchOf(before: string, after: string): string {
  const rows = rowsOf(linesOf(before), linesOf(after));
  const near = rows.map((_, i) => rows.slice(Math.max(0, i - AROUND), i + AROUND + 1).some(([sign]) => sign !== ' '));
  const out: string[] = [];
  let [oldLine, line] = [1, 1];
  for (let i = 0; i < rows.length; ) {
    if (!near[i]) {
      i++;
      oldLine++;
      line++;
    } else {
      const end = near.indexOf(false, i);
      const hunk = rows.slice(i, end < 0 ? rows.length : end);
      const olds = hunk.filter(([sign]) => sign !== '+').length;
      const news = hunk.filter(([sign]) => sign !== '-').length;
      out.push(`@@ -${olds === 0 ? 0 : oldLine},${olds} +${news === 0 ? 0 : line},${news} @@`, ...hunk.map(([sign, text]) => sign + text));
      [i, oldLine, line] = [i + hunk.length, oldLine + olds, line + news];
    }
  }
  return out.join('\n');
}

/** What became of one file. `undefined` means that it is not there. */
export function changedFile(path: string, before: string | undefined, after: string | undefined): ChangedFile {
  const hunks = parsePatch(patchOf(before ?? '', after ?? ''));
  const count = (kind: string) => hunks.flatMap(({ lines }) => lines).filter((line) => line.kind === kind).length;
  return {
    path,
    previousPath: null,
    status: before === undefined ? 'added' : after === undefined ? 'removed' : 'modified',
    additions: count('added'),
    deletions: count('removed'),
    hunks,
  };
}
