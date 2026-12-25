import { useCallback, useEffect, useState } from 'react';
import type { Controller } from '../app/controller.ts';
import type { AppState } from '../app/state.ts';
import { baseName } from '../domain/paths.ts';
import { refLabel } from '../domain/repo-ref.ts';
import type { HarbourSound } from '../sound/harbour.ts';
import { Brief } from './Brief.tsx';
import { ControllerContext, useApp, useController } from './context.ts';
import { FolderBrowser } from './FolderBrowser.tsx';
import { GroupList } from './GroupList.tsx';
import { Hud } from './Hud.tsx';
import { Inspector } from './Inspector.tsx';
import { Landing } from './Landing.tsx';
import { NoticeLine } from './Notices.tsx';
import { savePhoto } from './photo.ts';
import { SEARCH_ID } from './Search.tsx';
import { SoundContext } from './sound.ts';

export function App({ controller, sound }: { controller: Controller; sound: HarbourSound }) {
  const [heard, setHeard] = useState(false);
  const toggle = useCallback(() => {
    sound.play(!sound.playing);
    setHeard(sound.playing);
  }, [sound]);
  useEffect(() => {
    const listen = () => {
      const { mood, voyage, look } = controller.store.get();
      const report = voyage?.report;
      sound.set({ rain: mood === 'rain' || mood === 'shower', dawn: mood === 'dawn' || mood === 'sunset', knots: report?.knots ?? 0, power: report?.power ?? 0, aboard: voyage !== null, look });
    };
    listen();
    return controller.store.subscribe(listen);
  }, [controller, sound]);
  return (
    <ControllerContext value={controller}>
      <SoundContext value={[heard, toggle]}>
        <Shell />
      </SoundContext>
    </ControllerContext>
  );
}

function Shell() {
  const app = useApp();
  const controller = useController();
  const { phase, scene, file, panel, city, group, voyage, look } = app;
  const open = panel && file !== null;

  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.scene = scene;
    dataset.look = look;
    dataset.phase = phase;
    dataset.panel = open ? 'open' : 'closed';
    dataset.brief = !open && !voyage && phase === 'city' && (app.lens || city?.snapshot.change) ? 'open' : 'closed';
    dataset.voyage = voyage ? 'on' : 'off';
    document.title = titleOf(app);
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const typing = event.target instanceof HTMLInputElement;
      if (event.key === 'Escape' && controller.store.get().phase !== 'landing') {
        event.preventDefault();
        controller.back();
      } else if (event.key.toLowerCase() === 'p' && !typing && !event.repeat) {
        void savePhoto(controller);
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
            {!open && !voyage && app.motion === 'still' && !app.routeView && (app.lens || city.snapshot.change) && <Brief key={app.lens?.kind === 'users' ? app.lens.path : (app.lens?.kind ?? 'change')} city={city} />}
            {group && !open && <GroupList {...group} />}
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

function titleOf({ phase, city, file, lens }: AppState): string {
  if (phase !== 'city' || !city) return 'Diffhaven: explore a GitHub repository or pull request as a 3D city';
  const project = refLabel(city.snapshot.ref);
  const { change } = city.snapshot;
  if (lens?.kind === 'users') return `Who uses ${baseName(lens.path)} · ${project} · Diffhaven`;
  if (lens?.kind === 'start') return `Where to start · ${project} · Diffhaven`;
  if (change && !file) return `#${change.number} ${change.title} · ${project} · Diffhaven`;
  return file ? `${baseName(file.path)} · ${project} · Diffhaven` : `${project} · Diffhaven`;
}

function announce({ motion, file, panel, journey, routeView, phase, city, voyage, survey, review }: AppState): string {
  if (phase !== 'city' || !city) return '';
  if (voyage) {
    if (voyage.to === null) return 'You have the helm. The way is open.';
    return voyage.report?.course === 'arrived' ? `Arrived at the pier of ${voyage.to}` : `Sailing to ${voyage.to}`;
  }
  if (motion === 'transit' && journey) return `Following the import to ${journey.to}`;
  if (motion === 'paused') return 'Paused. You have the camera.';
  if (routeView && journey) return `Route from ${journey.from} to ${journey.to}`;
  if (panel && file?.status === 'ready') return `${file.path} opened${file.line ? ` at line ${file.line}` : ''}`;
  if (!file && survey.status === 'ready' && city.snapshot.change) {
    const open = review?.findings.filter(({ level }) => level !== 'inside').length ?? 0;
    return `Imports read. ${open === 0 ? 'Nothing' : open} to look at outside the pull request.`;
  }
  return file ? '' : `${refLabel(city.snapshot.ref)}, ${city.snapshot.files.length} files`;
}
