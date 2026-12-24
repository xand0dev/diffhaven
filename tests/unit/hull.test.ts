import { describe, expect, it } from 'vitest';
import { BOW, CHINE, deckAt, deckHeight, DRAUGHT, skinAt, STERN } from '../../src/scene/themes/harbour/hull.ts';
import { LADDER } from '../../src/scene/quality.ts';

describe('hull', () => {
  const shares = Array.from({ length: 41 }, (_, i) => i / 40);

  it('closes at the stem and never crosses the middle', () => {
    for (const v of shares) expect(skinAt(1, v)[0]).toBeLessThan(0.03);
    for (const t of shares) for (const v of shares) expect(skinAt(t, v)[0]).toBeGreaterThanOrEqual(0);
  });

  it('stays between stern and bow and no deeper than its draught', () => {
    for (const t of shares) {
      for (const v of shares) {
        const [, y, z] = skinAt(t, v);
        expect(z).toBeGreaterThanOrEqual(STERN - 1e-9);
        expect(z).toBeLessThanOrEqual(BOW + 1e-9);
        expect(y).toBeGreaterThan(-DRAUGHT - 0.03);
      }
    }
  });

  it('is one skin where the bottom meets the side', () => {
    for (const t of shares) {
      const [below, above] = [skinAt(t, CHINE), skinAt(t, CHINE + 1e-9)];
      below.forEach((value, i) => expect(value).toBeCloseTo(above[i] ?? NaN, 5));
    }
  });

  it('carries a deck that meets the side and sheds water', () => {
    for (const t of shares) {
      const [half, up, z] = skinAt(t, 1);
      expect(deckAt(z).half).toBeCloseTo(half, 5);
      expect(deckHeight(half, z)).toBeCloseTo(up, 2);
      expect(deckHeight(0, z)).toBeGreaterThan(up);
    }
  });
});

it('gives the Fourier transforms grids they can halve to the end', () => {
  for (const { waves, wake } of LADDER) for (const side of [waves, wake]) expect(side & (side - 1)).toBe(0);
});
