/** Movement and effects that change, with what is seen at each frame worked out by hand from what was asked for. */
import { describe, expect, it } from 'vitest';
import { seenAt, type Shown } from '../src/core/at';
import { lookLike } from '../src/core/blocks';
import { add, addMedia, change, findItem, idOf, setEffects, setFrame, setLength, setSpeed, split, trimEnd, trimStart } from '../src/core/edits'; // prettier-ignore
import { addPoint, allMarks, comingOf, effectAt, laid, marksOf, movementOf, movePoints, placedAt, removePoint, setComing, setEase, setMovement, type Movement } from '../src/core/motion'; // prettier-ignore
import type { Effect, FrameId, Place, Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot } from '../src/core/script';
import { film, voicedInLine } from '../src/core/shots';
import { placed } from '../src/core/shapes';
import { punch } from '../src/core/tools';
import type { Point, Varying } from '../src/core/varying';
import { ME } from '../src/core/voice';
import { broken } from './rules';
import { files, laid as images, PICTURES, SOUNDS } from './scene';

const its = (project: Project, id: string) => findItem(project, id)!.item;
const seen = (project: Project, frame: number, shape: FrameId = 'wide'): Shown => {
  const [one] = seenAt(setFrame(project, shape), frame);
  if (!one || !('one' in one)) throw new Error('There is not one item.');
  return one.one;
};
/** All that can be told of a frame, with no word of which item it is. */
const drawn = (project: Project, from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => {
    const { place, opacity, effects, fit } = seen(project, from + i);
    return { place, opacity, effects, fit };
  });
/** To a millionth, as what comes of a sum is. */
const plain = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
const values = (project: Project, key: keyof Place, ...frames: number[]) =>
  frames.map((frame) => plain(seen(project, frame).place[key]));
const strengths = (project: Project, ...frames: number[]) =>
  frames.map((frame) => plain(seen(project, frame).effects[0]!.strength));
const radii = (project: Project, ...frames: number[]) =>
  frames.map((frame) => plain(seen(project, frame).effects[0]!.settings.radius!));
const p = (at: number, value: number, ease: Point['ease'] = 'straight'): Point => ({ at, value, ease });

/** One image from frame 50 on, so that a frame of the video is never one of the item. */
function still(lasts = 100) {
  const { project, ids } = images([50, 50 + lasts]);
  return { project, id: ids[0]! };
}
const like = (changes: Parameters<typeof change>[2], lasts = 100) => {
  const { project, id } = still(lasts);
  return { project: change(project, id, changes), id };
};
const blurred = (effect: Partial<Effect> = {}, lasts = 100) => {
  const { project, id } = still(lasts);
  return { project: setEffects(project, id, [{ id: 'Blur', settings: { radius: 0.2 }, strength: 0.8, ...effect }]), id }; // prettier-ignore
};
const ats = (project: Project, id: string, track: 'place' | number = 'place') =>
  marksOf(its(project, id), track, project.frame).map(({ at }) => at);
const KINDS = ['in', 'out', 'left', 'right', 'up', 'down'] as const;
const kind = (project: Project, id: string) => movementOf(its(project, id), project.frame);
const coming = (project: Project, id: string) => comingOf(its(project, id).effects[0]!);

