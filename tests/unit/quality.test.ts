import { describe, expect, it } from 'vitest';
import { drawnRatio, LADDER, powerOf, QualityGovernor, THRIFTY } from '../../src/scene/quality.ts';

/** Feeds frames of a length that may depend on the picture, and counts the changes. */
const run = (governor: QualityGovernor, seconds: number, frame: number | ((governor: QualityGovernor) => number)) => {
  let changes = 0;
  for (let t = 0; t < seconds; ) {
    const delta = typeof frame === 'number' ? frame : frame(governor);
    if (governor.sample(delta)) changes++;
    t += delta;
  }
  return changes;
};
/** A graphics card that needs `full` seconds for the best picture, on a screen of 60 pictures a second. */
const card = (full: number) => (governor: QualityGovernor) => Math.max(1 / 60, 0.003 + (full - 0.003) * governor.scale ** 2);

describe('QualityGovernor', () => {
  it('keeps the best picture while frames are smooth, and forgives a stall', () => {
    const governor = new QualityGovernor(false);
    expect(run(governor, 10, 1 / 60)).toBe(0);
    governor.sample(0.9);
    expect(run(governor, 2, 1 / 60)).toBe(0);
    expect([governor.quality.tier, governor.scale]).toEqual([3, 1]);
  });

  it('gives up pixels before anything else, and only as many as it must', () => {
    const governor = new QualityGovernor(false);
    run(governor, 8, card(0.024));
    expect(governor.quality.tier).toBe(3);
    expect(governor.scale).toBeGreaterThan(0.7);
    expect(card(0.024)(governor)).toBeLessThan(1 / 54);
  });

  it('is smooth again within four seconds on a machine three times too slow', () => {
    const governor = new QualityGovernor(false);
    run(governor, 4, card(0.05));
    expect(card(0.05)(governor)).toBeLessThan(1 / 54);
  });

  it('tries something better less and less often when it does not work out', () => {
    const governor = new QualityGovernor(false);
    run(governor, 60, card(0.024));
    expect(run(governor, 60, card(0.024))).toBeLessThanOrEqual(4);
  });

  it('comes back to the best picture when the machine is free again', () => {
    const governor = new QualityGovernor(false);
    run(governor, 6, card(0.05));
    expect(governor.scale).toBeLessThan(0.8);
    run(governor, 90, 1 / 60);
    expect([governor.quality.tier, governor.scale]).toEqual([3, 1]);
  });

  it('does not spoil the picture for a browser that holds back to save the battery', () => {
    const governor = new QualityGovernor(false);
    run(governor, 20, 1 / 30);
    expect([governor.quality.tier, governor.scale]).toEqual([3, 1]);
    expect(run(governor, 60, 1 / 30)).toBe(0);
  });

  it('begins at the bottom where the processor draws', () => {
    expect(new QualityGovernor(false, 'software').quality.tier).toBe(0);
  });

  it('forgives several stalls in a row, which other programs cause', () => {
    const governor = new QualityGovernor(false);
    for (let i = 0; i < 400; i++) governor.sample(i % 13 === 0 ? 0.05 : 1 / 60);
    expect(governor.scale).toBe(1);
  });

  it('begins carefully on a weak card, and finds the best picture within ten seconds if the guess was wrong', () => {
    const governor = new QualityGovernor(false, 'weak');
    expect(governor.scale).toBeLessThan(0.6);
    run(governor, 10, 1 / 60);
    expect([governor.quality.tier, governor.scale]).toEqual([2, 1]);
  });

  it('is smooth within three seconds on a card eight times too slow', () => {
    const governor = new QualityGovernor(false, 'weak');
    run(governor, 3, card(0.13));
    expect(card(0.13)(governor)).toBeLessThan(1 / 54);
  });
});

describe('a phone', () => {
  it('spares the card many small pictures at every step, whatever the card is called', () => {
    for (const power of ['weak', 'fair', 'strong'] as const) {
      const governor = new QualityGovernor(true, power);
      expect(governor.thrifty).toBe(true);
      expect(governor.quality).toMatchObject({ turns: 2, varnish: false, waves: 64 });
      run(governor, 20, 1 / 60);
      expect(governor.quality).toMatchObject({ tier: 2, turns: 2, varnish: false });
    }
    expect(new QualityGovernor(false, 'fair').thrifty).toBe(false);
  });

  it('stays below what it can just manage, and does not stutter again and again to find out', () => {
    const governor = new QualityGovernor(true, 'weak');
    run(governor, 10, card(0.03));
    expect(card(0.03)(governor)).toBeLessThan(1 / 60 + 1e-6);
    expect(run(governor, 40, card(0.03))).toBe(0);
  });
});

describe('the picture', () => {
  it('never has another number of samples on a graphics card: that would stop it for a second', () => {
    expect(new Set(LADDER.filter(({ tier }) => tier > 0).map(({ samples }) => samples)).size).toBe(1);
    expect(new Set(THRIFTY.map(({ samples }) => samples)).size).toBe(1);
  });

  it('is drawn finer than a screen with large pixels, and not finer than can be seen on a large one', () => {
    expect(drawnRatio(1920, 970, 1, 1)).toBe(1.5);
    expect(drawnRatio(1440, 900, 2, 1)).toBe(2);
    expect(2560 * 1300 * drawnRatio(2560, 1300, 2, 1) ** 2).toBeLessThan(5.5e6);
    expect(drawnRatio(1440, 900, 2, 0.5)).toBe(1);
  });
});

describe('the first guess', () => {
  it('reads the name of the graphics card', () => {
    const named = (name: string) => powerOf(name);
    expect(['ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro, Unspecified Version)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'].map(named)).toEqual(['strong', 'strong']);
    expect(['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Mali-G78', 'Adreno (TM) 730', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'].map(named)).toEqual(['weak', 'weak', 'weak', 'weak']);
    expect(named('Google SwiftShader')).toBe('software');
    expect(['Apple GPU', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11 vs_5_0 ps_5_0, D3D11)'].map(named)).toEqual(['fair', 'fair']);
  });
});
