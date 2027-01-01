/** The colours of a whole video: which look there is over what, how a clip is measured, and what evening out makes of it. */
import { describe, expect, it } from 'vitest';
import { layersAt, type Shown } from '../src/core/at';
import { checksOf } from '../src/core/checks';
import { kept, wear } from '../src/core/dress';
import { add, addCard, addMedia, addMediaAs, idOf, removeMedia, setEffects } from '../src/core/edits';
import { faceOf } from '../src/core/face';
import * as grading from '../src/core/grading';
import { USUAL_PACK, type Packed } from '../src/core/pack';
import { setGrade as packGrade } from '../src/core/packing';
import type { Project, Tone } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { curveAt } from '../src/draw/curve';
import { EFFECTS } from '../src/draw/effects';
import { files, PICTURES } from './scene';

const { GRADE, gradeBy, gradeOf, GRADES, NEUTRAL, NO_GRADE, OTHER, eveningOf, putTones, setEvened, setGrade, setUngraded, toneOf, unmeasured } = grading; // prettier-ignore
const at = (project: Project, frame: number): Shown => {
  const [seen] = layersAt(project, frame);
  return 'one' in seen! ? seen.one : seen!.from;
};
const pack: Packed = { ...USUAL_PACK, from: { id: 'one', name: 'One', made: 1, files: {} }, media: [], grade: gradeBy('faded', 0.5) }; // prettier-ignore

/** Clips one after another, each measured so, and their files. */
function clips(...tones: (Tone | undefined)[]) {
  let { project } = files();
  const ids: string[] = [];
  for (const tone of tones) {
    project = addMedia(project, { kind: 'video', name: `clip ${ids.length + 1}`, lasts: 3000, width: 160, height: 96, heard: false, ...(tone ? { tone } : {}) }); // prettier-ignore
    ids.push(idOf(project));
    project = add(project, PICTURES, { media: ids.at(-1)! }, 8000);
  }
  return { project, ids };
}
const doneTo = (project: Project, id: string) => {
  const its = eveningOf(project, id);
  if (typeof its !== 'object') return its;
  const { exposure, warmth, tint } = its.settings;
  return [exposure, warmth, tint];
};

describe('the look over a whole video', () => {
  it('has every number that the shader has, and none beside', () => {
    const { settings } = EFFECTS.get(GRADE)!;
    expect(Object.keys(NEUTRAL).sort()).toEqual(settings.flatMap(({ keys }) => keys).sort());
    for (const [id, { settings: its }] of Object.entries(GRADES))
      for (const { keys, least, most } of settings)
        for (const key of keys) expect(its[key]! >= least && its[key]! <= most, `${id}: ${key}`).toBe(true);
  });
  it('is on clips and pictures after their own effects, and not on cards', () => {
    const { project, image } = files();
    const pictured = add(project, PICTURES, { media: image }, 0);
    const own = setEffects(pictured, idOf(pictured), [{ id: 'Blur', settings: {}, strength: 1 }]);
    const next = setGrade(own, gradeBy('warm', 0.4));
    expect(at(next, 0).effects.map(({ id, strength }) => [id, strength])).toEqual([['Blur', 1], [GRADE, 0.4]]); // prettier-ignore
    expect(at(setUngraded(next, idOf(pictured), true), 0).effects.map(({ id }) => id)).toEqual(['Blur']);
    expect(at(setGrade(next, gradeBy('warm', 0)), 0).effects).toHaveLength(1);
    const card = setGrade(addCard(project, 'title', 0), gradeBy('warm'));
    expect(at(card, 40).effects).toEqual([]);
    expect(setUngraded(card, idOf(card), true)).toBe(card);
  });
  it('is as the pack has it, but where the video says otherwise', () => {
    const { project } = files();
    const worn = wear(project, pack, {});
    expect(gradeOf(worn)).toEqual(pack.grade);
    const none = setGrade(worn, undefined);
    expect([none.grade, gradeOf(none)]).toEqual([NO_GRADE, undefined]);
    // What the pack says anyway is left to it.
    expect(setGrade(none, pack.grade)).toEqual(worn);
    expect(setGrade(worn, pack.grade)).toBe(worn);
    expect(gradeOf(setGrade(worn, gradeBy('mono')))).toEqual(gradeBy('mono'));
    expect(setGrade(project, undefined)).toBe(project);
    expect(setGrade(worn, { ...gradeBy('mono'), strength: 2 })).toBe(worn);
  });
  it('goes into the pack that is kept from a video, and out of it again', () => {
    const { project } = files();
    const worn = wear(project, pack, {});
    expect(kept(setGrade(worn, gradeBy('cool')), pack).pack.grade).toEqual(gradeBy('cool'));
    expect('grade' in kept(setGrade(worn, undefined), pack).pack).toBe(false);
    expect('grade' in packGrade(pack, undefined)).toBe(false);
    const read = readPack(JSON.parse(writePack(pack)));
    expect('pack' in read && read.pack).toEqual(pack);
  });
  it('is read as it was written, and left out where it cannot be', () => {
    const { project } = clips({ light: 10 }, { light: 90, warmth: 5, tint: 0 });
    const [one] = project.media.filter(({ kind }) => kind === 'video').slice(-1);
    const whole = setEvened(setGrade(project, gradeBy('night', 0.3)), { to: one!.id });
    const read = (value: object) => {
      const its = readProject(JSON.parse(JSON.stringify(value)));
      return 'project' in its ? its.project : expect.fail('it was refused');
    };
    expect(read(JSON.parse(writeProject(whole)) as object)).toEqual(whole);
    for (const grade of [7, {}, { id: 'Grade', strength: 3 }, { id: '', strength: 1 }, { id: 'Grade', strength: '1' }])
      expect('grade' in read({ ...whole, grade }), JSON.stringify(grade)).toBe(false);
    // Of one that is gone, or no clip, they are evened out with each other.
    for (const to of ['n999', 'n5', 4]) expect(read({ ...whole, evened: { to } }).evened).toEqual({});
    for (const tone of [7, { light: 1.5 }, { warmth: 1 }, { light: 9999 }])
      expect('tone' in read({ ...whole, media: [{ ...one, tone }], layers: [] }).media[0]!, JSON.stringify(tone)).toBe(false); // prettier-ignore
    expect(read({ ...whole, media: [{ ...one, tone: { light: 1, warmth: 4 } }], layers: [] }).media[0]!.tone).toEqual({ light: 1 }); // prettier-ignore
  });
});

