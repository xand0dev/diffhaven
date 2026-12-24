import { isPose, type Pose } from '../domain/pose.ts';

/** What an entry of the browser's history keeps besides its address. */
export interface View {
  /** How many entries of this site lie behind this one. */
  readonly depth: number;
  readonly scrollTop: number | null;
  readonly pose: Pose | null;
  /** The last journey seen from above. */
  readonly route: boolean;
}

export const NO_VIEW: View = { depth: 0, scrollTop: null, pose: null, route: false };

/** The part of the browser that the controller depends on, so that tests can replace it. */
export interface Visits {
  current(): { readonly hash: string; readonly view: View };
  push(hash: string, view: View): void;
  replace(hash: string, view: View): void;
  back(): void;
  onReturn(listener: () => void): void;
}

export const browserVisits: Visits = {
  current: () => ({ hash: window.location.hash, view: readView(window.history.state) }),
  push: (hash, view) => window.history.pushState(writeView(view), '', hash),
  replace: (hash, view) => window.history.replaceState(writeView(view), '', hash),
  back: () => window.history.back(),
  onReturn: (listener) => window.addEventListener('popstate', listener),
};

const writeView = (view: View) => ({ dh: 1, ...view });

/** Another page, an older version or a typed address may leave anything here. */
export function readView(state: unknown): View {
  if (typeof state !== 'object' || state === null) return NO_VIEW;
  const { dh, depth, scrollTop, pose, route } = state as Record<string, unknown>;
  if (dh !== 1) return NO_VIEW;
  return {
    depth: typeof depth === 'number' && depth > 0 ? Math.trunc(depth) : 0,
    scrollTop: typeof scrollTop === 'number' && scrollTop >= 0 ? scrollTop : null,
    pose: isPose(pose) ? pose : null,
    route: route === true,
  };
}
