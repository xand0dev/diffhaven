import type { DiffLine, Hunk } from '../domain/types.ts';

const HEAD = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/;

/** Reads the difference of one file as GitHub sends it. Lines that fit no rule end the reading, never the page. */
export function parsePatch(patch: string): Hunk[] {
  const hunks: { heading: string; lines: DiffLine[] }[] = [];
  let [oldLine, line] = [0, 0];
  for (const row of patch.replace(/\n$/, '').split('\n')) {
    const head = HEAD.exec(row);
    if (head) {
      [oldLine, line] = [Number(head[1]), Number(head[2])];
      hunks.push({ heading: head[3] ?? '', lines: [] });
      continue;
    }
    const current = hunks.at(-1);
    if (!current) continue;
    const text = row.slice(1).replace(/\r$/, '');
    if (row.startsWith('+')) current.lines.push({ kind: 'added', text, line: line++, oldLine: null });
    else if (row.startsWith('-')) current.lines.push({ kind: 'removed', text, line: null, oldLine: oldLine++ });
    // Some tools strip the space of an empty line. A backslash says only that the file has no final line end.
    else if (row === '' || row.startsWith(' ')) current.lines.push({ kind: 'context', text, line: line++, oldLine: oldLine++ });
  }
  return hunks.filter(({ lines }) => lines.length > 0);
}
