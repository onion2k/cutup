/** Silences found in what is loud and quiet where it is said here, and cut out, by numbers worked out by hand. */
import { describe, expect, it } from 'vitest';
import {
  add,
  addLayer,
  addMedia,
  change,
  findItem,
  idOf,
  setJoin,
  setSpeed,
  trimEnd,
  trimStart,
} from '../src/core/edits';
import { cutAll, cutAway, cuttable, silencesIn, spokenIn, withPair, type Span } from '../src/core/silences';
import { addSound, setFades, setUnder, soundApart } from '../src/core/tools';
import type { Project } from '../src/core/project';
import { addShot } from '../src/core/script';
import { film, itemsOf, lineUp } from '../src/core/shots';
import { sourceAt } from './rules';
import { files, line, PICTURES, SOUNDS } from './scene';

const { project, song, long, image } = files();
const its = (project: Project, id: string) => findItem(project, id)!.item;
/** How loud a file is at each frame: as loud as `at` says from each on, up to the next. */
const loud = (length: number, at: Record<number, number>) => {
  let now = 0;
  return Array.from({ length }, (_, i) => (now = at[i] ?? now));
};
const spans = (all: readonly Span[]) => all.map(({ from, to }) => `${from}-${to}`).join(' ');
const HUSH = { level: 0.1, least: 15, spare: 4 };
const shot = trimEnd(add(project, PICTURES, { media: long }), `n${project.made + 1}`, 200);
const id = idOf(shot);
/** Quiet up to 20, from 50 for 30, from 100 for 14, and from 180 on. */
const TALK = loud(300, { 20: 0.5, 50: 0.01, 80: 0.4, 100: 0, 114: 0.5, 180: 0.04 });

describe('finding', () => {
  it('has each that is long enough, less a little beside what is said', () => {
    expect(spans(silencesIn(its(shot, id), TALK, HUSH))).toBe('0-16 54-76 184-200');
    expect(spans(silencesIn(its(shot, id), TALK, { ...HUSH, least: 14, spare: 0 }))).toBe('0-20 50-80 100-114 180-200');
    // As loud as a tenth is no silence, and a spare that is all of one leaves none.
    expect(spans(silencesIn(its(shot, id), TALK, { ...HUSH, level: 0.08 }))).toBe('0-16 54-76');
    expect(spans(silencesIn(its(shot, id), TALK, { ...HUSH, spare: 15 }))).toBe('0-5 195-200');
  });
  it('goes by how loud it usually is, whatever that is, and by no knock', () => {
    const quiet = TALK.map((value) => value / 40);
    expect(silencesIn(its(shot, id), quiet, HUSH)).toEqual(silencesIn(its(shot, id), TALK, HUSH));
    const knock = TALK.map((value, i) => (i === 60 ? 1 : value));
    expect(spans(silencesIn(its(shot, id), knock, HUSH))).toBe('0-16 65-76 184-200');
    expect(silencesIn(its(shot, id), loud(300, {}), HUSH)).toEqual([]);
    expect(silencesIn(its(shot, id), [], HUSH)).toEqual([]);
  });
  it('is by the frames of the item, from where it begins in its file and at any speed', () => {
    expect(spans(silencesIn(its(trimStart(shot, id, 40), id), TALK, HUSH))).toBe('14-36 144-160');
    const fast = its(setSpeed(shot, id, 200), id);
    expect(fast.lasts).toBe(100);
    expect(spans(silencesIn(fast, TALK, { ...HUSH, least: 15, spare: 1 }))).toBe('26-39');
    expect(spans(silencesIn(its(setSpeed(shot, id, 50), id), TALK, HUSH))).toBe('0-36 104-156 204-224 364-400');
    const still = add(project, PICTURES, { media: image });
    expect(silencesIn(its(still, idOf(still)), TALK, HUSH)).toEqual([]);
  });
});