describe('a movement that is ready-made', () => {
  const { project, id } = still();
  const moved = (kind: Movement, by?: number) => setMovement(project, id, kind, 50, by);

  it('goes evenly from its first frame to its end', () => {
    // At frame 0, half of the way, and the last, which is one short of the end.
    const frames = [50, 100, 149] as const;
    expect(values(moved('in', 0.2), 'size', ...frames)).toEqual([1, 1.1, 1.198]);
    expect(values(moved('out', 0.2), 'size', ...frames)).toEqual([1.2, 1.1, 1.002]);
    // The picture goes left, and is larger by as much as it goes, all the while.
    for (const [kind, key, way] of [
      ['left', 'x', 1],
      ['right', 'x', -1],
      ['up', 'y', 1],
      ['down', 'y', -1],
    ] as const) {
      const next = moved(kind, 0.2);
      expect(values(next, key, ...frames)).toEqual([0.1, 0, -0.098].map((off) => plain(0.5 + way * off)));
      expect(values(next, 'size', ...frames)).toEqual([1.2, 1.2, 1.2]);
      expect(values(next, key === 'x' ? 'y' : 'x', ...frames)).toEqual([0.5, 0.5, 0.5]);
    }
  });

  it('is read back as what it is, and how far, and as no points of anybody', () => {
    for (const one of KINDS)
      for (const by of [0.02, 0.15, 0.37, 1]) {
        const next = moved(one, by);
        expect(kind(next, id)).toEqual({ kind: one, by });
        expect([ats(next, id), allMarks(its(next, id), 'wide')]).toEqual([[], []]);
        const read = readProject(JSON.parse(writeProject(next)));
        expect(read).toEqual({ project: next, problems: [] });
      }
    expect(kind(project, id).kind).toBe('still');
    expect(kind(moved('in'), id).by).toBe(0.15);
    // Nobody can have it go nowhere, or out of the frame.
    expect(kind(moved('in', 0), id).by).toBe(0.02);
    expect(kind(moved('left', 7), id).by).toBe(1);
    expect(moved('in', NaN)).toBe(project);
  });

  it('never shows what is beside a picture that fills the frame', () => {
    const places = [{}, { size: 2, x: 0, y: 1 }, { size: 1.5, x: 0.75, y: 0.25 }];
    for (const place of places)
      for (const one of KINDS)
        for (const by of [0.02, 0.15, 1]) {
          const next = setMovement(change(project, id, place), id, one, 50, by);
          for (let frame = 50; frame < 150; frame++) {
            const { x, y, size } = seen(next, frame).place;
            for (const middle of [x, y]) {
              expect(middle - size / 2, `${one} at ${frame}`).toBeLessThanOrEqual(1e-6);
              expect(middle + size / 2, `${one} at ${frame}`).toBeGreaterThanOrEqual(1 - 1e-6);
            }
          }
        }
  });

  it('gives way to every other, and to none, with nothing lost of where it stood', () => {
    const placed = change(project, id, { x: 0.3, y: 0.6, size: 1.4, turn: 12 });
    for (const from of KINDS)
      for (const to of KINDS) {
        const one = setMovement(placed, id, from, 90, 0.3);
        const two = setMovement(one, id, to, 90);
        // How far it goes is kept as well.
        expect(kind(two, id)).toEqual({ kind: to, by: 0.3 });
        expect(two).toEqual(from === to ? one : setMovement(placed, id, to, 50, 0.3));
        expect(setMovement(two, id, 'still', 120)).toEqual(placed);
      }
    const once = setMovement(placed, id, 'in', 90);
    expect(setMovement(once, id, 'in', 70)).toBe(once);
    expect(setMovement(placed, id, 'still', 70)).toBe(placed);
  });

  it('is one of as few frames as there can be', () => {
    for (const lasts of [1, 2, 3])
      for (const one of KINDS) {
        const { project, id } = still(lasts);
        const next = setMovement(project, id, one, 50, 0.3);
        expect(broken(next)).toEqual([]);
        expect(kind(next, id)).toEqual({ kind: one, by: 0.3 });
        expect(setMovement(next, id, 'still', 50)).toEqual(project);
        const own = setMovement(next, id, 'own', 50);
        expect(ats(own, id)).toEqual(lasts === 1 ? [0] : [0, lasts - 1]);
      }
    const { project, id } = still(2);
    expect(values(setMovement(project, id, 'in', 50, 0.3), 'size', 50, 51)).toEqual([1, 1.15]);
  });

  it('is of a card and of a video too, and of no sound, nor of what is not there', () => {
    const { project, long, song } = files();
    let all = add(project, PICTURES, { media: long });
    const video = idOf(all);
    all = add(all, SOUNDS, { media: song });
    const sound = idOf(all);
    for (const next of [setMovement(all, sound, 'in', 0), addPoint(all, sound, 'place', 0), setMovement(all, 'n999', 'in', 0)]) expect(next).toBe(all); // prettier-ignore
    expect(values(setMovement(all, video, 'in', 0, 0.3), 'size', 0, 150)).toEqual([1, 1.15]);
    const card = add(project, PICTURES, { text: 'Two days', style: 'plain' });
    expect(values(setMovement(card, idOf(card), 'out', 0, 0.3), 'size', 0, 60)).toEqual([1.3, 1.15]);
  });

  it('is put over points as they are at the line, and becomes points that can be gone to', () => {
    const { project, id } = like({ x: [p(0, 0.2), p(50, 0.6)], opacity: [p(0, 0), p(50, 1)] });
    expect(kind(project, id).kind).toBe('own');
    // Frame 75 is halfway from the one to the other.
    const next = setMovement(project, id, 'in', 75, 0.2);
    expect(its(next, id)).toMatchObject({ place: { x: 0.4, y: 0.5 }, opacity: 0.5 });
    // Nor do any stay with one that is as large as can be, whose movement is cut short by that.
    const large = like({ x: [p(0, 0.2), p(50, 0.6)], size: 99, opacity: [p(0, 0), p(50, 1)] });
    for (const one of KINDS) expect(its(setMovement(large.project, large.id, one, 75, 0.02), large.id).opacity, one).toBe(0.5); // prettier-ignore
    expect(kind(next, id)).toEqual({ kind: 'in', by: 0.2 });
    // Before it begins it is as at its first frame, and after it as at its last.
    expect([0, 500].map((line) => values(setMovement(project, id, 'still', line), 'x', 60))).toEqual([[0.2], [0.6]]);
    const own = setMovement(next, id, 'own', 75);
    expect(kind(own, id).kind).toBe('own');
    expect(ats(own, id)).toEqual([0, 99]);
    expect(values(own, 'size', 50, 149)).toEqual([1, 1.2]);
    expect(setMovement(own, id, 'own', 75)).toBe(own);
    // From nothing it is one point, which changes nothing.
    const { project: bare, id: one } = still();
    const first = setMovement(bare, one, 'own', 80);
    expect(ats(first, one)).toEqual([30]);
    expect(drawn(first, 50, 150)).toEqual(drawn(bare, 50, 150));
  });

  it('goes from where it is in each shape', () => {
    const { project, id } = still();
    const alone = setFrame(placed(setFrame(project, 'tall'), id, { x: 0.2, size: 3, fit: 'fill' }, true), 'wide');
    const next = setMovement(alone, id, 'left', 50, 0.2);
    const at = (shape: FrameId) => [50, 100].map((frame) => seen(next, frame, shape)).map(({ place, fit }) => [plain(place.x), plain(place.size), fit]); // prettier-ignore
    expect(at('wide')).toEqual([[0.6, 1.2, undefined], [0.5, 1.2, undefined]]); // prettier-ignore
    expect(at('square')).toEqual(at('wide'));
    expect(at('tall')).toEqual([[0.3, 3.6, 'fill'], [0.2, 3.6, 'fill']]); // prettier-ignore
    expect(movementOf(its(next, id), 'tall')).toEqual({ kind: 'left', by: 0.2 });
    expect(setMovement(next, id, 'still', 90)).toEqual(alone);
    // It is stretched there too.
    expect(plain(seen(setLength(next, id, 200), 150, 'tall').place.x)).toBe(0.2);
  });
});

