import type { ReactNode } from 'react';
import { HOURS, type Look, type Mood } from '../app/state.ts';
import { useApp, useController } from './context.ts';
import { savePhoto } from './photo.ts';
import { useSound } from './sound.ts';

const MOODS: Readonly<Record<Mood, readonly [string, ReactNode]>> = {
  night: ['Night', <path key="night" d="M14.8 11.2A6.3 6.3 0 0 1 6.8 3.2a6.3 6.3 0 1 0 8 8Z" />],
  dawn: ['Sunrise', <path key="dawn" d="M2 14h14M4.8 11.2a4.2 4.2 0 0 1 8.4 0M9 2.6v2M3.3 5.5l1.3 1.3M14.7 5.5l-1.3 1.3" />],
  rain: ['Rain', <path key="rain" d="M5.2 11a3.3 3.3 0 0 1 .2-6.6 4 4 0 0 1 7.5 1.2A2.8 2.8 0 0 1 12.6 11M6.4 13l-.9 2M9.4 13l-.9 2M12.4 13l-.9 2" />],
  noon: ['Noon', <path key="noon" d="M12.2 9a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0ZM9 1.8v1.7M9 14.5v1.7M1.8 9h1.7M14.5 9h1.7M3.9 3.9l1.2 1.2M12.9 12.9l1.2 1.2M14.1 3.9l-1.2 1.2M5.1 12.9l-1.2 1.2" />],
  sunset: ['Golden hour', <path key="sunset" d="M2 11.6h14M5.2 11.6a3.8 3.8 0 0 1 7.6 0M4.6 14h8.8M7 16.2h4M9 3.4v1.8" />],
  shower: ['Sun shower', <path key="shower" d="M1.8 14a7.2 7.2 0 0 1 14.4 0M4.6 14a4.4 4.4 0 0 1 8.8 0M7.2 14a1.8 1.8 0 0 1 3.6 0M5 2.4l-.6 1.7M9.6 1.8 9 3.5M14 2.4l-.6 1.7" />],
};

/** The word on the button of a look, what a press on it does, and its picture. */
const LOOKS: Readonly<Record<Look, readonly [word: string, deed: string, picture: string]>> = {
  harbour: ['Harbour', 'Rebuild the city as a harbour', 'M2 14.5h14M3.5 14.5V8.2L7 5.4l3.5 2.8v6.3M10.5 14.5V3.5h4v11M7 14.5v-3'],
  sicily: ['Sicily', 'Rebuild the city in Sicily, by day', 'M3.1 12.6c-1.6-3 .3-7.2 3.7-8.6 1.7-.7 3.4-.6 4.7.1l1.9-.6-.4 1.9c1.7 2.2 1.4 5.6-.8 7.7-2.3 2.2-5.9 2.4-7.9.6l-2.1.5.9-1.6ZM12.9 3.7c.7-1.4 1.9-2 3.3-1.9'],
  blocks: ['Blocks', 'Rebuild the city in blocks', 'M9 1.8 15.2 5.3v7.2L9 16.2 2.8 12.5V5.3L9 1.8ZM2.8 5.3 9 9l6.2-3.7M9 9v7.2'],
};

/** The looks of the city, the hour, the weather and the sound of the harbour. */
export function Atmosphere() {
  const controller = useController();
  const { mood, look } = useApp();
  const [sound, toggle] = useSound();
  const hours = HOURS[look];
  const next = hours[(hours.indexOf(mood) + 1) % hours.length] ?? hours[0];
  const [[now, picture], [later]] = [MOODS[mood], MOODS[next]];
  return (
    <div className="atmosphere">
      {(Object.keys(LOOKS) as Look[]).filter((name) => name !== look).map((name) => {
        const [word, deed, shape] = LOOKS[name];
        const soon = () => controller.expectLook(name);
        return (
          <button key={name} type="button" className="icon icon--look" title={deed} aria-label={deed} onPointerEnter={soon} onFocus={soon} onClick={() => void controller.setLook(name)}>
            <svg viewBox="0 0 18 18" aria-hidden="true"><path d={shape} /></svg>
            <span className="icon__word">{word}</span>
          </button>
        );
      })}
      <button type="button" className="icon" title={`${now}. Change to ${later}`} aria-label={`Weather: ${now}. Change to ${later}`} onClick={() => controller.setMood(next)}>
        <svg viewBox="0 0 18 18" aria-hidden="true">{picture}</svg>
      </button>
      <button type="button" className="icon icon--photo" title="Save a photo (P)" aria-label="Save a photo" onClick={() => void savePhoto(controller)}>
        <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2.4 5.6h2.9l1.3-2h4.8l1.3 2h2.9v9H2.4v-9ZM11.8 9.9a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" /></svg>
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
