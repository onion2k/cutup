/** The sound, by samples whose value says where in the file they are from, and by tones. */
import { expect, it } from 'vitest';
import { heardIn } from '../src/core/at';
import { add, change, idOf, move, setJoin, setSpeed, split, trimEnd, trimStart } from '../src/core/edits';
import { mixing, type Sound, type Stereo } from '../src/core/mix';
import { lengthOf, type Project } from '../src/core/project';
import { files, SOUNDS } from './scene';

const { project, song, long } = files();
/** Three seconds of a file of a minute, or all of one that ends there. */
function sound(value: (moment: number) => number, seconds = 3, ends = 60): Sound {
  const left = Float32Array.from({ length: seconds * 48000 }, (_, i) => value(i));
  return { left, right: left.map((one) => -one), from: 0, ends: ends * 48000 };
}
function mixed(project: Project, sounds: Record<string, Sound>): Stereo {
  const all = mixing(lengthOf(project), heardIn(project), new Map(Object.entries(sounds)));
  for (;;) {
    const { done, value } = all.next();
    if (done) return value;
  }
}
const one = trimEnd(add(project, SOUNDS, { media: song }), 'n7', 60);
const id = idOf(one);
/** Goes up by a hundred-thousandth at each moment. */
const count = sound((i) => i / 1e5 / 2);

it('is what the file has, from where the item begins in it, and quiet where nothing is', () => {
  const { left, right } = mixed(move(trimStart(one, id, 15), id, 30), { [song]: count });
  expect(left).toHaveLength(75 * 1600);
  expect(left.slice(0, 48000).every((value) => value === 0)).toBe(true);
  for (const on of [500, 1600, 40_000]) {
    expect(left[48000 + on]).toBeCloseTo((24000 + on) / 2e5, 6);
    expect(right[48000 + on]).toBe(-left[48000 + on]!);
  }
  expect(mixed(one, {}).left.every((value) => value === 0)).toBe(true);
});

it('begins and ends with no click, and is not heard to be cut in two', () => {
  const flat = sound(() => 0.5);
  const whole = mixed(one, { [song]: flat });
  expect([whole.left[0], whole.left[240], whole.left[480]]).toEqual([0, 0.25, 0.5]);
  expect(whole.left.at(-1)).toBeLessThan(0.002);
  const faded = change(one, id, { volume: [{ at: 0, value: 0.2, ease: 'soft' }, { at: 50, value: 1, ease: 'straight' }] }); // prettier-ignore
  for (const project of [one, faded, setSpeed(faded, id, 80)]) {
    const cut = split(project, id, 31);
    expect(cut).not.toBe(project);
    const [was, is] = [project, cut].map((one) => mixed(one, { [song]: count }).left);
    // Which moment differs, and not all of both, which takes minutes to print.
    expect([is!.length, is!.findIndex((value, i) => value !== was![i])]).toEqual([was!.length, -1]);
  }
  // One that is louder than the other is a cut again, or the jump would be heard.
  const cut = split(one, id, 30);
  expect(mixed(change(cut, idOf(cut), { volume: 0.5 }), { [song]: flat }).left[48000]).toBe(0);
});

it('crosses with both together as loud as one alone', () => {
  const both = add(one, SOUNDS, { media: long });
  const joined = setJoin(both, idOf(both), 20);
  const [first, second] = [{ [song]: sound(() => 0.5) }, { [long]: sound(() => 0.5) }];
  const [out, into] = [mixed(joined, first), mixed(joined, second)];
  for (let i = 40 * 1600; i < 60 * 1600; i += 700) expect(Math.hypot(out.left[i]!, into.left[i]!)).toBeCloseTo(0.5, 5);
  expect(out.left[41 * 1600]).toBeGreaterThan(0.49);
  expect(into.left[41 * 1600]).toBeLessThan(0.05);
  expect(out.left[59 * 1600]).toBeLessThan(0.05);
});

it('is as loud as is said, going evenly from frame to frame, and all turned down where it would be too loud', () => {
  const volume = [{ at: 0, value: 1, ease: 'straight' }, { at: 40, value: 0, ease: 'hold' }] as const; // prettier-ignore
  const { left } = mixed(change(one, id, { volume }), { [song]: sound(() => 0.8) });
  for (const frame of [10, 10.5, 20, 33.25]) expect(left[frame * 1600]).toBeCloseTo(0.8 * (1 - frame / 40), 5);
  const loud = mixed(change(one, id, { volume: [{ ...volume[0], value: 2 }, volume[1]] }), {
    [song]: sound(() => 0.8),
  });
  expect(Math.max(...loud.left.slice(0, 48000))).toBeCloseTo(0.95, 5);
  expect(loud.left[20 * 1600]! / loud.left[10 * 1600]!).toBeCloseTo(2 / 3, 4);
});

it('is higher where it is faster, lower where it is slower, and what is too high to be held is left out', () => {
  const tone = (hertz: number) => sound((i) => 0.5 * Math.sin((2 * Math.PI * hertz * i) / 48000));
  for (const speed of [25, 80, 150, 400]) {
    const { left } = mixed(setSpeed(one, id, speed), { [song]: tone(1000) });
    let off = 0;
    for (let i = 4000; i < 16_000; i++)
      off = Math.max(off, Math.abs(left[i]! - 0.5 * Math.sin((2 * Math.PI * 1000 * i * speed) / 100 / 48000)));
    expect(off, `${speed}`).toBeLessThan(0.002);
  }
  const high = mixed(setSpeed(one, id, 400), { [song]: tone(9000) });
  expect(Math.max(...high.left.slice(4000, 16_000).map(Math.abs))).toBeLessThan(0.002);
});

it('ends where the sound of its file does, with no click', () => {
  const { left } = mixed(one, { [song]: sound(() => 0.5, 1, 1) });
  expect([left[47_000], left[48_000], left[60_000]]).toEqual([0.5, 0, 0]);
  expect(left[47_999]).toBeLessThan(0.002);
});
