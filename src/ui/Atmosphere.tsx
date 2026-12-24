import type { Mood } from '../app/state.ts';
import { useApp, useController } from './context.ts';
import { useSound } from './sound.ts';

const MOODS: readonly (readonly [Mood, string])[] = [
  ['night', 'Night'],
  ['dawn', 'Dawn'],
  ['rain', 'Rain'],
];

/** The hour, the weather and the sound of the harbour. */
export function Atmosphere() {
  const controller = useController();
  const { mood } = useApp();
  const [sound, toggle] = useSound();
  const at = MOODS.findIndex(([name]) => name === mood);
  const [next, label] = MOODS[(at + 1) % MOODS.length] ?? ['night', 'Night'];
  return (
    <>
      <button type="button" className="button button--quiet" aria-label={`Weather: ${MOODS[at]?.[1]}. Change to ${label}`} onClick={() => controller.setMood(next)}>
        {MOODS[at]?.[1]}
      </button>
      <button type="button" className="button button--quiet" aria-pressed={sound} onClick={toggle}>
        {sound ? 'Sound on' : 'Sound off'}
      </button>
    </>
  );
}
