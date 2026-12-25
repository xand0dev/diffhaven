import '@fontsource-variable/familjen-grotesk';
import '@fontsource/commit-mono/400.css';
import { createRoot } from 'react-dom/client';
import { Controller } from './app/controller.ts';
import { browserVisits } from './app/history.ts';
import { workerReader } from './app/reader.ts';
import type { Stage } from './scene/port.ts';
import { BrowserStore } from './source/cache.ts';
import { demoSource } from './source/demo.ts';
import { createGithubSource } from './source/github.ts';
import { HarbourSound } from './sound/harbour.ts';
import { App } from './ui/App.tsx';
import './ui/styles.css';

const element = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}`);
  return found as T;
};

const query = new URLSearchParams(window.location.search);
const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');
const compact = Math.min(window.screen.width, window.screen.height) < 700;

const answers = new BrowserStore();
const controller = new Controller({
  demo: demoSource,
  github: createGithubSource(answers),
  store: answers,
  reader: workerReader,
  visits: browserVisits,
  compact,
  reducedMotion: stillness.matches,
});
stillness.addEventListener('change', () => controller.setReducedMotion(stillness.matches));
window.addEventListener('pagehide', () => controller.remember());

// A frame around the whole city or the whole source helps whoever moves by keys, and nobody else.
window.addEventListener('keydown', ({ key }) => {
  if (key === 'Tab' || key.startsWith('Arrow')) document.documentElement.dataset.keys = 'on';
});
window.addEventListener('pointerdown', () => delete document.documentElement.dataset.keys);

createRoot(element('root')).render(<App controller={controller} sound={new HarbourSound()} />);
const look = query.get('theme');
if (look === 'blocks' || look === 'sicily') {
  // The still that waits for the live city has to be of the same look.
  document.documentElement.dataset.poster = look;
  void controller.setLook(look);
}
controller.start();
void raiseCurtain();

/** The scene comes after the interface. Without WebGL2 it never comes, and nothing else changes. */
async function raiseCurtain(): Promise<void> {
  try {
    const { bringTheme, createStage } = await import('./scene/stage.ts');
    await bringTheme(controller.store.get().look).catch(() => controller.setLook('harbour'));
    const stage: Stage = createStage({
      canvas: element<HTMLCanvasElement>('scene'),
      labels: element('labels'),
      look: controller.store.get().look,
      compact,
      reducedMotion: stillness.matches,
      mood: controller.store.get().mood,
      events: {
        onPick: (parcel) => controller.pick(parcel),
        onTakeover: () => controller.takenOver(),
        onLost: () => controller.loseStage(),
        onReady: () => {
          controller.sceneReady();
          // The first seconds belong to the city on the screen. After them the button of a look has nothing to wait for.
          window.setTimeout(() => void bringTheme('sicily').catch(() => undefined), 3000);
        },
        onVoyage: (report) => controller.reportVoyage(report),
        onBoard: () => controller.sailDemo(),
      },
    });
    if (query.has('probe')) Object.assign(window, { diffhaven: { probe: () => stage.probe() } });
    if (query.has('stats')) (await import('./app/stats.ts')).showStats(() => stage.probe());
    controller.attachStage(stage);
  } catch {
    controller.loseStage();
  }
}
