const DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:-.';

/** Turns one flap forward. The drum cannot turn back, which is why it rattles. */
export function stepFlap(shown: string, wanted: string): string {
  if (shown === wanted) return shown;
  const position = DRUM.indexOf(shown);
  return DRUM[(position + 1) % DRUM.length] ?? ' ';
}

/** Moves every flap of a row one step closer to its text. */
export function stepRow(shown: string, wanted: string): string {
  const width = Math.max(shown.length, wanted.length);
  let next = '';
  for (let cell = 0; cell < width; cell++) {
    const target = wanted[cell] ?? ' ';
    next += stepFlap(shown[cell] ?? ' ', DRUM.includes(target) ? target : ' ');
  }
  return next;
}
