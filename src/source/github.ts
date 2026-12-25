import { SourceError } from '../domain/errors.ts';
import { githubRef } from '../domain/repo-ref.ts';
import { comparePaths } from '../domain/paths.ts';
import type { Change, ChangedFile, ChangeStatus, FileContent, FileRecord, LastCommit, RepoRef, Snapshot, SnapshotSource, SnapshotTarget } from '../domain/types.ts';
import type { AnswerStore } from './cache.ts';
import { decodeContent, fromBase64, refuseEarly } from './content.ts';
import { normalizeSnapshot, type TreeEntry } from './normalize.ts';
import { parsePatch } from './patch.ts';

const API = 'https://api.github.com';
/** The text of any file at any commit, without the hourly limit of the API. */
const RAW = 'https://raw.githubusercontent.com';
const FULL_SHA = /^[0-9a-f]{40}$/;
/** GitHub lists at most this many files with a commit. */
const COMMIT_FILES = 300;
/** Pages of changed files, a hundred on each. What lies beyond them is counted and not shown. */
const PAGES = 5;

type GithubRef = RepoRef & { kind: 'github' };
type Step = 'repository' | 'branch' | 'pinned' | 'object' | 'pull';
type Fetch = (url: string, init: RequestInit) => Promise<Response>;

interface Pending {
  readonly answer: Promise<unknown>;
  readonly abort: AbortController;
  waiting: number;
}

