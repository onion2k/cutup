/** Where made music changes, held to where its parts were put, and that what only goes on has no change. */
import { describe, expect, it } from 'vitest';
import { beatsOf } from '../src/core/beats';
import { turnsOf } from '../src/core/turns';
import { arranged, evenly, heard, HERTZ, played, type Part } from './beating';
import { randomFrom } from './random';

describe('where music changes', () => {
  /** Those worth a mark. */
  const turned = (sound: Float32Array, part?: number) => {
    const all = heard(sound, part);
    return turnsOf(all, beatsOf(all)).filter(({ size }) => size >= 1);
  };
  const ats = (sound: Float32Array) => turned(sound).map(({ at }) => at);
  /** As many, in order, and none of them a frame off. */
  const holds = (found: readonly number[], real: readonly number[]) => {
    expect(found.map((one) => Math.round(one))).toEqual(real.map((one) => Math.round(one)));
    found.forEach((one, i) => expect(Math.abs(one - real[i]!)).toBeLessThan(1 / 30));
  };
  const piece = (...parts: Part[]) => arranged(parts, 48, HERTZ);

  it('is where drums come in, where a bass does, and where both are gone', () => {
    const all = piece(
      { from: 0, has: ['chords'] },
      { from: 12, has: ['chords', 'drums'] },
      { from: 24, has: ['chords', 'drums', 'bass'] },
      { from: 36, has: ['chords'] },
    );
    holds(ats(all), [12, 24, 36]);
  });
  it('is where it breaks off and comes back', () => {
    const all = piece({ from: 0, has: ['chords', 'drums'] }, { from: 20, has: ['chords'] }, { from: 24, has: ['chords', 'drums'] }); // prettier-ignore
    holds(ats(all), [20, 24]);
  });
  it('is where a cymbal is struck, in what goes on as it did', () => {
    holds(ats(piece({ from: 0, has: ['chords', 'drums'] }, { from: 16, has: ['chords', 'drums', 'crash'] })), [16]);
  });
  it('is in music of no beat too', () => {
    /** One low note that is held, and a higher one beside it from 20 s on. */
    const held = Float32Array.from({ length: 48 * HERTZ }, (_, i) => 0.2 * Math.sin((2 * Math.PI * 110 * i) / HERTZ) + (i < 20 * HERTZ ? 0 : 0.2 * Math.sin((2 * Math.PI * 880 * i) / HERTZ))); // prettier-ignore
    expect(beatsOf(heard(held))).toBeUndefined();
    const all = ats(held);
    expect(all).toHaveLength(1);
    expect(Math.abs(all[0]! - 20)).toBeLessThan(0.1);
  });
  it('is nowhere in what only goes on, however its chords go round', () => {
    expect(ats(piece({ from: 0, has: ['chords', 'drums', 'bass'] }))).toEqual([]);
    expect(ats(piece({ from: 0, has: ['chords'] }))).toEqual([]);
    expect(ats(played({ at: evenly(100, 0.1, 47), bar: 0 }, 48, HERTZ))).toEqual([]);
  });
  it('is nowhere in silence, a hum, noise, or next to nothing', () => {
    const random = randomFrom(4);
    for (const how of [() => 0, (i: number) => 0.3 * Math.sin(i / 20), () => random() - 0.5]) {
      expect(ats(Float32Array.from({ length: 30 * HERTZ }, (_, i) => how(i)))).toEqual([]);
    }
    expect(ats(new Float32Array(0))).toEqual([]);
    expect(ats(piece({ from: 0, has: ['chords'] }, { from: 2, has: ['drums'] }).slice(0, 4 * HERTZ))).toEqual([]);
  });
  it('is the same however loud it is, and whatever parts it is gone through in', () => {
    const all = piece({ from: 0, has: ['chords'] }, { from: 12, has: ['chords', 'drums'] });
    expect(turned(all, 10)).toEqual(turned(all, 48));
    holds(ats(all.map((value) => value * 0.05)), [12]);
  });
});
