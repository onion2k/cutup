/** The beats that are found in made music, held to when its drums were put there, and that none are found where there are none. */
import { describe, expect, it } from 'vitest';
import { AROUND, beatsOf, joined, onsetsOf, STEPS } from '../src/core/beats';
import { evenly, played } from './beating';
import { randomFrom } from './random';

const HERTZ = 16_000;
/** As the page has it, part by part, with silence round it. */
function found(sound: Float32Array, part = 10) {
  const spare = Math.round(AROUND * HERTZ);
  const whole = new Float32Array(sound.length + 2 * spare);
  whole.set(sound, spare);
  const all = [];
  for (let at = 0; at < sound.length; at += part * HERTZ) {
    const long = Math.min(part * HERTZ, sound.length - at);
    all.push(onsetsOf(whole.subarray(at, at + long + 2 * spare), Math.floor((long * STEPS) / HERTZ)));
  }
  return beatsOf(joined(all));
}
/** How far each that was found is from the nearest there is, at most, in seconds. */
const off = (at: readonly number[], real: readonly number[]) =>
  Math.max(...at.map((one) => Math.min(...real.map((time) => Math.abs(time - one)))));

describe('the beats of music', () => {
  it.each([72, 100, 123.4, 140])('are each where a drum is, at %s a minute', (rate) => {
    const at = evenly(rate, 0.7, 28);
    const its = found(played({ at, bar: 0 }, 30, HERTZ))!;
    expect(its.at.length).toBeGreaterThanOrEqual(at.length - 1);
    expect(its.at.length).toBeLessThanOrEqual(at.length + 1);
    // A third of a frame at most, and neither early nor late by and large.
    expect(off(its.at.slice(1, -1), at)).toBeLessThan(0.012);
    const late = its.at.slice(1, -1).map((one) => one - at.reduce((near, time) => (Math.abs(time - one) < Math.abs(near - one) ? time : near))); // prettier-ignore
    expect(Math.abs(late.reduce((sum, one) => sum + one, 0) / late.length)).toBeLessThan(0.002);
  });
  it.each([0, 1, 2, 3])('have bars that begin as the chords change, after %s before the first', (bar) => {
    const its = found(played({ at: evenly(110, 0.2, 29), bar }, 30, HERTZ))!;
    expect(its.at[0]).toBeCloseTo(0.2, 1);
    expect(its.bar % 4).toBe(bar);
  });
  it('are followed where somebody plays a little faster and slower', () => {
    const random = randomFrom(3);
    const at = [0.3];
    while (at.at(-1)! < 38) at.push(at.at(-1)! + 0.5 * (1 + 0.02 * Math.sin(at.length / 12)) + (random() - 0.5) * 0.02);
    const its = found(played({ at, bar: 0 }, 40, HERTZ))!;
    expect(Math.abs(its.at.length - at.length)).toBeLessThanOrEqual(1);
    expect(off(its.at.slice(1, -1), at)).toBeLessThan(0.03);
  });
  it('are not marked before the music begins, nor after it', () => {
    const at = evenly(120, 8, 24);
    const its = found(played({ at, bar: 0 }, 34, HERTZ))!;
    expect(its.at[0]).toBeGreaterThan(7.9);
    expect(its.at.at(-1)).toBeLessThan(24.6);
  });
  it('are the same whatever parts it is gone through in', () => {
    const sound = played({ at: evenly(100, 0.1, 29), bar: 0 }, 30, HERTZ);
    expect(found(sound, 10)).toEqual(found(sound, 30));
  });
});

describe('no beat', () => {
  const random = randomFrom(11);
  const made = (value: (i: number) => number, lasts = 30) => Float32Array.from({ length: lasts * HERTZ }, (_, i) => value(i)); // prettier-ignore
  it('is in silence, a hum or noise, nor in nothing', () => {
    expect(found(made(() => 0))).toBeUndefined();
    expect(found(made((i) => 0.3 * Math.sin(i / 20)))).toBeUndefined();
    expect(found(made(() => random() - 0.5))).toBeUndefined();
    expect(found(new Float32Array(0))).toBeUndefined();
  });
  it('is in knocks that come anyhow, or too few to be music', () => {
    for (let k = 0; k < 4; k++) {
      const at = [0.2];
      while (at.at(-1)! < 29) at.push(at.at(-1)! + 0.1 - Math.log(1 - random()) * 0.4);
      expect(found(played({ at, bar: 0 }, 30, HERTZ))).toBeUndefined();
    }
    expect(found(played({ at: evenly(120, 0.2, 2.5), bar: 0 }, 3, HERTZ))).toBeUndefined();
  });
});
