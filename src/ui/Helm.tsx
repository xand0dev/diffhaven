import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Controller } from '../app/controller.ts';
import type { Voyage } from '../app/state.ts';
import { baseName, folderOf } from '../domain/paths.ts';
import { landsAt } from '../layout/signposts.ts';
import { RUSH } from '../simulation/boat.ts';
import { Chart } from './Chart.tsx';
import { useApp, useController } from './context.ts';

const WHY = { imports: 'Sail along an import', changes: 'Changed in the last commit', start: 'A good place to start', review: 'Next on the review route', guide: 'Next on the first walk', users: 'Files that use it' } as const;

/** What the person at the wheel needs: where the way leads, how to steer, when to moor. */
export function Helm({ voyage }: { voyage: Voyage }) {
  const controller = useController();
  const { city, group } = useApp();
  const { to, report, choices } = voyage;
  const island = report?.alongside ?? null;
  const target = to === null ? undefined : city?.layout.parcels[city.layout.parcelByPath.get(to) ?? -1];
  const there = city !== null && target !== undefined && island !== null && landsAt(city.layout, island, target.index);
  const pier = island === null ? undefined : city?.layout.islands[island];
  const learned = useKeys(controller);
  // On an upright screen the words take the foot of the picture, so the boat moves up.
  useEffect(() => {
    const upright = window.matchMedia('(max-aspect-ratio: 1/1)');
    const settle = () => controller.setInsets(0, upright.matches ? 0.24 : 0);
    settle();
    upright.addEventListener('change', settle);
    return () => {
      upright.removeEventListener('change', settle);
      controller.setInsets(0, 0);
    };
  }, [controller]);

  return (
    <>
      <section className="helm" aria-label="Helm">
        {to === null ? (
          <>
            <p className="helm__lead">{choices.paths.length > 0 ? WHY[choices.why] : 'The way is open'}</p>
            {choices.paths.length > 0 && (
              <ul className="helm__choices">
                {choices.paths.map((path) => (
                  <li key={path}>
                    <button type="button" title={path} onClick={() => controller.sailTo(path)}>
                      {baseName(path)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <p className="helm__lead">
              {report?.course === 'unreachable'
                ? 'No way over water to'
                : there
                  ? 'At the pier of'
                  : `${report?.autopilot === false ? 'You steer to' : 'Sailing to'}`}
            </p>
            <p className="helm__to">
              {baseName(to)}
              <span>{folderOf(to)}</span>
            </p>
          </>
        )}
        <div className="helm__actions">
          {pier && !group && (
            <button type="button" className="button button--light" onClick={() => controller.moor()}>
              {there ? `Read ${baseName(to ?? '')}` : `Moor at ${pier.label === '' ? 'the wharf' : pier.label}`}
            </button>
          )}
          {to !== null && !there && report?.course === 'under-way' && (
            <>
              {!report.autopilot && (
                <button type="button" className="button button--light" onClick={() => controller.engageAutopilot()}>
                  Autopilot
                </button>
              )}
              <button type="button" className="button button--quiet" onClick={() => controller.hurry()}>
                Skip the way
              </button>
            </>
          )}
          <button type="button" className="button button--quiet" onClick={() => controller.back()}>
            Back
          </button>
        </div>
        <p className="helm__keys" data-learned={learned || undefined}>
          <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to steer, <kbd>Shift</kbd> to rush, drag to look around
        </p>
      </section>
      <div className="instruments">
        {city && <Chart layout={city.layout} report={report} target={target?.island ?? null} />}
        <p className="instruments__speed">
          {report?.knots ?? 0} <span>kn</span>
        </p>
        <p className="instruments__way">{to !== null && !there && report?.course === 'under-way' ? `${report.remaining} m to go` : (pier && (pier.label || 'wharf')) || 'open water'}</p>
      </div>
      <Pad controller={controller} />
    </>
  );
}

const KEYS: Readonly<Record<string, readonly [throttle: number, rudder: number]>> = {
  KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0],
  ShiftLeft: [0, 0], ShiftRight: [0, 0],
  KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1],
};

/** Keys work wherever the focus is, except in a text field or a list. Returns whether the visitor has steered already. */
function useKeys(controller: Controller): boolean {
  const [learned, setLearned] = useState(false);
  useEffect(() => {
    const held = new Set<string>();
    const steer = () => {
      let [throttle, rudder] = [0, 0];
      for (const code of held) {
        const [t, r] = KEYS[code] ?? [0, 0];
        throttle += t;
        rudder += r;
      }
      const rush = held.has('ShiftLeft') || held.has('ShiftRight') ? RUSH : 1;
      controller.steer(Math.sign(throttle) * (throttle > 0 ? rush : 1), Math.sign(rudder));
    };
    const down = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return;
      if (event.key.toLowerCase() === 'e') return controller.moor();
      if (!(event.code in KEYS)) return;
      event.preventDefault();
      if (held.has(event.code)) return;
      held.add(event.code);
      setLearned(true);
      steer();
    };
    const up = (event: KeyboardEvent) => {
      if (held.delete(event.code)) steer();
    };
    const release = () => {
      if (held.size === 0) return;
      held.clear();
      steer();
    };
    // Before the canvas sees them: there the arrows turn the view.
    window.addEventListener('keydown', down, { capture: true });
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      release();
      window.removeEventListener('keydown', down, { capture: true });
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
    };
  }, [controller]);
  return learned;
}

/** A round field for the thumb: up is more way, sideways is the rudder. Shown where there is no precise pointer. */
function Pad({ controller }: { controller: Controller }) {
  const knob = useRef<HTMLSpanElement>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const reach = box.width / 2;
    let [x, y] = [(event.clientX - box.left - reach) / reach, (event.clientY - box.top - reach) / reach];
    const length = Math.hypot(x, y);
    if (length > 1) [x, y] = [x / length, y / length];
    knob.current?.style.setProperty('translate', `${x * reach * 0.6}px ${y * reach * 0.6}px`);
    const dead = (value: number) => (Math.abs(value) < 0.14 ? 0 : value);
    controller.steer(dead(-y) > 0.85 ? RUSH : dead(-y), dead(x));
  };
  const leave = () => {
    knob.current?.style.setProperty('translate', '0 0');
    controller.steer(0, 0);
  };
  return (
    <div
      className="pad"
      aria-hidden="true"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
      onPointerUp={leave}
      onPointerCancel={leave}
    >
      <span ref={knob} />
    </div>
  );
}
