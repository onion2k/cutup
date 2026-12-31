/** What can be chosen of a saved video, by sums done by hand, and its captions as a file of their own. */
import { expect, it } from 'vitest';
import { layersAt } from '../src/core/at';
import { add, idOf, setAppears, setFrame, split } from '../src/core/edits';
import { FRAMES, lengthOf, newProject, type FrameId, type Project } from '../src/core/project';
import {
  bytesOf,
  coverOf,
  hasCaptions,
  hasTitle,
  leastFor,
  makingFor,
  subtitlesOf,
  tighter,
  USUAL_WISHES,
  wishesFrom,
  withoutCaptions,
} from '../src/core/saving';
import { addCards } from '../src/core/tools';
import { files, laid, PICTURES } from './scene';

const under = (megabytes: number) => ({ size: 'under', under: megabytes }) as const;

it('is as it always was, unless something else is asked for', () => {
  expect(makingFor('wide', 1800, USUAL_WISHES)).toEqual({ bits: 12e6, sound: 192e3, width: 1920, height: 1080 });
  expect(makingFor('tall', 1800, { ...USUAL_WISHES, size: 'smaller' })).toEqual({ bits: 5e6, sound: 128e3, width: 1080, height: 1920 }); // prettier-ignore
});

it('fits a file, with a smaller picture where there is little for each second', () => {
  // A minute in 25 MB: 25e6 × 0.95 / 60 is 395,833 bytes a second, less 1,500, is 3,154,667 bits, of which 192,000 are sound.
  expect(makingFor('wide', 1800, under(25))).toEqual({ bits: 2_962_667, sound: 192e3, width: 1920, height: 1080 });
  // Two minutes: 197,917 less 1,500 is 1,571,333 bits, less 128,000.
  expect(makingFor('wide', 3600, under(25))).toEqual({ bits: 1_443_333, sound: 128e3, width: 1280, height: 720 });
  // Five: 79,167 less 1,500 is 621,333, less 96,000.
  expect(makingFor('tall', 9000, under(25))).toEqual({ bits: 525_333, sound: 96e3, width: 480, height: 854 });
  // Where there is more than enough it is no larger than the best.
  expect(makingFor('wide', 90, under(25))).toEqual(makingFor('wide', 90, USUAL_WISHES));
});

it('has the least that a video goes into, and nothing under that', () => {
  for (const frames of [1, 30, 1800, 5000, 9000]) {
    const least = leastFor(frames);
    expect(makingFor('wide', frames, under(least)), `${frames} in ${least}`).toBeDefined();
    if (least > 1) expect(makingFor('wide', frames, under(least - 1)), `${frames} in ${least - 1}`).toBeUndefined();
  }
  expect(leastFor(9000)).toBeGreaterThan(10);
});

it('is always in whole pairs of pixels, expected within its limit, and tighter each time', () => {
  for (const frame of Object.keys(FRAMES) as FrameId[])
    for (let megabytes = 1; megabytes < 200; megabytes += 3) {
      const making = makingFor(frame, 2700, under(megabytes));
      if (!making) continue;
      expect([making.width % 2, making.height % 2]).toEqual([0, 0]);
      expect(making.width / making.height).toBeCloseTo(FRAMES[frame].width / FRAMES[frame].height, 2);
      expect(bytesOf(making, 2700)).toBeLessThanOrEqual(megabytes * 1e6);
      expect(tighter(frame, making, megabytes * 1.02e6, megabytes * 1e6).bits).toBeLessThan(making.bits);
    }
});

it('makes the picture smaller where the file was far too large, and not where it was nearly right', () => {
  const making = makingFor('wide', 90, under(1))!;
  // 1e6 × 0.95 / 3 less 1,500 is 2,521,333 bits, less 128,000 of sound.
  expect(making).toEqual({ bits: 2_393_333, sound: 128e3, width: 1280, height: 720 });
  expect(tighter('wide', making, 1.02e6, 1e6)).toMatchObject({ width: 1280, height: 720, bits: 2_154_000 });
  // Twice too large: half as many bits, and a twentieth less.
  const next = tighter('wide', making, 2e6, 1e6);
  expect(next).toEqual({ bits: 1_136_833, sound: 128e3, width: 854, height: 480 });
  // However often, it is still something.
  let last = next;
  for (let i = 0; i < 5; i++) last = tighter('wide', last, 2e6, 1e6);
  expect(last).toEqual({ bits: 150e3, sound: 128e3, width: 640, height: 360 });
});

