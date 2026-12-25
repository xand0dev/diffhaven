import type { Level, Review } from '../code/impact.ts';
import type { Atlas } from './atlas.ts';
import type { Change } from '../domain/types.ts';

const LONGEST = 12;
const code = (text: string) => `\`${text.replaceAll('`', '')}\``;
const some = (lines: readonly string[]) => [...lines.slice(0, LONGEST), ...(lines.length > LONGEST ? [`- and ${lines.length - LONGEST} more`] : [])];

export const namesOf = (names: readonly string[]): string => (names.includes('*') ? 'the file itself' : names.join(', '));

/** The map in words, ready to be pasted under the pull request. */
export function summaryOf(change: Change, { findings, stops, around }: Review, atlas: Atlas | null, link: string): string {
  const list = (level: Level) =>
    some(findings.filter((item) => item.level === level).map(({ path, line, names, target }) => `- ${code(`${path}:${line}`)} imports ${names.includes('*') ? '' : `${names.map(code).join(', ')} from `}${code(target)}`));
  const [broken, shape] = [list('broken'), list('shape')];
  const inside = findings.filter(({ level }) => level === 'inside').length;
  const graph = atlas?.graph;
  return [
    `**[Map of #${change.number}](${link})**: ${change.total} changed ${change.total === 1 ? 'file' : 'files'}, ${around.length} outside the change import them.`,
    ...(broken.length > 0 ? ['', 'Imports of something that is gone:', ...broken] : []),
    ...(shape.length > 0 ? ['', 'Not in this pull request, but the declaration of what they import has changed:', ...shape] : []),
    ...(inside > 0 ? ['', `${inside} more ${inside === 1 ? 'import leads' : 'imports lead'} to changed code that may be used as before.`] : []),
    '',
    'Reading order:',
    ...some(stops.map(({ path, reach }, i) => `${i + 1}. ${code(path)}${reach > 0 ? `, ${reach} ${reach === 1 ? 'file depends' : 'files depend'} on it` : ''}`)),
    '',
    graph ? `Read from the imports of ${graph.read} of ${graph.total} JavaScript and TypeScript files. A type checker knows more.` : 'The imports of the project were not read.',
  ].join('\n');
}