describe('an effect', () => {
  it('comes on, goes, or does both, as strong as it was', () => {
    const { project, id } = blurred();
    const as = (kind: Parameters<typeof setComing>[3]) => setComing(project, id, 0, kind, 50);
    expect(strengths(as('on'), 50, 75, 100, 149)).toEqual([0, 0.2, 0.4, 0.792]);
    expect(strengths(as('off'), 50, 75, 100, 149)).toEqual([0.8, 0.6, 0.4, 0.008]);
    // A quarter to come, gently: a fifth of the way there it is at 0.04 * 2.6 of all of it.
    expect(strengths(as('both'), 50, 55, 75, 100, 125, 140)).toEqual([0, 0.0832, 0.8, 0.8, 0.8, 0.2816]);
    for (const kind of ['on', 'off', 'both', 'steady'] as const) {
      expect(coming(as(kind), id)).toEqual({ kind, most: 0.8 });
      expect(ats(as(kind), id, 0)).toEqual([]);
      expect(broken(as(kind))).toEqual([]);
      for (const from of ['on', 'off', 'both'] as const) expect(setComing(as(from), id, 0, kind, 90)).toEqual(as(kind));
    }
    expect(as('steady')).toBe(project);
    expect(setComing(project, id, 1, 'on', 50)).toBe(project);
    // One that is not there at all has nothing to come to, so it comes on whole.
    const none = blurred({ strength: 0 });
    expect(coming(setComing(none.project, none.id, 0, 'on', 50), none.id)).toEqual({ kind: 'on', most: 1 });
  });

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

  it('is given points, and is steady again where it is strongest', () => {
    const { project, id } = blurred();
    const own = setComing(setComing(project, id, 0, 'on', 50), id, 0, 'own', 80);
    expect(ats(own, id, 0)).toEqual([0, 99]);
    expect(strengths(own, 50, 149)).toEqual([0, 0.8]);
    const both = setComing(setComing(project, id, 0, 'both', 50), id, 0, 'own', 80);
    expect(ats(both, id, 0)).toEqual([0, 25, 75, 99]);
    expect(setComing(both, id, 0, 'steady', 50)).toEqual(project);
    const first = setComing(project, id, 0, 'own', 80);
    expect(ats(first, id, 0)).toEqual([30]);
    expect(drawn(first, 50, 150)).toEqual(drawn(project, 50, 150));
  });

  it('has settings that go from point to point, as its strength does', () => {
    const { project, id } = blurred({ settings: { radius: [p(10, 0.2), p(30, 0.6, 'hold'), p(50, 0)], other: 3 } });
    expect(radii(project, 50, 60, 65, 80, 99, 100, 149)).toEqual([0.2, 0.2, 0.3, 0.6, 0.6, 0, 0]);
    expect(seen(project, 65).effects).toEqual([{ id: 'Blur', settings: { radius: 0.3, other: 3 }, strength: 0.8 }]); // prettier-ignore
    expect(coming(project, id)).toEqual({ kind: 'own', most: 0.8 });
    expect(ats(project, id, 0)).toEqual([10, 30, 50]);
    // Each is as it is at the line once nothing varies any more.
    const on = setComing(project, id, 0, 'on', 65);
    expect(radii(on, 50, 149)).toEqual([0.3, 0.3]);
    expect(strengths(on, 50, 100)).toEqual([0, 0.4]);
  });

  it('is set all through where it is ready-made, and at one moment where it is not', () => {
    const { project, id } = blurred();
    const on = setComing(project, id, 0, 'on', 50);
    const less = effectAt(on, id, 0, { strength: 0.4, settings: { radius: 0.9 } }, {}, 60);
    expect(coming(less, id)).toEqual({ kind: 'on', most: 0.4 });
    expect(radii(less, 50, 149)).toEqual([0.9, 0.9]);
    // At nothing it could not be told from any other.
    expect(coming(effectAt(on, id, 0, { strength: 0 }, {}, 60), id).kind).toBe('on');
    expect(strengths(effectAt(project, id, 0, { strength: 0 }, {}, 60), 60)).toEqual([0]);
    // One that goes nowhere yet is the same all through.
    expect(its(effectAt(project, id, 0, { settings: { radius: 0.5 } }, {}, 60), id).effects[0]!.settings).toEqual({ radius: 0.5 }); // prettier-ignore

    const own = setComing(on, id, 0, 'own', 50);
    const set = effectAt(own, id, 0, { settings: { radius: 0.6, soft: 5 } }, { soft: 1 }, 80);
    expect(ats(set, id, 0)).toEqual([0, 30, 99]);
    // The strength was not asked for: it goes on from 0 to 0.8 as it did.
    expect(strengths(set, 50, 80, 149)).toEqual([0, plain((0.8 * 30) / 99), 0.8]);
    expect(radii(set, 50, 65, 80, 149)).toEqual([0.2, 0.4, 0.6, 0.2]);
    // What nothing was said of is as the shader has it at the other points.
    expect([50, 80, 149].map((frame) => seen(set, frame).effects[0]!.settings.soft)).toEqual([1, 5, 1]);
    const weaker = effectAt(set, id, 0, { strength: 0.1 }, {}, 80);
    expect(strengths(weaker, 50, 80, 149)).toEqual([0, 0.1, 0.8]);
    expect(radii(weaker, 50, 80, 149)).toEqual([0.2, 0.6, 0.2]);
    expect(effectAt(set, id, 0, { settings: { radius: NaN } }, {}, 80)).toBe(set);
    expect(effectAt(set, id, 4, { strength: 1 }, {}, 80)).toBe(set);
    // Setting it as it is already is nothing.
    expect(effectAt(set, id, 0, { settings: { radius: 0.6 } }, {}, 80)).toEqual(set);
  });

  it('leaves the others that are on the item alone', () => {
    const { project, id } = blurred();
    const [blur] = its(project, id).effects;
    const two = setEffects(project, id, [blur!, { id: 'Grain', settings: {}, strength: 1 }]);
    const next = addPoint(setComing(two, id, 0, 'on', 50), id, 1, 60);
    expect(its(next, id).effects[1]!.strength).toEqual([p(10, 1, 'soft')]);
    expect(allMarks(its(next, id), 'wide')).toEqual([10]);
    expect(coming(next, id).kind).toBe('on');
  });
});

