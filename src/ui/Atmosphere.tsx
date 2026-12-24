import type { ReactNode } from 'react';
import type { Mood } from '../app/state.ts';
import { useApp, useController } from './context.ts';
import { useSound } from './sound.ts';

const MOODS: readonly (readonly [Mood, string, ReactNode])[] = [
  ['night', 'Night', <path key="night" d="M14.8 11.2A6.3 6.3 0 0 1 6.8 3.2a6.3 6.3 0 1 0 8 8Z" />],
  ['dawn', 'Sunrise', <path key="dawn" d="M2 14h14M4.8 11.2a4.2 4.2 0 0 1 8.4 0M9 2.6v2M3.3 5.5l1.3 1.3M14.7 5.5l-1.3 1.3" />],
  ['rain', 'Rain', <path key="rain" d="M5.2 11a3.3 3.3 0 0 1 .2-6.6 4 4 0 0 1 7.5 1.2A2.8 2.8 0 0 1 12.6 11M6.4 13l-.9 2M9.4 13l-.9 2M12.4 13l-.9 2" />],
];

/** The look of the city, the hour, the weather and the sound of the harbour. */
export function Atmosphere() {
  const controller = useController();
  const { mood, look } = useApp();
  const blocks = look === 'blocks';
  const [sound, toggle] = useSound();
  const at = MOODS.findIndex(([name]) => name === mood);
  const [, now, picture] = MOODS[at] ?? MOODS[0] ?? [];
  const [next = 'night', label] = MOODS[(at + 1) % MOODS.length] ?? [];
  return (
    <div className="atmosphere">
      <button
        type="button"
        className="icon icon--rebuild"
        title={blocks ? 'Rebuild as a harbour' : 'Rebuild in blocks'}
        aria-label={blocks ? 'Rebuild the city as a harbour' : 'Rebuild the city in blocks'}
        onClick={() => controller.setLook(blocks ? 'harbour' : 'blocks')}
      >
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path d={blocks ? 'M2 14.5h14M3.5 14.5V8.2L7 5.4l3.5 2.8v6.3M10.5 14.5V3.5h4v11M7 14.5v-3' : 'M9 1.8 15.2 5.3v7.2L9 16.2 2.8 12.5V5.3L9 1.8ZM2.8 5.3 9 9l6.2-3.7M9 9v7.2'} />
        </svg>
      </button>
      <button type="button" className="icon" title={`${now}. Change to ${label}`} aria-label={`Weather: ${now}. Change to ${label}`} onClick={() => controller.setMood(next)}>
        <svg viewBox="0 0 18 18" aria-hidden="true">{picture}</svg>
      </button>
      <button type="button" className="icon" title={sound ? 'Sound is on' : 'Sound is off'} aria-label="Sound of the harbour" aria-pressed={sound} onClick={toggle}>
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path d="M8.6 3.6 5.2 6.5H2.6v5h2.6l3.4 2.9V3.6Z" />
          <path d={sound ? 'M11.4 6.6a3.4 3.4 0 0 1 0 4.8M13.4 4.4a6.5 6.5 0 0 1 0 9.2' : 'm11.6 7 4 4m0-4-4 4'} />
        </svg>
      </button>
    </div>
  );
}
