import type { Controller } from '../app/controller.ts';

/** Saves the picture on the screen as a file. */
export async function savePhoto(controller: Controller): Promise<void> {
  const taken = await controller.photograph();
  if (!taken) return;
  const url = URL.createObjectURL(taken.photo);
  const link = document.createElement('a');
  link.href = url;
  link.download = taken.name;
  link.click();
  // The browser reads the file after the press has been handled.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
