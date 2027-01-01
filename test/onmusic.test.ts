/** The cuts of a video moved to where its music changes: which go where, by frames worked out by hand, and which stay and why. */
import { describe, expect, it } from 'vitest';
import { seenAt } from '../src/core/at';
import { add, addLayer, addMedia, change, findItem, idOf, move, setJoin, split, trimEnd, trimStart } from '../src/core/edits'; // prettier-ignore
import { putHeard } from '../src/core/onbeat';
import { cutAt, fittedSaid, fitToMusic, turnsIn, USUAL_WISH } from '../src/core/onmusic';
import type { Item, Project } from '../src/core/project';
import { frozen } from './rules';
import { laid, line, PICTURES, SOUNDS } from './scene';

const its = (project: Project, id: string): Item => findItem(project, id)!.item;
/** With a song from the start that changes at these frames of the video. */
function sung(project: Project, ...frames: number[]): Project {
  const song = project.media.find(({ kind }) => kind === 'sound')!.id;
  const with_ = add(project, SOUNDS, { media: song }, 0);
  const turns = { at: frames.map((at) => at * 100), size: frames.map(() => 200), marked: frames.length };
  return frozen(putHeard(with_, new Map([[song, { beats: { at: [], bar: 0 }, turns }]])));
}
const fit = (project: Project, more: Partial<typeof USUAL_WISH> = {}) => fitToMusic(project, { ...USUAL_WISH, ...more }); // prettier-ignore
/** Two parts of a video of ten seconds with no sound, one after another, each from so far in it and for so long. */
function clips(...parts: readonly (readonly [from: number, lasts: number])[]) {
  let { project } = laid();
  project = addMedia(project, { kind: 'video', name: 'quiet', lasts: 30_000, width: 1920, height: 1080, heard: false });
  const media = idOf(project);
  const ids = parts.map(([from, lasts]) => {
    project = add(project, PICTURES, { media });
    const id = idOf(project);
    project = setJoin(project, id, 0);
    project = trimEnd(trimStart(project, id, its(project, id).at + from), id, its(project, id).at + from + lasts);
    // The first is from the start, and each other right after the one before.
    project = its(project, id).at === from ? move(project, id, 0) : setJoin(project, id, 0);
    return id;
  });
  return { project, ids, media };
}

const secondsAt = (project: Project, frame: number) => (seenAt(project, frame)[0] as unknown as { one: { seconds: number } }).one.seconds; // prettier-ignore

describe('a cut goes to the nearest change', () => {
  it('with the video as long as it was, and the others where they were', () => {
    const { project } = laid([0, 100], [100, 200], [200, 300]);
    const fitted = fit(sung(project, 110, 290));
    expect(line(fitted.project)).toBe('0-110 110-200 200-300');
    expect(fitted).toMatchObject({ moved: 1, farthest: 10, slower: 0, on: 0, cuts: 2, heard: 0, tight: 0, turns: 2 });
    // The end of the video is no cut, and the other cut is 90 frames from a change.
    expect(fittedSaid(fitted).slice(0, 2)).toEqual(['1 cut goes to a change in the music, by 0.3 s.', '1 cut has no change near enough.']); // prettier-ignore
  });
  it('by its middle, where one takes a while to become the next', () => {
    const { project } = laid([0, 100], [80, 200]);
    const { project: next } = fit(sung(project, 60));
    expect(line(next)).toBe('0-70 50-200');
    expect(cutAt(next.layers.find(({ id }) => id === PICTURES)!.items, 1)).toBe(60);
  });
  it('no farther than is wanted', () => {
    const { project } = laid([0, 100], [100, 200]);
    expect(fit(sung(project, 161)).moved).toBe(0);
    expect(fit(sung(project, 160), { reach: 60 }).moved).toBe(0);
    expect(line(fit(sung(project, 150)).project)).toBe('0-150 150-200');
    expect(fit(sung(project, 150), { reach: 49 }).moved).toBe(0);
  });
  it('and as many do as can, rather than the nearest alone', () => {
    // Both are nearest to 150. The first can go to 110 instead.
    const { project } = laid([0, 135], [135, 170], [170, 300]);
    expect(line(fit(sung(project, 110, 150)).project)).toBe('0-110 110-150 150-300');
  });
  it('but one that is on a change stays there, and with nothing to do it is the same project', () => {
    const { project } = laid([0, 100], [100, 200]);
    const on = sung(project, 100, 110);
    expect(fit(on)).toMatchObject({ project: on, moved: 0, on: 1 });
    expect(fit(on).project).toBe(on);
    expect(fittedSaid(fit(on))).toEqual(['Every cut is on a change already.']);
    const none = sung(project);
    expect(fittedSaid(fit(none))).toEqual(['No change is marked in the music.']);
    expect(fittedSaid(fit(sung(laid([0, 100]).project, 50)))[0]).toMatch('no cuts yet');
  });
  it('and not over a gap, which is no cut', () => {
    expect(fit(sung(laid([0, 100], [120, 200]).project, 110))).toMatchObject({ moved: 0, cuts: 0 });
  });
  it('by music alone that is heard', () => {
    const { project } = laid([0, 100], [100, 200]);
    const next = sung(project, 110);
    const song = next.layers.find(({ id }) => id === SOUNDS)!.items[0]!.id;
    expect(turnsIn(next)).toEqual([110]);
    expect(turnsIn(change(next, song, { volume: 0 }))).toEqual([]);
  });
});

