import type { StageProbe } from '../scene/port.ts';

const EVERY = 1000;

/** Numbers in a corner for whoever reports that the page is slow: `?stats` before the `#`. Nothing leaves the page. */
export function showStats(probe: () => StageProbe): void {
  const box = document.createElement('pre');
  box.className = 'stats';
  document.body.append(box);
  let [since, before, longest] = [performance.now(), probe().frames, 0];
  let [drawnAt, drawn] = [since, before];
  const look = (now: number) => {
    requestAnimationFrame(look);
    const { frames } = probe();
    if (frames !== drawn) {
      longest = Math.max(longest, now - drawnAt);
      [drawnAt, drawn] = [now, frames];
    }
    if (now - since < EVERY) return;
    const seen = probe();
    box.textContent = [
      `${Math.round(((seen.frames - before) * 1000) / (now - since))} fps, longest ${Math.round(longest)} ms, script ${seen.script.toFixed(1)} ms`,
      `quality ${seen.tier}, ${Math.round(window.innerWidth * seen.pixelRatio)} × ${Math.round(window.innerHeight * seen.pixelRatio)} of ${Math.round(window.innerWidth * devicePixelRatio)} × ${Math.round(window.innerHeight * devicePixelRatio)}`,
      `${seen.drawCalls} draws, ${Math.round(seen.triangles / 1000)}k triangles`,
      seen.card,
    ].join('\n');
    [since, before, longest] = [now, seen.frames, 0];
  };
  requestAnimationFrame(look);
}
