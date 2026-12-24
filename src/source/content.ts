import { looksBinary } from '../domain/roles.ts';
import type { FileContent, FileRecord, RefusalReason } from '../domain/types.ts';

export const PREVIEW_LIMIT = 128 * 1024;

/** Reasons that are known from the tree, before a request is spent. */
export function refuseEarly(file: FileRecord): RefusalReason | null {
  if (file.mode === 'symlink') return 'symlink';
  if (file.mode === 'submodule') return 'submodule';
  if (looksBinary(file.path)) return 'binary';
  if (file.sizeBytes > PREVIEW_LIMIT) return 'too-large';
  return null;
}

const refused = (reason: RefusalReason): FileContent => ({ kind: 'refused', reason });

export function decodeContent(bytes: Uint8Array): FileContent {
  if (bytes.length > PREVIEW_LIMIT) return refused('too-large');
  if (bytes.subarray(0, 8000).includes(0)) return refused('binary');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return refused('encoding');
  }
  if (text.startsWith('version https://git-lfs.github.com/spec/v1')) return refused('lfs');
  return { kind: 'text', text };
}

export function fromBase64(content: string): Uint8Array {
  const binary = atob(content.replace(/\s/g, ''));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
