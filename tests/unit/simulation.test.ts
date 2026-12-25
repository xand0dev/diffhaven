import { describe, expect, it } from 'vitest';
import { readDemoPort } from '../../build/demo-snapshot.ts';
import { Clearance } from '../../src/layout/clearance.ts';
import { planCity } from '../../src/layout/index.ts';
import { FixedClock, STEP } from '../../src/simulation/clock.ts';
import { createPeople, PERSON } from '../../src/simulation/people.ts';
import { Residents } from '../../src/simulation/residents.ts';

const layout = planCity((await readDemoPort()).snapshot);
const residents = () => new Residents(layout, new Clearance(layout), 90);

describe('residents', () => {
  it('walk, wait by the water and go inside, again and again', () => {
    const people = residents();
    expect(people.count).toBeGreaterThan(10);
    const seen = Array.from({ length: people.count }, () => new Set<string>());
    for (let t = 0; t < 1200; t += 0.25) {
      people.step(0.25);
      seen.forEach((phases, index) => phases.add(people.phaseOf(index)));
    }
    for (const phases of seen) expect([...phases].sort()).toEqual(['inside', 'waiting', 'walking']);
  });

  it('cross the water between the railings of a bridge', () => {
    const people = residents();
    const buffer = createPeople(90);
    let crossings = 0;
    for (let t = 0; t < 900; t += 0.1) {
      people.step(0.1);
      people.write(buffer);
      for (let i = 0; i < buffer.count; i++) {
        const [x = 0, z = 0] = [buffer.data[i * PERSON.stride + PERSON.x], buffer.data[i * PERSON.stride + PERSON.z]];
        for (const { axis, a, b, width } of layout.bridges) {
          const [along, across] = axis === 'x' ? [x, z - a.z] : [z, x - a.x];
          if (along <= (axis === 'x' ? a.x : a.z) || along >= (axis === 'x' ? b.x : b.z) || Math.abs(across) > 6) continue;
          crossings++;
          expect(Math.abs(across), `at ${along - (axis === 'x' ? a.x : a.z)} m`).toBeLessThan(width / 2 - 0.35);
        }
      }
    }
    expect(crossings).toBeGreaterThan(100);
  });

  it('live the same morning for the same snapshot', () => {
    const [a, b] = [residents(), residents()];
    const [one, two] = [createPeople(90), createPeople(90)];
    for (let i = 0; i < 2000; i++) [a, b].forEach((people) => people.step(STEP));
    a.write(one);
    b.write(two);
    expect(one).toEqual(two);
    expect([...one.data].every(Number.isFinite)).toBe(true);
  });
});

describe('FixedClock', () => {
  it('gives equal steps for uneven frames and forgets long pauses', () => {
    const steps: number[] = [];
    const clock = new FixedClock();
    for (const frame of [0.01, 0.03, 0.004, 0.02]) clock.advance(frame, (step) => steps.push(step));
    expect(new Set(steps)).toEqual(new Set([STEP]));
    steps.length = 0;
    clock.advance(600, (step) => steps.push(step));
    expect(steps.length).toBeLessThanOrEqual(16);
  });
});