describe('evening out', () => {
  /** So many dots of one colour. */
  const dots = (...all: [number, number, number][]) => all.flatMap((colour) => [...colour, 255]);
  it('measures how light it is and which way its greys lean', () => {
    // Half as light as can be is 186 of 255, as 0.5 to the 1 / 2.2 is 0.7297. A stop from there is a third, or two thirds.
    expect(toneOf([dots([186, 186, 186])])).toEqual({ light: 0, warmth: 0, tint: 0 });
    expect(toneOf([dots([155, 155, 155])])!.light).toBeCloseTo(-100, -1);
    const warm = toneOf([dots([140, 128, 110])])!;
    expect(warm.warmth).toBeGreaterThan(40);
    expect(toneOf([dots([110, 128, 140])])!.warmth).toBe(-warm.warmth!);
    expect(toneOf([dots([128, 140, 128])])!.tint).toBeLessThan(-15);
    // Dark wood is no warm light and grass no green one, and black beside a tall clip is no part of it.
    expect(toneOf([dots([90, 60, 40])])).not.toHaveProperty('warmth');
    expect(toneOf([dots([20, 160, 30])])).not.toHaveProperty('tint');
    expect(toneOf([dots([0, 0, 0], [0, 0, 0], [128, 128, 128])])).toEqual(toneOf([dots([128, 128, 128])]));
    expect(toneOf([dots([0, 0, 0])])!.light).toBeLessThan(-1000);
    expect(toneOf([])).toBeUndefined();
  });
  it('brings each to those that are lit best, and to the colours in the middle, by no more than so far', () => {
    const { project, ids } = clips({ light: -100, warmth: 20, tint: 0 }, { light: 0, warmth: -20, tint: 0 }, { light: 40, warmth: 0, tint: 0 }); // prettier-ignore
    expect(ids.map((id) => doneTo(project, id))).toEqual([undefined, undefined, undefined]);
    const even = setEvened(project, {});
    expect(ids.map((id) => doneTo(even, id))).toEqual([
      [0.5, -0.2, 0],
      [-0.5, 0.2, 0],
      [-0.9, 0, 0],
    ]);
    const like = setEvened(project, { to: ids[0]! });
    expect(ids.map((id) => doneTo(like, id))).toEqual([undefined, [-1, 0.4, 0], [-1.4, 0.2, 0]]);
    const far = setEvened(clips({ light: -400, warmth: 90, tint: 60 }, { light: -219, warmth: -90, tint: -60 }).project, {}); // prettier-ignore
    expect(far.media.slice(-2).map(({ id }) => doneTo(far, id))).toEqual([
      [1.5, -0.5, -0.35],
      [0, 0.5, 0.35],
    ]);
    // One at night does not have the others darker, and no lamp is as blue as that.
    const night = clips({ light: -200, warmth: 10, tint: 0 }, { light: -220, warmth: 0, tint: 0 }, { light: -480, warmth: -130, tint: 0 }); // prettier-ignore
    const all = setEvened(night.project, {});
    expect(night.ids.map((id) => doneTo(all, id))).toEqual([
      [-0.1, -0.1, 0],
      [0.1, 0, 0],
      [1.5, 0, 0],
    ]);
  });
  it('leaves alone what is of another kind, what is by itself, and what is to keep its colours', () => {
    const { project, ids } = clips({ light: 0 }, { light: 10 }, { light: 20 + OTHER });
    const even = setEvened(project, {});
    expect(doneTo(even, ids[2]!)).toBe('other');
    expect(layersAt(even, 65).flatMap((one) => ('one' in one ? one.one.effects : []))).toEqual([]);
    const alone = setEvened(clips({ light: 50 }).project, {});
    expect(doneTo(alone, alone.media.at(-1)!.id)).toBeUndefined();
    // One that keeps its colours says nothing of what the others are to be either.
    const item = even.layers[1]!.items.find(({ what }) => 'media' in what && what.media === ids[1])!;
    const kept = setUngraded(even, item.id, true);
    expect(ids.map((id) => doneTo(kept, id))).toEqual([undefined, [-0.1, 0, 0], 'other']);
    expect(at(kept, item.at + 5).effects).toEqual([]);
    // Of two that are of two kinds neither is brought half way to the other.
    const two = setEvened(clips({ light: 0 }, { light: OTHER + 1 }).project, {});
    expect(two.media.slice(-1).map(({ id }) => doneTo(two, id))).toEqual(['other']);
    expect(layersAt(two, 5).flatMap((one) => ('one' in one ? one.one.effects : []))).toEqual([]);
  });
  it('waits for what is not measured yet, which is said before it is saved', () => {
    const { project, ids } = clips({ light: 0 }, undefined);
    expect(unmeasured(project)).toEqual([]);
    const even = setEvened(project, {});
    expect(unmeasured(even).map(({ id }) => id)).toEqual([ids[1]]);
    expect(checksOf(even).map(({ words }) => words)).toContain('“clip 2” is not evened out with the others yet.');
    const done = putTones(
      even,
      new Map([
        [ids[1]!, { light: 100 }],
        ['n999', { light: 1 }],
      ]),
    );
    expect(ids.map((id) => doneTo(done, id))).toEqual([undefined, [-1, 0, 0]]);
    expect(putTones(done, new Map([[ids[1]!, { light: 7 }]]))).toBe(done);
    expect(checksOf(done).some(({ words }) => words.includes('evened'))).toBe(false);
  });
  it('goes on with each other once the clip they were to be like is gone', () => {
    const { project, ids } = clips({ light: 0 }, { light: 100 });
    expect(removeMedia(setEvened(project, { to: ids[0]! }), ids[0]!).evened).toEqual({});
    expect(setEvened(project, { to: 'n999' })).toBe(project);
    // A file by itself, on no layer, can be what they are to be like.
    const more = addMediaAs(project, { kind: 'video', name: 'x', lasts: 3000, width: 9, height: 9, heard: false, tone: { light: 100 } }, 'n90'); // prettier-ignore
    expect(doneTo(setEvened(more, { to: 'n90' }), ids[0]!)).toEqual([1, 0, 0]);
  });
  it('is in the picture a project is known by, which has only one of its clips', () => {
    const { project } = clips({ light: 100 }, { light: 0 });
    const even = setGrade(setEvened(project, {}), gradeBy('warm'));
    const face = faceOf(even)!;
    expect(at(face.project, face.frame)).toEqual(at(even, face.frame));
    expect(at(even, face.frame).effects).toHaveLength(2);
  });
});

it('draws a curve through its points, straight where none is moved, and never past two that are level', () => {
  for (const x of [0, 0.1, 0.5, 0.8, 1]) expect(curveAt([0, 0, 0, 0], x)).toBeCloseTo(x, 12);
  const points = [0.1, -0.1, 0.1, -0.2];
  points.forEach((off, i) => expect(curveAt(points, i / 3)).toBeCloseTo(off + i / 3, 12));
  const level = Array.from({ length: 21 }, (_, i) => curveAt([0.3, 0, -1 / 3, 0], 1 / 3 + i / 60));
  expect(Math.max(...level) - Math.min(...level)).toBeLessThan(1e-9);
});