it('takes what is kept as if anyone had written it', () => {
  for (const odd of [
    undefined,
    null,
    3,
    'x',
    [],
    { size: 'huge', under: 'x', even: 0, cover: {}, words: '__proto__' },
    { under: NaN },
    { under: -4 },
    { under: 1e9 },
  ])
    // prettier-ignore
    expect(wishesFrom(odd)).toEqual(USUAL_WISHES);
  const its = { size: 'under', under: 8, even: false, cover: 'now', words: 'both' } as const;
  expect(wishesFrom(JSON.parse(JSON.stringify(its)))).toEqual(its);
});

/** A video of ten seconds, with these said in it, by its frames. */
function said(...all: readonly (readonly [string, number, number])[]): Project {
  const { project, long } = files();
  const captions = all.map(([says, from, to]) => ({ says, from: from * 100, to: to * 100 }));
  const media = project.media.map((one) => (one.id === long ? { ...one, captions } : one));
  return add({ ...project, media }, PICTURES, { media: long }, 0);
}

it('writes the captions as sites take them, each for as long as it is seen', () => {
  const its = said(['Hello\n\n there ', 0, 45], ['  ', 50, 60], ['Bye', 90, 121]);
  expect(subtitlesOf(its)).toBe(
    '1\n00:00:00,000 --> 00:00:01,500\nHello\nthere\n\n2\n00:00:03,000 --> 00:00:04,033\nBye\n',
  );
  expect([subtitlesOf(newProject()), subtitlesOf(files().project)]).toEqual(['', '']);
});

it('goes on through a cut, and says again what is said again', () => {
  const its = said(['Once', 10, 50]);
  const cut = split(its, idOf(its), 30);
  expect(cut).not.toBe(its);
  expect(subtitlesOf(cut)).toBe(subtitlesOf(its));
  const twice = add(its, PICTURES, { media: its.media.find(({ captions }) => captions)!.id });
  expect(subtitlesOf(twice).match(/Once/g)).toHaveLength(2);
  // With nothing between the two.
  const all = said(['All', 0, 300]);
  const again = add(all, PICTURES, { media: all.media.find(({ captions }) => captions)!.id });
  expect(subtitlesOf(again).match(/All/g)).toHaveLength(2);
});

it('has none on the picture where they are in the file alone, and all else as it was', () => {
  const its = said(['Hello', 0, 45]);
  expect([hasCaptions(its), hasCaptions(withoutCaptions(its))]).toEqual([true, false]);
  expect(withoutCaptions(its).layers).toBe(its.layers);
  expect(subtitlesOf(its)).toContain('Hello');
});

it('has for its cover the title with all of its words, the first shot without one, or what is on show', () => {
  const { project } = laid([0, 90]);
  expect(coverOf(newProject(), 'title', 0)).toBeUndefined();
  expect(coverOf(project, 'none', 0)).toBeUndefined();
  expect([coverOf(project, 'now', 40)!.frame, coverOf(project, 'now', 4000)!.frame]).toEqual([40, lengthOf(project) - 1]); // prettier-ignore
  expect([hasTitle(project), coverOf(project, 'title', 40)!.frame]).toEqual([false, 0]);

  let titled = addCards(project);
  expect(hasTitle(titled)).toBe(true);
  const title = titled.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title' && what.style === 'title')!; // prettier-ignore
  // Its words slide by all through, and are never all there of themselves.
  titled = setAppears(titled, title.id, { id: 'across' });
  expect(JSON.stringify(layersAt(titled, title.at + 20))).toContain('arriving');
  const face = coverOf(setFrame(titled, 'tall'), 'title', 0)!;
  expect(face.project.frame).toBe('tall');
  const seen = layersAt(face.project, face.frame);
  expect(JSON.stringify(seen)).toContain(title.id);
  // Neither on its way, nor becoming what is next.
  for (const one of seen) expect('one' in one && one.one.arriving).toBeFalsy();
});
