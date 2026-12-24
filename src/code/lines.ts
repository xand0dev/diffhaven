import type { Token, TokenKind } from '../domain/types.ts';

/** A coloured stretch of the original text. Gaps between spans are plain. */
export interface Span {
  readonly start: number;
  readonly end: number;
  readonly kind: TokenKind;
}

/** The same line ends that the parser counts, so that its line numbers fit. */
const LINE_END = /\r\n|[\n\r\u2028\u2029]/g;

/** Cuts text and spans into lines of tokens. Nothing is interpreted as markup at any point. */
export function toLines(text: string, spans: readonly Span[]): Token[][] {
  const lines: Token[][] = [[]];
  const push = (from: number, to: number, kind: TokenKind) => {
    const piece = text.slice(from, to);
    let at = 0;
    for (const match of piece.matchAll(LINE_END)) {
      if (match.index > at) lines.at(-1)?.push({ text: piece.slice(at, match.index), kind });
      lines.push([]);
      at = match.index + match[0].length;
    }
    if (at < piece.length) lines.at(-1)?.push({ text: piece.slice(at), kind });
  };
  let position = 0;
  for (const span of spans) {
    if (span.start < position) continue;
    push(position, span.start, 'plain');
    push(span.start, span.end, span.kind);
    position = span.end;
  }
  push(position, text.length, 'plain');
  // A final line end closes the last line; it does not open another.
  if (lines.length > 1 && lines.at(-1)?.length === 0) lines.pop();
  return lines;
}