describe('cutting', () => {
  const SPANS = [{ from: 0, to: 16 }, { from: 54, to: 76 }, { from: 184, to: 200 }]; // prettier-ignore
  it('leaves the rest one after another, each frame as it was, with what follows brought up to it', () => {
    const all = add(add(shot, PICTURES, { media: image }), SOUNDS, { media: song }, 190);
    const apart = setJoin(all, findItem(all, id)!.items[1]!.id, 0);
    const next = cutAway(apart, [id], SPANS);
    expect([line(apart), line(next)]).toEqual(['0-200 200-320', '0-38 38-146 146-266']);
    // On other layers all stays where it is.
    expect(line(next, SOUNDS)).toBe(line(apart, SOUNDS));
    const { items } = findItem(next, id)!;
    expect(items[0]!.id).toBe(id);
    expect([0, 37].map((at) => sourceAt(items[0]!, at))).toEqual([16, 53].map((at) => sourceAt(its(shot, id), at)));
    expect([38, 145].map((at) => sourceAt(items[1]!, at))).toEqual([76, 183].map((at) => sourceAt(its(shot, id), at)));
  });
  it('leaves alone what becomes another, or comes of one', () => {
    let two = add(shot, PICTURES, { media: long });
    two = setJoin(two, idOf(two), 30);
    expect(line(two)).toBe('0-200 170-470');
    expect(spans(cuttable(two, [id], SPANS))).toBe('0-16 54-76');
    const next = cutAway(two, [idOf(two)], [{ from: 10, to: 40 }, { from: 290, to: 300 }]); // prettier-ignore
    expect(line(next)).toBe('0-200 170-200 200-450');
    expect(findItem(next, idOf(two))!.item.transition).toEqual(findItem(two, idOf(two))!.item.transition);
  });
  it('takes the picture along where its sound is on a layer of its own', () => {
    const apart = soundApart(setFades(shot, id, { in: 30, out: 9 }), id);
    const pair = withPair(apart, idOf(apart));
    expect(pair).toEqual([idOf(apart), id]);
    const next = cutAway(apart, pair, SPANS);
    expect([line(next), line(next, SOUNDS)]).toEqual(['0-38 38-146', '0-38 38-146']);
    const sounds = next.layers[0]!.items;
    expect(sounds.map(({ fades }) => fades)).toEqual([{ in: 30, out: 0, gone: 16 }, undefined]);
    expect(withPair(shot, id)).toEqual([id]);
    expect(withPair(change(apart, id, { x: 0 }), id)).toHaveLength(2);
    expect(withPair(trimEnd(apart, id, 100), id)).toEqual([id]);
  });
  it('is not done where nothing would be cut, or left', () => {
    for (const none of [
      [],
      [{ from: 0, to: 200 }],
      [{ from: 9, to: 9 }],
      [
        { from: 90, to: 95 },
        { from: 5, to: 9 },
      ],
    ])
      expect(cutAway(shot, [id], none)).toBe(shot);
    expect(cutAway(shot, [], SPANS)).toBe(shot);
    expect(cutAway(shot, [id, id], SPANS)).toBe(shot);
    // More pieces than a layer can have.
    const music = add(project, SOUNDS, { media: song });
    const every = Array.from({ length: 359 }, (_, i) => ({ from: i * 5 + 1, to: i * 5 + 2 }));
    expect(cutAway(music, [idOf(music)], every)).toBe(music);
    expect(findItem(cutAway(music, [idOf(music)], every.slice(60)), idOf(music))!.items).toHaveLength(300);
  });
});

describe('cutting all of them', () => {
  const cut = (from: number, to: number) => [{ from, to }];
  it('is of what is said, and of no music or anything that is turned off', () => {
    const [a, b] = [shot, add(shot, PICTURES, { media: long })];
    expect(spokenIn(a).map((one) => one.id)).toEqual([id]);
    expect(spokenIn(addSound(b, song)).map((one) => one.id)).toEqual([id, idOf(b)]);
    expect(spokenIn(change(b, id, { volume: 0 })).map((one) => one.id)).toEqual([idOf(b)]);
    // By the sound that was taken off it, and not by it as well.
    expect(spokenIn(soundApart(shot, id)).map((one) => one.id)).toEqual([idOf(soundApart(shot, id))]);
    // What lies on the layer that goes quieter is not what that makes way for, whatever file it is of.
    expect(spokenIn(setUnder(soundApart(shot, id), SOUNDS, 0.25))).toEqual([]);
  });
  it('takes what lies over the clips along, and leaves nothing over another that was not', () => {
    const two = add(shot, PICTURES, { media: long }, 200);
    const over = addLayer(two, 'picture');
    let more = add(over, idOf(over), { text: '', style: 'strip' }, 60);
    more = add(more, idOf(over), { text: '', style: 'strip' }, 250);
    expect(line(more, idOf(over))).toBe('60-180 250-370');
    const next = cutAll(more, new Map([[id, cut(100, 150)], [idOf(two), cut(10, 30)]])); // prettier-ignore
    // 50 are gone from the first and 20 from the second, both before 250.
    expect(line(next)).toBe('0-100 100-150 150-160 160-430');
    expect(line(next, idOf(over))).toBe('60-180 180-300');
    expect(cutAll(more, new Map([[id, []]]))).toBe(more);
  });
  it('has a video that was lined up by its script be so after it', () => {
    let script = project;
    for (const says of ['One.', 'Two.']) script = addShot(script, { says });
    const [one, two] = script.script!.map((its) => its.id) as [string, string];
    const other = addMedia(script, { kind: 'video', name: 'b', lasts: 30_000, width: 9, height: 9, heard: true });
    const filmed = film(film(other, one, long), two, idOf(other));
    expect(line(filmed)).toBe('0-75 63-363 363-663 651-771');
    const [a, b] = [one, two].map((shot) => itemsOf(filmed, shot)[0]!.id) as [string, string];
    const next = cutAll(filmed, new Map([[a, cut(100, 150)], [b, cut(20, 60)]])); // prettier-ignore
    expect(line(next)).toBe('0-75 63-163 163-313 313-333 333-573 561-681');
    expect(lineUp(next)).toBe(next);
  });
});