describe('points of its own', () => {
  /** From the left to the right, and ever larger, with a turn that never changed. */
  const { project, id } = like({ x: [p(0, 0), p(40, 0.8, 'hold'), p(80, 0.2)], size: [p(0, 1), p(40, 3, 'hold'), p(80, 1)], turn: 5 }); // prettier-ignore

  it('are of all that varies, in order, and those a trim left outside are not told of', () => {
    expect(marksOf(its(project, id), 'place', 'wide')).toEqual([{ at: 0, ease: 'straight' }, { at: 40, ease: 'hold' }, { at: 80, ease: 'straight' }]); // prettier-ignore
    const short = trimEnd(trimStart(project, id, 60), id, 120);
    expect(ats(short, id)).toEqual([30]);
    expect(allMarks(its(short, id), 'wide')).toEqual([30]);
    expect(drawn(short, 60, 120)).toEqual(drawn(project, 60, 120));
    // Two tracks tell of each moment once, and it is the shape on show that is asked of.
    const both = setEffects(project, id, [{ id: 'Blur', settings: { radius: [p(40, 1), p(60, 2)] }, strength: 1 }]);
    expect(allMarks(its(both, id), 'wide')).toEqual([0, 40, 60, 80]);
    const alone = setFrame(placed(setFrame(both, 'tall'), id, { x: 0, size: 1 }, true), 'tall');
    expect(allMarks(its(alone, id), 'tall')).toEqual([40, 60]);
    expect(allMarks(its(alone, id), 'wide')).toEqual([0, 40, 60, 80]);
  });

  it('are added with all as it is there', () => {
    const next = addPoint(project, id, 'place', 60);
    expect(its(next, id).place.x).toEqual([p(0, 0), p(10, 0.2), p(40, 0.8, 'hold'), p(80, 0.2)]);
    expect(its(next, id).place.turn).toBe(5);
    expect(values(next, 'x', 50, 60, 70, 90, 129, 130)).toEqual(values(project, 'x', 50, 60, 70, 90, 129, 130));
    expect(addPoint(next, id, 'place', 60)).toBe(next);
    // Between two where it is held it is held on, and before the first and after the last it is as those are.
    expect(its(addPoint(project, id, 'place', 100), id).place.x).toContainEqual(p(50, 0.8, 'hold'));
    expect(its(addPoint(project, id, 'place', 999), id).place.x).toContainEqual(p(99, 0.2));
    // One that is held still has a first point somewhere, and what it is like is the same.
    const bare = still();
    const first = addPoint(bare.project, bare.id, 'place', 0);
    expect(ats(first, bare.id)).toEqual([0]);
    expect(kind(first, bare.id).kind).toBe('own');
    expect(drawn(first, 50, 150)).toEqual(drawn(bare.project, 50, 150));
  });

  it('are taken out, and as the last goes all stays as it was at that', () => {
    const one = removePoint(project, id, 'place', 0);
    expect(its(one, id).place.x).toEqual([p(40, 0.8, 'hold'), p(80, 0.2)]);
    const two = removePoint(one, id, 'place', 80);
    expect(ats(two, id)).toEqual([40]);
    const none = removePoint(two, id, 'place', 40);
    expect(its(none, id).place).toEqual({ x: 0.8, y: 0.5, size: 3, turn: 5 });
    expect(kind(none, id).kind).toBe('still');
    expect(removePoint(project, id, 'place', 41)).toBe(project);
    const { project: blur, id: its2 } = blurred({ settings: { radius: [p(7, 0.4)] } });
    expect(its(removePoint(blur, its2, 0, 7), its2).effects[0]!.settings).toEqual({ radius: 0.4 });
  });

  it('are moved, on every track that has one there, and never on to another', () => {
    const both = setEffects(project, id, [{ id: 'Blur', settings: { radius: [p(40, 1), p(60, 2)] }, strength: 1 }]);
    const next = movePoints(both, id, 40, 90);
    expect(its(next, id).place.x).toEqual([p(0, 0), p(80, 0.2), p(90, 0.8, 'hold')]);
    expect(its(next, id).effects[0]!.settings).toEqual({ radius: [p(60, 2), p(90, 1)] });
    // One of the two has a point there already, so neither goes.
    for (const to of [0, 60, 80, 40, -1, 100, 40.5, NaN]) expect(movePoints(both, id, 40, to)).toBe(both);
    expect(movePoints(both, id, 41, 50)).toBe(both);
    // What only one of them has at that moment is moved on that alone.
    expect(its(movePoints(both, id, 60, 0), id)).toMatchObject({ place: its(both, id).place, effects: [{ settings: { radius: [p(0, 2), p(40, 1)] } }] }); // prettier-ignore
    // What is ready-made is not there to be moved.
    const on = setMovement(both, id, 'in', 50);
    expect(ats(movePoints(on, id, 40, 0), id, 0)).toEqual([0, 60]);
    expect(kind(movePoints(on, id, 40, 0), id).kind).toBe('in');
  });

  it('go on from one in another way, on all that varies', () => {
    const next = setEase(project, id, 'place', 0, 'soft');
    expect(marksOf(its(next, id), 'place', 'wide').map(({ ease }) => ease)).toEqual(['soft', 'hold', 'straight']);
    // A quarter of the way: 1/16 * 2.5 of 0.8.
    expect(values(next, 'x', 50, 60, 90)).toEqual([0, 0.125, 0.8]);
    expect(values(next, 'size', 60)).toEqual([1.3125]);
    expect(values(setEase(project, id, 'place', 40, 'straight'), 'x', 110)).toEqual([0.5]);
    expect(setEase(project, id, 'place', 40, 'hold')).toBe(project);
    expect(setEase(project, id, 'place', 41, 'soft')).toBe(project);
  });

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

  it('can be a hundred, and one more is refused', () => {
    const all = Array.from({ length: 100 }, (_, i) => p(i * 2, i / 100));
    const { project, id } = like({ x: all }, 250);
    expect(ats(project, id)).toHaveLength(100);
    expect(addPoint(project, id, 'place', 51)).toBe(project);
    expect(placedAt(project, id, { x: 0.5 }, false, 51)).toBe(project);
    // At one that is there it is still set, and for all that varies.
    const next = placedAt(project, id, { x: 1.5, y: 0.1 }, false, 52);
    expect(values(next, 'x', 50, 52, 54)).toEqual([0, 1.5, 0.02]);
    expect(values(next, 'y', 50, 52, 54)).toEqual([0.5, 0.1, 0.5]);
    expect(broken(next)).toEqual([]);
    expect(broken(movePoints(next, id, 2, 249))).toEqual([]);
  });

  it('are of the shape on show, where it lies in that by itself', () => {
    const { project, id } = still();
    const tall = placed(setFrame(project, 'tall'), id, { x: 0.2 }, true);
    const next = placedAt(addPoint(tall, id, 'place', 50), id, { x: 0.6 }, false, 90);
    expect([50, 70, 90].map((frame) => plain(seen(next, frame, 'tall').place.x))).toEqual([0.2, 0.4, 0.6]);
    expect([50, 70, 90].map((frame) => seen(next, frame, 'wide').place.x)).toEqual([0.5, 0.5, 0.5]);
    expect(marksOf(its(next, id), 'place', 'wide')).toEqual([]);
    // Set for this shape alone, the points of all the others are left as they were.
    const wide = setFrame(placedAt(addPoint(project, id, 'place', 50), id, { x: 0.9 }, false, 90), 'square');
    const alone = placedAt(wide, id, { x: 0 }, true, 90);
    expect([seen(alone, 90, 'square').place.x, seen(alone, 90, 'wide').place.x]).toEqual([0, 0.9]);
  });
});