describe('a shot', () => {
  it('is never there for less than a second by itself, or than half of what it was', () => {
    const { project } = laid([0, 100], [100, 140], [140, 300]);
    expect(line(fit(sung(project, 110)).project)).toBe('0-110 110-140 140-300');
    // Of this one 25 would be left, and no cut after it could make way.
    const tight = fit(sung(laid([0, 200], [200, 240]).project, 215));
    expect(tight).toMatchObject({ moved: 0, tight: 1 });
    expect(fittedSaid(tight)).toEqual(['No cut can be moved to a change like this.', '1 cut stays, as a shot would be too short or has no more to show.']); // prettier-ignore
    const long = laid([0, 100], [100, 200], [200, 300]).project;
    expect(line(fit(sung(long, 150)).project)).toMatch(/^0-(150 150-200 200|100 100-150 150)-300$/);
    expect(fit(sung(long, 151, 1000), { reach: 51 }).moved).toBe(1);
    expect(fit(sung(laid([0, 200], [200, 300]).project, 251)).moved).toBe(0);
  });
  it('has the cut after it make way where it would be too short, by as little as does', () => {
    // At 111 there would be 29 of it left. The cut after it goes in steps of a sixth of the reach.
    const fitted = fit(sung(laid([0, 100], [100, 140], [140, 300]).project, 111));
    expect(line(fitted.project)).toBe('0-111 111-150 150-300');
    expect(fitted).toMatchObject({ moved: 1, gave: 1, farthest: 11, tight: 0 });
    expect(fittedSaid(fitted)[1]).toBe('1 other cut moves too, to leave room for it.');
  });
  it('that is a card stays for long enough to be read', () => {
    const { project } = laid([120, 300]);
    const titled = (text: string) => sung(add(project, PICTURES, { text, style: 'title' }, 0), 90);
    expect(line(fit(titled('Two words')).project)).toBe('0-90 90-300');
    // Ten words take 95 frames.
    expect(fit(titled('a b c d e f g h i j'))).toMatchObject({ moved: 0, tight: 1 });
  });
  it('shows more of its file where there is more, and at each frame what it did', () => {
    const { project, ids } = clips([0, 100], [150, 100]);
    const now = sung(project, 80);
    const { project: next, slower } = fit(now);
    expect([line(next), slower]).toEqual(['0-80 80-200', 0]);
    expect(its(next, ids[1]!).what).toMatchObject({ from: 13_000, speed: 100 });
    for (const frame of [0, 79, 100, 199]) expect(secondsAt(next, frame)).toBe(secondsAt(now, frame));
  });
  it('goes slower where there is no more of it, and not by more than a quarter', () => {
    const { project, ids } = clips([0, 300], [0, 300]);
    const later = fit(sung(project, 330));
    expect(line(later.project)).toBe('0-330 330-600');
    expect(its(later.project, ids[0]!).what).toMatchObject({ from: 0, speed: 90 });
    expect(its(later.project, ids[1]!).what).toMatchObject({ from: 3000, speed: 100 });
    expect(fittedSaid(later)[1]).toBe('1 clip goes slower, at 90% of the speed, as there is no more to show.');
    const sooner = fit(sung(project, 270));
    expect(line(sooner.project)).toBe('0-270 270-600');
    expect(its(sooner.project, ids[1]!).what).toMatchObject({ from: 0, speed: 90 });
    expect(its(fit(sung(project, 400), { reach: 150 }).project, ids[0]!).what).toMatchObject({ speed: 75 });
    // Of the 40 frames that are wanted there are 30 before it, and all 300 are seen in 310.
    const some = clips([0, 100], [30, 270]);
    const all = fit(sung(some.project, 60));
    expect(line(all.project)).toBe('0-60 60-370');
    expect(its(all.project, some.ids[1]!).what).toMatchObject({ from: 0, speed: 96 });
    expect(fit(sung(project, 401), { reach: 150 })).toMatchObject({ moved: 0, tight: 1 });
  });
  it('does not go slower where its sound is on a layer of its own', () => {
    const { project, media } = clips([0, 300], [0, 300]);
    const heard = { ...project, media: project.media.map((one) => (one.id === media ? { ...one, heard: true } : one)) };
    const quiet = { ...heard, layers: heard.layers.map((one) => ({ ...one, items: one.items.map((item) => ({ ...item, volume: 0 })) })) }; // prettier-ignore
    expect(fit(sung(quiet, 330)).moved).toBe(1);
    const two = addLayer(quiet, 'sound');
    expect(fit(sung(add(two, idOf(two), { media }, 0), 330))).toMatchObject({ moved: 0, tight: 1 });
  });
});

