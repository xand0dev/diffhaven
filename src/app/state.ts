import type { GuideStop } from '../code/guide.ts';
import type { Review } from '../code/impact.ts';
import type { Atlas } from './atlas.ts';
import type { SourceErrorKind } from '../domain/errors.ts';
import type { Mood, VoyageReport } from '../scene/port.ts';
import type { CityLayout, LoadStage, RefusalReason, RepoRef, Snapshot, SourceDocument } from '../domain/types.ts';

export type { Mood, VoyageReport } from '../scene/port.ts';

/** How the city is built: as a northern harbour, out of black blocks, or by a southern sea. */
export type Look = 'harbour' | 'blocks' | 'sicily';

/** The hours of each look. Whoever changes the look keeps the place in this list. */
export const HOURS: Readonly<Record<Look, readonly [Mood, Mood, Mood]>> = {
  harbour: ['night', 'dawn', 'rain'],
  blocks: ['night', 'dawn', 'rain'],
  sicily: ['noon', 'sunset', 'shower'],
};

export interface City {
  readonly snapshot: Snapshot;
  readonly layout: CityLayout;
}

export type FailureKind = SourceErrorKind | 'invalid-link';

export interface Failure {
  readonly kind: FailureKind;
  readonly resetAt: number | null;
}

export interface OpenFile {
  readonly path: string;
  readonly line: number | null;
  readonly status: 'loading' | 'ready' | 'refused' | 'failed';
  readonly document: SourceDocument | null;
  readonly refusal: RefusalReason | null;
  readonly failure: Failure | null;
  /** Where the text was left. `null` shows the line instead. */
  readonly scrollTop: number | null;
}

export type Motion = 'still' | 'approach' | 'transit' | 'paused';

/** How far the reading of all imports has come. It starts only when a question needs it. */
export interface Survey {
  readonly status: 'idle' | 'reading' | 'ready' | 'failed';
  readonly read: number;
  readonly total: number;
}

/** The question that the whole city answers at the moment. */
export type Lens = { readonly kind: 'users'; readonly path: string } | { readonly kind: 'start' };

export interface AppState {
  readonly phase: 'landing' | 'loading' | 'failed' | 'city';
  /** What is being loaded, or what could not be. */
  readonly target: { readonly ref: RepoRef; readonly pinned: boolean; readonly pull: number | null } | null;
  readonly stage: LoadStage | null;
  readonly failure: Failure | null;
  readonly city: City | null;
  readonly file: OpenFile | null;
  /** The panel is closed while the visitor is on the way. */
  readonly panel: boolean;
  readonly motion: Motion;
  /** The import that was followed to the open file, and whether its route can be shown. */
  readonly journey: { readonly from: string; readonly to: string; readonly walked: boolean } | null;
  readonly routeView: boolean;
  /** A building that holds several files and waits for a choice. */
  readonly group: {
    readonly label: string;
    readonly paths: readonly string[];
    /** The files of an island, offered at its pier. */
    readonly ashore?: boolean;
  } | null;
  readonly voyage: Voyage | null;
  readonly survey: Survey;
  readonly atlas: Atlas | null;
  /** The pull request put in order. Without an atlas it knows the files and not yet who depends on them. */
  readonly review: Review | null;
  readonly guide: readonly GuideStop[] | null;
  readonly lens: Lens | null;
  /** Files opened in this city. */
  readonly visited: ReadonlySet<string>;
  readonly mood: Mood;
  readonly look: Look;
  readonly notice: Notice | null;
  readonly folder: { readonly path: string; readonly status: 'loading' | 'failed' } | null;
  /** `waiting` until the scene has drawn, `absent` when there is none and the text version serves. */
  readonly scene: 'waiting' | 'ready' | 'absent';
}

export interface Voyage {
  readonly to: string | null;
  /** Places worth a voyage from here: the next stops of a route, imports of the file just read, or the last commit. */
  readonly choices: { readonly why: 'imports' | 'changes' | 'start' | 'review' | 'guide' | 'users'; readonly paths: readonly string[] };
  readonly report: VoyageReport | null;
}

export type Notice =
  | { readonly kind: 'missing-file'; readonly path: string; readonly partial: boolean }
  | { readonly kind: 'copied'; readonly what: 'link' | 'summary' }
  | { readonly kind: 'copy-by-hand'; readonly link: string };

export const IDLE: Survey = { status: 'idle', read: 0, total: 0 };

export const INITIAL: AppState = {
  phase: 'landing',
  target: null,
  stage: null,
  failure: null,
  city: null,
  file: null,
  panel: false,
  motion: 'still',
  journey: null,
  routeView: false,
  group: null,
  voyage: null,
  survey: IDLE,
  atlas: null,
  review: null,
  guide: null,
  lens: null,
  visited: new Set(),
  mood: 'night',
  look: 'harbour',
  notice: null,
  folder: null,
  scene: 'waiting',
};

export const opening = (path: string, line: number | null, scrollTop: number | null): OpenFile => ({
  path,
  line,
  status: 'loading',
  document: null,
  refusal: null,
  failure: null,
  scrollTop,
});

