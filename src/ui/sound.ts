import { createContext, use } from 'react';

/** Whether the harbour can be heard, and the switch for it. */
export const SoundContext = createContext<readonly [on: boolean, toggle: () => void]>([false, () => undefined]);
export const useSound = () => use(SoundContext);