describe('a clip that is heard', () => {
  /** Two parts of one that is, with a cut at 100. */
  const spoken = (second: number) => {
    const { project } = clips([50, 100], [second, 100]);
    return { ...project, media: project.media.map((one) => (one.name === 'quiet' ? { ...one, heard: true } : one)) };
  };
  it('has the cuts beside it left alone, until somebody says otherwise', () => {
    const now = sung(spoken(20), 110);
    expect(fit(now)).toMatchObject({ project: now, moved: 0, heard: 1, tight: 0 });
    expect(fittedSaid(fit(now))).toContain('1 cut stays, beside a clip with sound of its own.');
    expect(line(fit(now, { heard: true }).project)).toBe('0-110 110-200');
  });
  it('never goes slower', () => {
    expect(fit(sung(spoken(0), 90), { heard: true })).toMatchObject({ moved: 0, tight: 1 });
  });
  it('can be cut elsewhere where it goes on as it was, which nobody hears', () => {
    const now = sung(spoken(150), 110);
    const { project: next } = fit(now);
    expect(line(next)).toBe('0-110 110-200');
    for (const frame of [99, 105, 110, 150]) expect(secondsAt(next, frame)).toBe(secondsAt(now, frame));
  });
});

describe('what lies over a shot', () => {
  const over = (from: number, to: number) => {
    const { project, ids } = laid([0, 100], [100, 200]);
    const two = addLayer(project, 'picture');
    const layer = idOf(two);
    const image = project.media.find(({ kind }) => kind === 'image')!.id;
    const put = add(two, layer, { media: image }, from);
    return { now: sung(trimEnd(move(put, idOf(put), from), idOf(put), to), 120), layer, ids };
  };
  it('goes on lying over that alone, moved no farther than it has to be', () => {
    for (const [from, to, is] of [
      [100, 150, '120-170'],
      [130, 160, '130-160'],
      [100, 200, '120-200'],
      [110, 200, '120-200'],
      [50, 100, '50-100'],
      [0, 100, '0-120'],
      [90, 110, '90-110'],
    ] as const) {
      // prettier-ignore
      const { now, layer } = over(from, to);
      expect(line(fit(now).project, layer), `${from}-${to}`).toBe(is);
    }
  });
});

it('a cut in two and its points go along', () => {
  const { project, ids } = laid([0, 200]);
  const moving = change(project, ids[0]!, { opacity: [{ at: 0, value: 0, ease: 'straight' }, { at: 199, value: 1, ease: 'straight' }] }); // prettier-ignore
  const now = sung(split(moving, ids[0]!, 100), 130);
  const { project: next } = fit(now);
  expect(line(next)).toBe('0-130 130-200');
  const solid = (from: Project, frame: number) =>
    (seenAt(from, frame)[0] as unknown as { one: { opacity: number } }).one.opacity;
  for (const frame of [0, 50, 150, 199]) expect(solid(next, frame)).toBeCloseTo(solid(now, frame), 6);
});
