/** The steps to a video, on projects at each stage of one. */
import { describe, expect, it } from 'vitest';
import { add, idOf } from '../src/core/edits';
import type { Project } from '../src/core/project';
import { addShot } from '../src/core/script';
import { film } from '../src/core/shots';
import { nextStep, stepsOf } from '../src/core/steps';
import { files, PICTURES } from './scene';

const { project, long } = files();
const said = (from: Project) => stepsOf(from).map(({ id, done, state }) => `${done ? '+' : '-'}${id}: ${state}`);

describe('the steps to a video', () => {
  it('begin with a script or with clips, and leave out what makes no sense yet', () => {
    expect(stepsOf(project).map(({ id }) => id)).toEqual(['pack', 'script', 'clips', 'save']);
    expect(stepsOf(project).some(({ done }) => done)).toBe(false);
    expect(nextStep(project).id).toBe('script');
    // How it is to look was not chosen, and nobody has to.
    const clip = add(project, PICTURES, { media: long });
    expect(nextStep(clip).id).toBe('save');
    expect(said(clip).slice(1, 3)).toEqual(['-script: Not needed, as you have clips', '+clips: 1 clip']);
  });
  it('go from the script to its clips, and from there to what is heard and read', () => {
    const one = addShot(project, { says: 'This is the first thing of two that are said here.' });
    // A shot that is still to be written is none to film.
    const two = addShot(addShot(one, { says: 'And this one is the other.' }), {});
    expect(said(two)).toEqual([
      '-pack: Colours, fonts and cards, the same in every video',
      '+script: 2 shots, about 8 seconds',
      '-clips: 0 of 2 shots filmed',
      '-voice: 2 shots with nothing heard yet',
      '-save: As an MP4, in any format',
    ]);
    expect(nextStep(two).id).toBe('clips');
    const half = film(two, idOf(one), long);
    expect(said(half).slice(2, 5)).toEqual([
      '-clips: 1 of 2 shots filmed',
      '-voice: 1 shot with nothing heard yet',
      '-captions: For whoever watches with no sound',
    ]);
    const all = film(half, two.script![1]!.id, long);
    expect(stepsOf(all).find(({ id }) => id === 'clips')?.done).toBe(true);
    expect(nextStep(all).id).toBe('captions');
  });
  it('end with the post, once there is a script and something to see, which is never what is next', () => {
    const one = addShot(project, { says: 'Something.' });
    const ids = (from: Project) => stepsOf(from).map(({ id }) => id);
    expect(ids(one)).not.toContain('post');
    expect(ids(add(project, PICTURES, { media: long }))).not.toContain('post');
    const filmed = film(one, idOf(one), long);
    expect(said(filmed).at(-1)).toBe('-post: The words to go with it, from your script');
    expect(nextStep(filmed).id).not.toBe('post');
    const posted = { ...filmed, post: {} };
    expect(said(posted).at(-1)).toBe('+post: Changed by you');
  });
  it('does not take a shot for filmed that is only heard, or whose clip was taken out', () => {
    const one = addShot(project, { says: 'Something.' });
    const filmed = film(one, idOf(one), long);
    expect(nextStep(filmed).id).not.toBe('clips');
    const gone = { ...filmed, layers: filmed.layers.map((layer) => ({ ...layer, items: [] })) };
    expect(nextStep(gone).id).toBe('clips');
  });
  it('are worked out once for a project, as they are asked for several times with each change', () => {
    const one = addShot(project, { says: 'Something.' });
    const [steps, next] = [stepsOf(one), nextStep(one)];
    expect(stepsOf(one)).toBe(steps);
    expect(nextStep(one)).toBe(next);
    expect(steps).toContain(next);
    // Another has its own, and the one before keeps those it had.
    const filmed = film(one, idOf(one), long);
    expect(nextStep(filmed).id).toBe('captions');
    expect(nextStep(one).id).toBe('clips');
  });
});
