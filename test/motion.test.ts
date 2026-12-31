/** Movement and effects that change, with what is seen at each frame worked out by hand from what was asked for. */
import { describe, expect, it } from 'vitest';
import { seenAt, type Shown } from '../src/core/at';
import { add, change, findItem, idOf, setEffects, setFrame, setSpeed, trimEnd } from '../src/core/edits'; // prettier-ignore
import { addPoint, comingOf, marksOf, removePoint, setComing, setEase } from '../src/core/motion'; // prettier-ignore
import type { Effect, FrameId, Place, Project } from '../src/core/project';
import type { Point } from '../src/core/varying';
import { broken } from './rules';
import { files, laid as images, PICTURES } from './scene';

const its = (project: Project, id: string) => findItem(project, id)!.item;
const seen = (project: Project, frame: number, shape: FrameId = 'wide'): Shown => {
  const [one] = seenAt(setFrame(project, shape), frame);
  if (!one || !('one' in one)) throw new Error('There is not one item.');
  return one.one;
};
/** To a millionth, as what comes of a sum is. */
const plain = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
const values = (project: Project, key: keyof Place, ...frames: number[]) =>
  frames.map((frame) => plain(seen(project, frame).place[key]));
const strengths = (project: Project, ...frames: number[]) =>
  frames.map((frame) => plain(seen(project, frame).effects[0]!.strength));
const p = (at: number, value: number, ease: Point['ease'] = 'straight'): Point => ({ at, value, ease });

/** One image from frame 50 on, so that a frame of the video is never one of the item. */
function still(lasts = 100) {
  const { project, ids } = images([50, 50 + lasts]);
  return { project, id: ids[0]! };
}
const blurred = (effect: Partial<Effect> = {}, lasts = 100) => {
  const { project, id } = still(lasts);
  return { project: setEffects(project, id, [{ id: 'Blur', settings: { radius: 0.2 }, strength: 0.8, ...effect }]), id }; // prettier-ignore
};
const ats = (project: Project, id: string, track: 'place' | number = 'place') =>
  marksOf(its(project, id), track, project.frame).map(({ at }) => at);
const coming = (project: Project, id: string) => comingOf(its(project, id).effects[0]!, its(project, id).lasts);

describe('an effect', () => {
  it('does so in as few frames as there can be', () => {
    for (const lasts of [1, 2, 3])
      for (const kind of ['on', 'off', 'both'] as const) {
        const { project, id } = blurred({}, lasts);
        const next = setComing(project, id, 0, kind, 50);
        expect(broken(next)).toEqual([]);
        // In one frame there is no time to come and to go.
        if (lasts === 1 && kind === 'both') expect(next).toBe(project);
        else expect(coming(next, id), `${kind} in ${lasts}`).toEqual({ kind, most: 0.8 });
      }
    const { project, id } = blurred({}, 3);
    expect(strengths(setComing(project, id, 0, 'both', 50), 50, 51, 52)).toEqual([0, 0.8, 0.8]);
  });
});

describe('points of its own', () => {
  it('are nothing to go back from where there is one already, also on one that fills the frame and comes of another', () => {
    const { project, ids } = images([0, 100], [80, 200]);
    const [, id] = ids as [string, string];
    // It says that it fills the frame before it says how it comes, as one does that is put beside another later.
    const { transition, ...rest } = its(project, id);
    const place = { ...rest.place, x: [p(10, 0.5, 'soft')] };
    const fills = { ...rest, place, fit: 'fill' as const, transition: transition! };
    const layers = project.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? fills : one)) })); // prettier-ignore
    const own = { ...project, layers };
    expect(ats(own, id)).toEqual([10]);
    expect(addPoint(own, id, 'place', 90)).toBe(own);
    expect(setEase(own, id, 'place', 10, 'soft')).toBe(own);
    expect(removePoint(own, id, 'place', 11)).toBe(own);
  });
});

describe('an item that gets another length', () => {
  it('has a point at its last frame there still at another speed', () => {
    const { project: bare, long } = files();
    const clip = trimEnd(add(bare, PICTURES, { media: long }), `n${bare.made + 1}`, 100);
    const id = idOf(clip);
    // As they are put: gently, and evenly, at the first frame and at the last.
    for (const ease of ['soft', 'straight'] as const)
      for (const speed of [110, 200, 300, 400]) {
        const own = change(clip, id, { x: [p(0, 0, ease), p(99, 0.9, ease)] });
        const fast = setSpeed(own, id, speed);
        const { lasts } = its(fast, id);
        expect(ats(fast, id), `${ease} at ${speed}`).toEqual([0, lasts - 1]);
        // It would go all through otherwise, and no longer stay where it was put.
        expect(values(trimEnd(fast, id, lasts - 5), 'x', lasts - 6)).toEqual(values(fast, 'x', lasts - 6));
      }
  });
});