/** Reads public repositories from the GitHub REST API without credentials, spending as few requests as possible. */
export function createGithubSource(store: AnswerStore, fetcher: Fetch = (url, init) => fetch(url, init)): SnapshotSource {
  const pending = new Map<string, Pending>();

  /** Identical reads share one request, which is cancelled only when nobody waits for it any more. */
  async function read(url: string, step: Step, immutable: boolean, signal: AbortSignal): Promise<unknown> {
    signal.throwIfAborted();
    if (immutable) {
      const known = await store.get(url);
      signal.throwIfAborted();
      if (known !== undefined) return known;
    }
    let shared = pending.get(url);
    if (!shared) {
      const abort = new AbortController();
      const answer = request(url, step, abort.signal).then(async (value) => {
        if (immutable) await store.set(url, value);
        return value;
      });
      const created: Pending = { answer, abort, waiting: 0 };
      const forget = () => pending.get(url) === created && pending.delete(url);
      answer.then(forget, forget);
      pending.set(url, created);
      shared = created;
    }
    const mine = shared;
    mine.waiting++;
    return new Promise((resolve, reject) => {
      const leave = () => {
        signal.removeEventListener('abort', cancel);
        if (--mine.waiting === 0) {
          if (pending.get(url) === mine) pending.delete(url);
          mine.abort.abort();
        }
      };
      const cancel = () => {
        leave();
        reject(signal.reason);
      };
      signal.addEventListener('abort', cancel, { once: true });
      mine.answer.then(
        (value) => {
          if (!signal.aborted) leave();
          resolve(value);
        },
        (error: unknown) => {
          if (!signal.aborted) leave();
          reject(error);
        },
      );
    });
  }

  async function request(url: string, step: Step, signal: AbortSignal): Promise<unknown> {
    let response: Response;
    try {
      response = await fetcher(url, {
        signal,
        headers: { accept: 'application/vnd.github+json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      throw new SourceError('network', error instanceof Error ? error.message : 'Request failed');
    }
    if (!response.ok) throw failure(response, step);
    try {
      return await response.json();
    } catch {
      if (signal.aborted) throw signal.reason;
      throw new SourceError('malformed', 'GitHub sent an answer that is not JSON');
    }
  }

  const base = (ref: GithubRef) => `${API}/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}`;

  async function readTree(ref: GithubRef, sha: string, recursive: boolean, signal: AbortSignal, step: Step = 'object') {
    const answer = object(await read(`${base(ref)}/git/trees/${sha}${recursive ? '?recursive=1' : ''}`, step, true, signal));
    if (!Array.isArray(answer.tree)) throw new SourceError('malformed', 'The tree has no entries');
    return { entries: answer.tree.map(toEntry), truncated: answer.truncated === true };
  }

  /** The bytes of a file from the address that serves them as they are. */
  async function readRaw(snapshot: Snapshot, file: FileRecord, signal: AbortSignal): Promise<Uint8Array> {
    const { owner, name } = github(snapshot.ref);
    if (snapshot.id.kind !== 'github') throw new SourceError('malformed', 'Not a GitHub snapshot');
    const path = file.path.split('/').map(encodeURIComponent).join('/');
    let response: Response;
    try {
      response = await fetcher(`${RAW}/${owner}/${name}/${snapshot.id.commitSha}/${path}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (response.ok) return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      throw new SourceError('network', error instanceof Error ? error.message : 'Request failed');
    }
    throw failure(response, 'object');
  }

  /** A pull request, its changed files and the tree of its head: three requests for up to a hundred files. */
  async function loadPull(target: SnapshotTarget, pull: number, signal: AbortSignal, onStage: Parameters<SnapshotSource['load']>[2]): Promise<Snapshot> {
    onStage('pull');
    const asked = github(target.ref);
    const answer = object(await read(`${base(asked)}/pulls/${pull}`, 'pull', false, signal));
    const [head, from] = [object(answer.head), object(answer.base)];
    // A renamed repository answers under its new name.
    const repository = object(from.repo);
    const ref = githubRef(text(object(repository.owner).login), text(repository.name)) ?? asked;
    const latest = text(head.sha);
    const shown = target.commitSha ?? latest;

    onStage('changes');
    const total = Number(answer.changed_files) || 0;
    let listed: unknown[] = [];
    let fresh = shown === latest;
    for (let page = 1; fresh && page <= Math.min(PAGES, Math.ceil(total / 100)); page++) {
      const files = await read(`${base(ref)}/pulls/${pull}/files?per_page=100&page=${page}`, 'object', false, signal);
      if (!Array.isArray(files)) throw new SourceError('malformed', 'The pull request has no list of files');
      listed.push(...(files as unknown[]));
      // Somebody pushed between the two answers: this list belongs to another commit.
      fresh = files.every((file) => !/[?&]ref=[0-9a-f]{40}/.test(String(object(file).contents_url)) || String(object(file).contents_url).includes(shown));
    }
    if (!fresh) {
      const compared = object(await read(`${base(ref)}/compare/${text(from.sha)}...${shown}`, 'pinned', true, signal));
      listed = Array.isArray(compared.files) ? compared.files : [];
    }
    const files = listed.map(toChangedFile).sort((a, b) => comparePaths(a.path, b.path));

    onStage('tree');
    const { entries, truncated } = await readTree(ref, shown, true, signal, 'pinned');
    const change: Change = {
      number: pull,
      title: text(answer.title),
      author: typeof answer.user === 'object' && answer.user !== null ? text(object(answer.user).login) : null,
      state: typeof answer.merged_at === 'string' ? 'merged' : answer.state === 'closed' ? 'closed' : answer.draft === true ? 'draft' : 'open',
      files,
      total: shown === latest ? Math.max(total, files.length) : files.length,
      outdated: shown !== latest,
    };
    return normalizeSnapshot({
      ref, id: { kind: 'github', commitSha: shown, treeSha: shown }, entries, pending: truncated ? [''] : [], lastCommit: null, change,
    });
  }

  return {
    async load(target, signal, onStage) {
      if (target.pull !== undefined) return loadPull(target, target.pull, signal, onStage);
      let ref = github(target.ref);
      let revision = target.commitSha;
      if (revision === null) {
        onStage('repository');
        const repository = object(await read(base(ref), 'repository', false, signal));
        ref = githubRef(text(object(repository.owner).login), text(repository.name)) ?? ref;
        revision = text(repository.default_branch);
      }
      onStage('commit');
      const pinned = FULL_SHA.test(revision);
      const commit = object(
        await read(`${base(ref)}/commits/${encodeURIComponent(revision)}`, target.commitSha ? 'pinned' : 'branch', pinned, signal),
      );
      const details = object(commit.commit);
      const commitSha = text(commit.sha);
      const treeSha = text(object(details.tree).sha);

      onStage('tree');
      const { entries, truncated } = await readTree(ref, treeSha, true, signal);
      const snapshot = normalizeSnapshot({
        ref,
        id: { kind: 'github', commitSha, treeSha },
        entries,
        pending: truncated ? [''] : [],
        lastCommit: toLastCommit(text(details.message), commit.files),
      });
      if (snapshot.files.length === 0 && snapshot.complete) throw new SourceError('empty', 'The repository has no files');
      return snapshot;
    },

    async readFile(snapshot, file, signal) {
      const reason = refuseEarly(file);
      if (reason) return { kind: 'refused', reason };
      if (file.sizeBytes === 0) return { kind: 'text', text: '' };
      if (!file.blobSha) throw new SourceError('malformed', 'The file has no identity');
      const address = `${base(github(snapshot.ref))}/git/blobs/${file.blobSha}`;
      const known = await store.get(address);
      signal.throwIfAborted();
      if (known === undefined) {
        try {
          const content = decodeContent(await readRaw(snapshot, file, signal));
          if (content.kind === 'text') await store.set(address, { encoding: 'utf-8', content: content.text });
          return content;
        } catch {
          // The API holds the same file, at the price of one request from the hourly limit.
          signal.throwIfAborted();
        }
      }
      const blob = object(known ?? (await read(address, 'object', true, signal)));
      if (blob.encoding === 'utf-8' && typeof blob.content === 'string') return { kind: 'text', text: blob.content };
      if (blob.encoding !== 'base64' || typeof blob.content !== 'string') {
        throw new SourceError('malformed', 'The file came in an unknown encoding');
      }
      try {
        return decodeContent(fromBase64(blob.content));
      } catch {
        throw new SourceError('malformed', 'The file could not be decoded');
      }
    },

    async skim(snapshot, file, signal): Promise<FileContent> {
      const reason = refuseEarly(file);
      if (reason) return { kind: 'refused', reason };
      if (file.sizeBytes === 0) return { kind: 'text', text: '' };
      return decodeContent(await readRaw(snapshot, file, signal));
    },

    async loadFolder(snapshot, folder, signal) {
      if (snapshot.id.kind !== 'github' || !snapshot.pending.includes(folder)) return snapshot;
      const ref = github(snapshot.ref);
      const sha = folder === '' ? snapshot.id.treeSha : snapshot.folders.find((item) => item.path === folder)?.treeSha;
      if (!sha) return snapshot;
      const prefix = folder === '' ? '' : `${folder}/`;
      const others = snapshot.pending.filter((item) => item !== folder);
      // The root was already asked for as a whole and came back cut, so only its listing is worth a request.
      let listing = folder === '' ? { entries: [], truncated: true } : await readTree(ref, sha, true, signal);
      const found = [...listing.entries];
      let pendingFolders = others;
      if (listing.truncated) {
        listing = await readTree(ref, sha, false, signal);
        found.push(...listing.entries);
        const children = listing.entries.filter((entry) => entry.type === 'tree').map((entry) => prefix + entry.path);
        pendingFolders = [...others, ...children];
      }
      return normalizeSnapshot({
        ref: snapshot.ref,
        id: snapshot.id,
        entries: [...toEntries(snapshot), ...found.map((entry) => ({ ...entry, path: prefix + entry.path }))],
        pending: pendingFolders,
        lastCommit: snapshot.lastCommit,
        suggestedPath: snapshot.suggestedPath,
        change: snapshot.change,
      });
    },
  };
}

function failure(response: Response, step: Step): SourceError {
  const { status, headers } = response;
  if (status === 403 || status === 429) {
    const wait = Number(headers.get('retry-after'));
    const reset = Number(headers.get('x-ratelimit-reset'));
    if (wait > 0) return new SourceError('rate-limited', 'GitHub asked for a pause', Date.now() + wait * 1000);
    if (headers.get('x-ratelimit-remaining') === '0' || status === 429) {
      return new SourceError('rate-limited', 'The hourly request limit is used up', reset > 0 ? reset * 1000 : null);
    }
    return new SourceError('refused', 'GitHub refuses access to this repository');
  }
  if (status === 451) return new SourceError('refused', 'The repository is unavailable for legal reasons');
  if (step === 'pinned' && (status === 404 || status === 422)) {
    return new SourceError('snapshot-gone', 'This commit is no longer available');
  }
  if (status === 409) return new SourceError('empty', 'The repository has no commits');
  if (step === 'pull' && status === 404) return new SourceError('no-pull', 'No such pull request, or a private repository');
  if (status === 404) return new SourceError('not-found', 'Not found, or private');
  return new SourceError('network', `GitHub answered with status ${status}`);
}

const github = (ref: RepoRef): GithubRef => {
  if (ref.kind !== 'github') throw new SourceError('malformed', 'Not a GitHub repository');
  return ref;
};

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new SourceError('malformed', 'GitHub sent an unexpected answer');
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== 'string' || value === '') throw new SourceError('malformed', 'GitHub sent an incomplete answer');
  return value;
}

function toEntry(value: unknown): TreeEntry {
  const entry = object(value);
  return {
    path: text(entry.path),
    mode: String(entry.mode),
    type: String(entry.type),
    sha: typeof entry.sha === 'string' ? entry.sha : null,
    size: typeof entry.size === 'number' ? entry.size : 0,
  };
}

const MODE = { regular: '100644', executable: '100755', symlink: '120000', submodule: '160000' } as const;

const toEntries = (snapshot: Snapshot): TreeEntry[] => [
  ...snapshot.folders.map((folder) => ({ path: folder.path, mode: '040000', type: 'tree', sha: folder.treeSha })),
  ...snapshot.files.map((file) => ({
    path: file.path,
    mode: MODE[file.mode],
    type: file.mode === 'submodule' ? 'commit' : 'blob',
    sha: file.blobSha,
    size: file.sizeBytes,
  })),
];

const STATUS: Readonly<Record<string, ChangeStatus>> = { added: 'added', copied: 'added', removed: 'removed', renamed: 'renamed' };

function toChangedFile(value: unknown): ChangedFile {
  const file = object(value);
  const status = STATUS[String(file.status)] ?? 'modified';
  return {
    path: text(file.filename),
    previousPath: status === 'renamed' && typeof file.previous_filename === 'string' ? file.previous_filename : null,
    status,
    additions: Number(file.additions) || 0,
    deletions: Number(file.deletions) || 0,
    hunks: typeof file.patch === 'string' ? parsePatch(file.patch) : null,
  };
}

function toLastCommit(message: string, files: unknown): LastCommit | null {
  if (!Array.isArray(files)) return null;
  const paths = files.flatMap((file) => {
    const { filename, status } = object(file);
    return typeof filename === 'string' && status !== 'removed' ? [filename] : [];
  });
  return { title: message.split('\n', 1)[0] ?? '', paths, partial: files.length >= COMMIT_FILES };
}
