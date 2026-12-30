/** Fades, a sound taken off its picture and punching in, by numbers worked out by hand. */
import { describe, expect, it } from 'vitest';
import { heardIn } from '../src/core/at';
import { add, addLayer, change, findItem, idOf, setJoin, setSpeed, split, trimEnd, trimStart } from '../src/core/edits';
import { mixing, type Sound } from '../src/core/mix';
import { lengthOf, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { punch, setFades, soundApart } from '../src/core/tools';
import { files, line, PICTURES, SOUNDS } from './scene';

const { project, song, long, short, image } = files();
const its = (project: Project, id: string) => findItem(project, id)!.item;
/** The left side of all that is heard, where each file is as loud all through as it says here. */
function mixed(project: Project, loud: Record<string, number>, seconds = 20): Float32Array {
  const sounds = Object.entries(loud).map(([id, value]): [string, Sound] => {
    const left = new Float32Array(seconds * 48000).fill(value);
    return [id, { left, right: left, from: 0, ends: 60 * 48000 }];
  });
  const all = mixing(lengthOf(project), heardIn(project), new Map(sounds));
  for (;;) {
    const { done, value } = all.next();
    if (done) return value.left;
  }
}
const frame = (left: Float32Array, at: number) => left[at * 1600]!;
/** Which moment first differs, as to print both of them takes minutes. */
const differs = (a: Float32Array, b: Float32Array, by = 0) => (a.length === b.length ? a.findIndex((value, i) => Math.abs(value - b[i]!) > by) : -2); // prettier-ignore

const one = trimEnd(add(project, SOUNDS, { media: song }), `n${project.made + 1}`, 100);
const id = idOf(one);

describe('fades', () => {
  const faded = setFades(one, id, { in: 30, out: 60 });
  it('come from nothing and go to nothing, over as many frames as is said', () => {
    const left = mixed(faded, { [song]: 0.5 });
    // A third of the way in it is the sine of 30 degrees.
    for (const [at, loud] of [[0, 0], [10, 0.25], [30, 0.5], [39, 0.5], [80, 0.25]] as const) expect(frame(left, at)).toBeCloseTo(loud, 5); // prettier-ignore
    expect(left.at(-1)).toBeLessThan(0.001);
    // More than there is of it: it has come no farther when it goes.
    expect(frame(mixed(setFades(one, id, { in: 300 }), { [song]: 0.5 }), 50)).toBeCloseTo(0.5 * Math.sin(Math.PI / 12), 5); // prettier-ignore
  });
  it('are not heard to be cut in two, in either of them or between', () => {
    for (const from of [faded, setFades(faded, id, { in: 90 }), setSpeed(faded, id, 80)])
      for (const at of [1, 12, 35, 62, 90]) {
        const cut = split(from, id, at);
        expect(cut).not.toBe(from);
        expect(differs(mixed(from, { [song]: 0.5 }), mixed(cut, { [song]: 0.5 })), `${at}`).toBe(-1);
        const again = split(cut, id, Math.max(1, at - 5));
        expect(differs(mixed(from, { [song]: 0.5 }), mixed(again, { [song]: 0.5 })), `${at}`).toBe(-1);
      }
    const cut = split(faded, id, 12);
    expect([its(cut, id).fades, its(cut, idOf(cut)).fades]).toEqual([{ in: 30, out: 0 }, { in: 30, out: 60, gone: 12 }]); // prettier-ignore
    // Drawn out or set again it is a fade of its own, and cut off in the middle it makes no click.
    expect(its(setFades(cut, idOf(cut), { in: 9 }), idOf(cut)).fades).toEqual({ in: 9, out: 60 });
    const apart = change(cut, id, { volume: 0 });
    expect(frame(mixed(apart, { [song]: 0.5 }), 12)).toBe(0);
  });
  it('give way to a crossfade that takes longer', () => {
    const both = add(one, SOUNDS, { media: long });
    const joined = setJoin(both, idOf(both), 20);
    const loud = (project: Project) => frame(mixed(project, { [long]: 0.5 }), 90);
    expect(loud(joined)).toBeCloseTo(0.5 * Math.sin(Math.PI / 4), 5);
    expect(loud(setFades(joined, idOf(both), { in: 5 }))).toBe(loud(joined));
    expect(loud(setFades(joined, idOf(both), { in: 60 }))).toBeCloseTo(0.5 * Math.sin(Math.PI / 12), 5);
  });
  it('are kept, and only where they say something', () => {
    expect('fades' in its(setFades(faded, id, { in: 0, out: 0 }), id)).toBe(false);
    expect(setFades(faded, id, { in: 30 })).toBe(faded);
    expect(setFades(one, id, { in: 0 })).toBe(one);
    expect(setFades(one, id, { in: NaN })).toBe(one);
    const still = add(project, PICTURES, { media: image });
    expect(setFades(still, idOf(still), { in: 9 })).toBe(still);
    const read = (fades: unknown) => {
      const text = JSON.parse(writeProject(faded)) as Project;
      Object.assign(text.layers[0]!.items[0]!, { fades });
      const all = readProject(text);
      return 'project' in all ? [its(all.project, id).fades, all.problems.length] : [];
    };
    expect(read({ in: 30, out: 60, gone: 3 })).toEqual([{ in: 30, out: 60, gone: 3 }, 0]);
    for (const none of [
      undefined,
      null,
      'x',
      [],
      {},
      { in: -1 },
      { in: 1.5, out: 1e9 },
      { in: 5, gone: 5 },
      { gone: 3 },
    ])
      expect(read(none), JSON.stringify(none)).toEqual([undefined, 0]);
  });
});

describe('a sound taken off its picture', () => {
  it('goes on just as it was, where one shot becomes another too', () => {
    let all = trimEnd(add(project, PICTURES, { media: long }), `n${project.made + 1}`, 100);
    const a = idOf(all);
    all = add(all, PICTURES, { media: long });
    const b = idOf(all);
    all = change(setJoin(all, b, 20), a, { volume: 0.4 });
    const was = mixed(all, { [long]: 0.5 });
    const first = soundApart(all, a);
    expect([line(first), line(first, SOUNDS)]).toEqual([line(all), '0-100']);
    expect(its(first, a).volume).toBe(0);
    expect(its(first, idOf(first))).toMatchObject({ volume: 0.4, fades: { in: 0, out: 20 }, what: { kind: 'sound', from: 0 } }); // prettier-ignore
    expect(differs(was, mixed(first, { [long]: 0.5 }), 1e-6)).toBe(-1);
    const second = soundApart(first, b);
    expect(line(second, SOUNDS)).toBe(line(all));
    expect(differs(was, mixed(second, { [long]: 0.5 }), 1e-6)).toBe(-1);
    // It has none left to take.
    expect(soundApart(second, a)).toBe(second);
  });
  it('goes on a layer where nothing else is heard then, or a new one, and not at all where there can be no more', () => {
    const music = add(add(project, SOUNDS, { media: song }), PICTURES, { media: long });
    const next = soundApart(music, idOf(music));
    expect(next.layers.map(({ kind, items }) => [kind, items.length])).toEqual([['sound', 1], ['picture', 1], ['sound', 1]]); // prettier-ignore
    const two = addLayer(music, 'sound');
    const full = add(two, idOf(two), { media: song }, 200);
    expect(soundApart(full, idOf(music))).toBe(full);
    const mute = add(project, PICTURES, { media: short });
    expect(soundApart(mute, idOf(mute))).toBe(mute);
    expect(soundApart(one, id)).toBe(one);
  });
});

describe('punching in', () => {
  const shot = add(project, PICTURES, { media: long });
  const id = idOf(shot);
  it('cuts, and has what follows be larger about the same middle', () => {
    const placed = change(shot, id, { x: 0.3, size: 0.5 });
    const next = punch(placed, id, 40);
    expect(line(next)).toBe('0-40 40-300');
    expect(its(next, id).place).toEqual(its(placed, id).place);
    expect(its(next, idOf(next)).place).toEqual({ x: 0.3, y: 0.5, size: 0.6, turn: 0 });
    const out = punch(next, idOf(next), 90, 1 / 1.2);
    expect([line(out), its(out, idOf(out)).place.size]).toEqual(['0-40 40-90 90-300', 0.5]);
  });
  it('is of all of it at its first frame, and goes with what varies', () => {
    const next = punch(change(shot, id, { size: [{ at: 0, value: 1, ease: 'soft' }, { at: 9, value: 2, ease: 'hold' }] }), id, 0); // prettier-ignore
    expect([line(next), its(next, id).place.size]).toEqual(['0-300', [{ at: 0, value: 1.2, ease: 'soft' }, { at: 9, value: 2.4, ease: 'hold' }]]); // prettier-ignore
  });
  it('is not done off the item, in a transition, of a sound, or past how large it can be', () => {
    expect(punch(shot, id, 300)).toBe(shot);
    expect(punch(one, idOf(one), 40)).toBe(one);
    const two = add(shot, PICTURES, { media: image });
    expect(line(two)).toBe('0-300 270-390');
    expect(punch(two, id, 280)).toBe(two);
    const large = change(shot, id, { size: 10 });
    expect(punch(large, id, 40)).toBe(large);
    expect(trimStart(shot, id, 5)).not.toBe(shot);
  });
});