describe('what is set of an item', () => {
  it('goes along with all of a movement that is ready-made', () => {
    const { project, id } = still();
    const left = setMovement(project, id, 'left', 50, 0.2);
    // At frame 100 it is at 0.5, so all of it goes 0.1 to the right.
    const next = placedAt(left, id, { x: 0.6, y: 0.3, turn: 9, opacity: 0.5 }, false, 100);
    expect(values(next, 'x', 50, 100, 149)).toEqual([0.7, 0.6, 0.502]);
    expect(its(next, id)).toMatchObject({ place: { y: 0.3, turn: 9, size: 1.2 }, opacity: 0.5 });
    expect(kind(next, id)).toEqual({ kind: 'left', by: 0.2 });
    // A size goes by times: twice as large at the line, and twice as large everywhere.
    const zoom = placedAt(setMovement(project, id, 'in', 50, 0.2), id, { size: 2.2 }, false, 100);
    expect(values(zoom, 'size', 50, 100)).toEqual([2, 2.2]);
    expect(kind(zoom, id)).toEqual({ kind: 'in', by: 0.2 });
    expect(placedAt(left, id, { x: NaN }, false, 100)).toBe(left);
    // Alone in one shape, all others go on as they did.
    const alone = placedAt(setFrame(left, 'tall'), id, { x: 0.6 }, true, 100);
    expect((['tall', 'wide'] as const).map((shape) => plain(seen(alone, 100, shape).place.x))).toEqual([0.6, 0.5]);
    expect(movementOf(its(alone, id), 'tall').kind).toBe('left');
  });

  it('is set for this moment alone where it goes by points', () => {
    const { project, id } = like({ x: [p(0, 0), p(80, 0.8)] });
    const next = placedAt(project, id, { x: 1, size: 2, opacity: 0 }, false, 90);
    expect(its(next, id).place.x).toEqual([p(0, 0), p(40, 1), p(80, 0.8)]);
    // What had never changed has points now, at the same moments, and is at the others as it was.
    expect(its(next, id).place).toMatchObject({ y: 0.5, turn: 0, size: [p(0, 1), p(40, 2), p(80, 1)] });
    expect([50, 90, 130, 149].map((frame) => seen(next, frame).opacity)).toEqual([1, 0, 1, 1]);
    expect(ats(next, id)).toEqual([0, 40, 80]);
    // On a point it changes that one, and adds none.
    const again = placedAt(next, id, { x: 0.3 }, false, 90);
    expect(its(again, id).place.x).toEqual([p(0, 0), p(40, 0.3), p(80, 0.8)]);
    expect(its(placedAt(project, id, { y: 0.5 }, false, 90), id).place).toEqual(its(project, id).place);
    expect(its(placedAt(project, id, { fit: 'fill' }, false, 90), id)).toMatchObject({ fit: 'fill', place: its(project, id).place }); // prettier-ignore
  });

  it('is all through it where it stands still', () => {
    const { project, id } = still();
    expect(placedAt(project, id, { x: 0.2, opacity: 0.4 }, false, 90)).toEqual(change(project, id, { x: 0.2, opacity: 0.4 })); // prettier-ignore
    expect(placedAt(project, 'n999', { x: 0.2 }, false, 90)).toBe(project);
  });

  it('is laid in the middle, from where it goes on moving', () => {
    const { project, id } = like({ x: 0.1, y: 0.9, size: 0.4, turn: 30 });
    const middle = { x: 0.5, y: 0.5, size: 1, turn: 0 };
    expect(its(laid(project, id, 'fill', false, 90), id)).toMatchObject({ place: middle, fit: 'fill' });
    const left = laid(setMovement(project, id, 'left', 50, 0.2), id, 'fill', false, 90);
    expect(left).toEqual(setMovement(laid(project, id, 'fill', false, 90), id, 'left', 50, 0.2));
    // By points it lies so at the line, and elsewhere as it did.
    const own = laid(addPoint(project, id, 'place', 50), id, 'whole', false, 90);
    expect(seen(own, 90).place).toEqual(middle);
    expect(seen(own, 50).place).toEqual({ x: 0.1, y: 0.9, size: 0.4, turn: 30 });
    expect('fit' in its(own, id)).toBe(false);
    const alone = laid(setFrame(project, 'tall'), id, 'fill', true, 90);
    expect([seen(alone, 90, 'tall').fit, seen(alone, 90, 'wide').fit]).toEqual(['fill', undefined]);
  });
});

