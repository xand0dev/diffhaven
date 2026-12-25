export type SourceErrorKind =
  | 'not-found'
  | 'no-pull'
  | 'empty'
  | 'rate-limited'
  | 'refused'
  | 'network'
  | 'snapshot-gone'
  | 'malformed';

/** The only error that crosses the boundary of the source module, apart from the platform's AbortError. */
export class SourceError extends Error {
  readonly kind: SourceErrorKind;
  /** When a rate limit ends, in milliseconds since the epoch. */
  readonly resetAt: number | null;

  constructor(kind: SourceErrorKind, message: string, resetAt: number | null = null) {
    super(message);
    this.name = 'SourceError';
    this.kind = kind;
    this.resetAt = resetAt;
  }
}

export const isAbort = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError';
