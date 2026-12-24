import { createContext, use, useSyncExternalStore } from 'react';
import type { Controller } from '../app/controller.ts';
import type { AppState } from '../app/state.ts';

export const ControllerContext = createContext<Controller | null>(null);

export function useController(): Controller {
  const controller = use(ControllerContext);
  if (!controller) throw new Error('No controller above this component');
  return controller;
}

export function useApp(): AppState {
  const { store } = useController();
  return useSyncExternalStore(store.subscribe, store.get);
}