describe('an item that gets another length', () => {
  const ready = () => {
    const { project, id } = blurred();
    return { project: setComing(setMovement(project, id, 'in', 50, 0.2), id, 0, 'both', 50), id };
  };
  const { project, id } = ready();

  it('has what goes all through it go all through it still', () => {
    const lengths: [Project, number, number][] = [
      [setLength(project, id, 200), 50, 200],
      [setLength(project, id, 40), 50, 40],
      [trimEnd(project, id, 90), 50, 40],
      [trimEnd(project, id, 250), 50, 200],
      [trimStart(project, id, 110), 110, 40],
      [trimStart(project, id, 0), 0, 150],
    ];
    for (const [next, at, lasts] of lengths) {
      expect(its(next, id)).toMatchObject({ at, lasts });
      expect(kind(next, id)).toEqual({ kind: 'in', by: 0.2 });
      expect(coming(next, id)).toEqual({ kind: 'both', most: 0.8 });
      expect(values(next, 'size', at, at + lasts / 2)).toEqual([1, 1.1]);
      expect(strengths(next, at, at + Math.round(lasts / 4), at + lasts / 2)).toEqual([0, 0.8, 0.8]);
    }
  });

  it('has its own points stay at what they were put at', () => {
    const { project, id } = like({ x: [p(0, 0), p(99, 0.9)] });
    const own = setEffects(project, id, [{ id: 'Blur', settings: { radius: [p(20, 1), p(60, 2)] }, strength: 1 }]);
    for (const next of [setLength(own, id, 60), trimEnd(own, id, 110)]) expect(drawn(next, 50, 110)).toEqual(drawn(own, 50, 110)); // prettier-ignore
    expect(drawn(setLength(own, id, 200), 50, 150)).toEqual(drawn(own, 50, 150));
    expect(drawn(trimStart(own, id, 90), 90, 150)).toEqual(drawn(own, 90, 150));
    // Out again, and all of it is there.
    expect(trimEnd(trimEnd(own, id, 90), id, 150)).toEqual(own);
    expect(trimStart(trimStart(own, id, 90), id, 50)).toEqual(own);
  });

  it('is gone through faster or slower with all of its movement', () => {
    const { project: bare, long } = files();
    const clip = add(bare, PICTURES, { media: long });
    const id = idOf(clip);
    const next = setMovement(clip, id, 'in', 0, 0.2);
    for (const speed of [200, 50, 130, 70, 400]) {
      const fast = setSpeed(next, id, speed);
      expect(kind(fast, id), `${speed}`).toEqual({ kind: 'in', by: 0.2 });
    }
    expect(values(setSpeed(next, id, 200), 'size', 0, 75)).toEqual([1, 1.1]);
    // Points of its own are at the same part of the file as before.
    const own = change(clip, id, { x: [p(30, 0), p(90, 0.6)] });
    expect(values(setSpeed(own, id, 200), 'x', 15, 30, 45)).toEqual([0, 0.3, 0.6]);
  });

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

  it('is cut in two with nothing seen of it, and the pieces trimmed as if it were whole', () => {
    const both = project;
    const own = change(project, id, { x: [p(0, 0, 'soft'), p(37, 1), p(80, 0.3, 'hold'), p(99, 0.4)] });
    for (const whole of [both, own])
      for (const at of [51, 87, 100, 149]) {
        const cut = split(whole, id, at);
        expect(cut).not.toBe(whole);
        expect(drawn(cut, 50, 150), `cut at ${at}`).toEqual(drawn(whole, 50, 150));
      }
    // What is left of a piece shows what it did: the movement is of the whole that there was, and not of the piece.
    const cut = split(both, id, 100);
    const second = idOf(cut);
    expect(drawn(trimEnd(cut, id, 80), 50, 80)).toEqual(drawn(both, 50, 80));
    const less = trimStart(cut, second, 120);
    expect(drawn(less, 120, 150)).toEqual(drawn(both, 120, 150));
    expect(drawn(trimEnd(less, second, 130), 120, 130)).toEqual(drawn(both, 120, 130));
    // One that is gone in to partway goes on from there.
    const closer = punch(both, id, 100, 2);
    expect(values(closer, 'size', 99, 100, 125)).toEqual([1.098, 2.2, 2.3]);
  });

  it('is one frame, and then longer again', () => {
    for (const one of KINDS) {
      const { project, id } = still();
      const next = setMovement(project, id, one, 50, 0.2);
      expect(setLength(setLength(next, id, 1), id, 100)).toEqual(next);
    }
    for (const kind of ['on', 'off'] as const) {
      const { project, id } = blurred();
      const next = setComing(project, id, 0, kind, 50);
      expect(setLength(setLength(next, id, 1), id, 100)).toEqual(next);
    }
  });

  it('gives its look to one of another length, all through that', () => {
    const { project: two, ids } = images([0, 100], [100, 140]);
    const [first, second] = ids as [string, string];
    const from = its(project, id);
    const next = lookLike(two, [first, second], from);
    expect(values(next, 'size', 0, 50, 100, 120)).toEqual([1, 1.1, 1, 1.1]);
    expect(kind(next, second)).toEqual({ kind: 'in', by: 0.2 });
    expect(coming(next, second)).toEqual({ kind: 'both', most: 0.8 });
    expect(lookLike(next, [first, second], from)).toBe(next);
    // Points of its own are given as they lie.
    const own = its(change(project, id, { x: [p(0, 0), p(80, 0.8)] }), id);
    expect(its(lookLike(two, [second], own), second).place.x).toEqual(own.place.x);
  });

  it('goes on moving for as long as it is held for a voice', () => {
    const { project: bare, image } = files();
    const script = addShot(bare, { says: 'One.' });
    const shot = idOf(script);
    const filmed = film(script, shot, image);
    const { item } = findItem(filmed, filmed.layers.find(({ id }) => id === PICTURES)!.items.find((one) => one.shot === shot)!.id)!; // prettier-ignore
    const moving = setMovement(filmed, item.id, 'in', item.at, 0.2);
    const file = addMedia(moving, { kind: 'sound', name: 'v', lasts: 24000, width: 0, height: 0, heard: true });
    const said = voicedInLine(file, shot, idOf(file), { by: ME, parts: [{ says: 'x', ends: 24000 }] });
    const now = its(said, item.id);
    expect(now.lasts).toBeGreaterThan(item.lasts + 60);
    expect(movementOf(now, 'wide')).toEqual({ kind: 'in', by: 0.2 });
    expect(now.place.size).toEqual([p(0, 1), { ...p(now.lasts, 1.2), ends: true }]);
  });
});

