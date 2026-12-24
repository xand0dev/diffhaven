import { useEffect } from 'react';
import type { Controller } from '../app/controller.ts';
import type { AppState } from '../app/state.ts';
import { baseName } from '../domain/paths.ts';
import { refLabel } from '../domain/repo-ref.ts';
import { ControllerContext, useApp, useController } from './context.ts';
import { FolderBrowser } from './FolderBrowser.tsx';
import { GroupList } from './GroupList.tsx';
import { Hud } from './Hud.tsx';
import { Inspector } from './Inspector.tsx';
import { Landing } from './Landing.tsx';
import { NoticeLine } from './Notices.tsx';
import { SEARCH_ID } from './Search.tsx';

export function App({ controller }: { controller: Controller }) {
  return (
    <ControllerContext value={controller}>
      <Shell />
    </ControllerContext>
  );
}

function Shell() {
  const app = useApp();
  const controller = useController();
  const { phase, scene, file, panel, city, group } = app;
  const open = panel && file !== null;

  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.scene = scene;
    dataset.phase = phase;
    dataset.panel = open ? 'open' : 'closed';
    document.title = titleOf(app);
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const typing = event.target instanceof HTMLInputElement;
      if (event.key === 'Escape' && controller.store.get().phase !== 'landing') {
        event.preventDefault();
        controller.back();
      } else if (event.key === '/' && !typing) {
        const field = document.getElementById(SEARCH_ID);
        if (field) event.preventDefault();
        field?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller]);

  // Closing the panel must not drop the keyboard at the top of the page.
  useEffect(() => {
    if (phase !== 'city' || open || document.activeElement !== document.body) return;
    const next = document.querySelector<HTMLElement>('[data-focus-next]') ?? document.getElementById('scene');
    next?.focus({ preventScroll: true });
  }, [phase, open, app.motion]);

  return (
    <>
      {phase === 'city' && city ? (
        <>
          <Hud city={city} />
          <main>
            {scene === 'absent' && <FolderBrowser city={city} />}
            {group && !open && <GroupList label={group.label} paths={group.paths} />}
            {open && <Inspector key={file.path} city={city} file={file} />}
          </main>
        </>
      ) : (
        <Landing />
      )}
      <NoticeLine />
      <p className="hidden" role="status">
        {announce(app)}
      </p>
    </>
  );
}

function titleOf({ phase, city, file }: AppState): string {
  if (phase !== 'city' || !city) return 'Diffhaven: walk through your code';
  const project = refLabel(city.snapshot.ref);
  return file ? `${baseName(file.path)} · ${project} · Diffhaven` : `${project} · Diffhaven`;
}

function announce({ motion, file, panel, journey, routeView, phase, city }: AppState): string {
  if (phase !== 'city' || !city) return '';
  if (motion === 'transit' && journey) return `Following the import to ${journey.to}`;
  if (motion === 'paused') return 'Paused. You have the camera.';
  if (routeView && journey) return `Route from ${journey.from} to ${journey.to}`;
  if (panel && file?.status === 'ready') return `${file.path} opened${file.line ? ` at line ${file.line}` : ''}`;
  return file ? '' : `${refLabel(city.snapshot.ref)}, ${city.snapshot.files.length} files`;
}
