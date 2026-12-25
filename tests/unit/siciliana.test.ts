import { describe, expect, it } from 'vitest';
import { BAR, SICILIANA } from '../../src/sound/siciliana.ts';

describe('the tune of the south', () => {
  it('has bars of six eighths and nothing outside them', () => {
    for (const { tune } of SICILIANA) expect([0, BAR]).toContain(tune.reduce((sum, [, length]) => sum + length, 0));
  });

  it('puts a note of the chord on both strong beats', () => {
    for (const { tune, grips } of SICILIANA) {
      let at = 0;
      for (const [note, length] of tune) {
        const grip = grips[at / (BAR / 2)];
        if (grip) expect(grip.map((string) => string % 12)).toContain(note % 12);
        at += length;
      }
    }
  });
});