it('is as it was where nothing moves', () => {
  // A number is no point, so all that was made before is the very same through each of these.
  const { project, id } = blurred();
  const item = its(project, id);
  const numbers = (value: Varying) => typeof value === 'number';
  for (const next of [setLength(project, id, 70), trimStart(project, id, 70), split(project, id, 70)]) {
    const now = its(next, id);
    expect([now.place, now.opacity, now.effects]).toEqual([item.place, item.opacity, item.effects]);
    expect(Object.values(now.place).every(numbers)).toBe(true);
  }
});

it("leaves somebody's own points where they are, also where a cut has the last of them at the very end", () => {
  const { project, id } = still();
  const own = { x: [p(0, 0.3), p(50, 0.7)] };
  const cut = trimEnd(change(project, id, own), id, 100);
  const its = findItem(cut, id)!.item;
  expect(its.lasts).toBe(50);
  expect(movementOf(its, 'wide').kind).toBe('own');
  expect(findItem(trimEnd(cut, id, 150), id)!.item.place.x).toEqual(own.x);
});
it('goes on from what is ready-made with a point more, all of them in sight', () => {
  const { project, id } = still();
  const next = addPoint(setMovement(project, id, 'in', 50, 0.2), id, 'place', 80);
  expect(marksOf(findItem(next, id)!.item, 'place', 'wide').map(({ at }) => at)).toEqual([0, 30, 99]);
});
it('has a switch be so at all of the points', () => {
  const { project, id } = still();
  const strength = [p(0, 0), p(40, 1)];
  const worn = setEffects(project, id, [{ id: 'Grain', settings: { soft: 1 }, strength }]);
  const next = effectAt(worn, id, 0, { settings: { soft: 0 } }, { soft: 1 }, 70, true);
  expect(findItem(next, id)!.item.effects[0]).toEqual({ id: 'Grain', settings: { soft: 0 }, strength });
});

