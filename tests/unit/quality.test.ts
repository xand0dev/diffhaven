import { describe, expect, it } from 'vitest';
import { QualityGovernor } from '../../src/scene/quality.ts';

const run = (governor: QualityGovernor, frame: number, seconds: number) => {
  for (let t = 0; t < seconds; t += frame) governor.sample(frame);
  return governor.quality.tier;
};

describe('QualityGovernor', () => {
  it('keeps the best picture while frames are smooth, and forgives a stall', () => {
    const governor = new QualityGovernor(false);
    expect(run(governor, 1 / 60, 10)).toBe(3);
    governor.sample(0.9);
    expect(run(governor, 1 / 60, 2)).toBe(3);
  });

  it('gives up reflections soon on a very slow machine', () => {
    expect(run(new QualityGovernor(false), 0.4, 10)).toBe(0);
  });

  it('recovers slowly and does not oscillate', () => {
    const governor = new QualityGovernor(false);
    run(governor, 1 / 30, 2);
    const low = governor.quality.tier;
    expect(low).toBeLessThan(3);
    expect(run(governor, 1 / 60, 10)).toBe(low);
    expect(run(governor, 1 / 60, 60)).toBeGreaterThan(low);
  });
});