it('places a piece of what was cut in two without having it drift, and goes on being what it was', () => {
  const { project, id } = still();
  const cut = split(setMovement(project, id, 'in', 50, 0.2), id, 90);
  const after = idOf(cut);
  for (const one of [id, after]) {
    expect(movementOf(findItem(cut, one)!.item, 'wide')).toEqual({ kind: 'in', by: 0.2 });
    expect(findItem(placedAt(cut, one, { x: 0.8 }, false, 100), one)!.item.place.x).toBe(0.8);
  }
  // Made into points it has them where they are seen, worth what it was there.
  const own = findItem(setMovement(cut, after, 'own', 100), after)!.item;
  expect(own.place.size).toEqual([p(0, 1.08), p(59, 1.198)]);
});
it('leaves the points that somebody put in one shape alone, whatever moves in the others', () => {
  const { project, id } = still();
  const x = [p(0, 0.3), p(50, 0.7)];
  const tall = placed(setFrame(project, 'tall'), id, { x }, true);
  const next = setMovement(setFrame(tall, 'wide'), id, 'in', 50, 0.2);
  const its = findItem(next, id)!.item;
  expect(its.shapes!.tall!.place.x).toEqual(x);
  expect([movementOf(its, 'wide').kind, movementOf(its, 'tall').kind]).toEqual(['in', 'own']);
  // And points of how solid it is, put in the one, do not take the movement of the other away.
  const seen = findItem(placedAt(setFrame(next, 'tall'), id, { opacity: 0.5 }, false, 80), id)!.item;
  expect(movementOf(seen, 'wide').kind).toBe('in');
});
