/** The beats of a project, and where its music changes: which are heard at which frame of the video, worked out by hand, and what is changed of them. */
import { describe, expect, it } from 'vitest';
import { add, change, findItem, idOf, move, setSpeed, trimStart } from '../src/core/edits';
import { beatsFrom, beatsOn, half, later, putHeard, rateOf, twice, unheard } from '../src/core/onbeat';
import { fewer, markedOf, more, turnsFrom, turnsOn } from '../src/core/onturn';
import type { Beats, Project, Turns } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { soundApart } from '../src/core/tools';
import { telling } from '../src/core/telling';
import { beatsShown, caughtOn } from '../src/page/scale';
import { files, PICTURES, SOUNDS } from './scene';

/** Two a second, from half a second on, the second of them the first of a bar. */
const TWO: Beats = { at: Array.from({ length: 20 }, (_, i) => 1500 + i * 1500), bar: 1 };
/** Three changes that are marked, at 1, 4 and 6 seconds, and two that are not. */
const TURNS: Turns = { at: [3000, 9000, 12000, 15000, 18000], size: [150, 60, 300, 80, 150], marked: 3 };
function music(beats: Beats | null = TWO, turns: Turns = TURNS) {
  const { project, song, long } = files();
  const laid = add(project, SOUNDS, { media: song });
  const of = (from: Project) => from.media.find(({ id }) => id === song)!.beats;
  return {
    project: beats ? putHeard(laid, new Map([[song, { beats, turns }]])) : laid,
    song,
    long,
    id: idOf(laid),
    of,
  };
}
const back = (project: Project) => {
  const read = readProject(JSON.parse(writeProject(project)));
  if (!('project' in read)) throw new Error('refused');
  return read.project;
};
const ats = (project: Project, id: string) => beatsOn(project, findItem(project, id)!.item).map(({ at }) => at);

describe('where they are heard', () => {
  it('is by their places in the file, and which begin a bar is known, and four', () => {
    const { project, id } = music();
    const all = beatsOn(project, findItem(project, id)!.item);
    expect(all.slice(0, 7).map(({ at, each }) => [at, each])).toEqual([[15, 1], [30, 16], [45, 1], [60, 1], [75, 1], [90, 4], [105, 1]]); // prettier-ignore
    expect(all[17]).toEqual({ at: 270, each: 16 });
  });
  it('goes along as the music is moved, trimmed or made faster', () => {
    const { project, id } = music();
    expect(ats(move(project, id, 100), id).slice(0, 2)).toEqual([115, 130]);
    // Of what is cut off none is heard, and the rest stays where it was.
    expect(ats(trimStart(project, id, 40), id).slice(0, 2)).toEqual([45, 60]);
    expect(ats(setSpeed(project, id, 200), id).slice(0, 3)).toEqual([8, 15, 23]);
  });
  it('is nowhere for a picture', () => {
    const { project, long } = music();
    const next = add(project, PICTURES, { media: long });
    expect(ats(next, idOf(next))).toEqual([]);
  });
});

describe('which files are listened to', () => {
  it('is those on a sound layer that nobody speaks in, once', () => {
    const { project, song, long, id } = music(null);
    const names = (from: Project) => unheard(from).map(({ id }) => id);
    expect(names(files().project)).toEqual([]);
    expect(names(project)).toEqual([song]);
    expect(names(change(project, id, { volume: 0 }))).toEqual([song]);
    const both = add(project, PICTURES, { media: long });
    expect(names(both)).toEqual([song]);
    expect(names(soundApart(both, idOf(both)))).toEqual([long, song]);
    const as = (more: object) => ({ ...project, media: project.media.map((one) => (one.id === song ? { ...one, ...more } : one)) }); // prettier-ignore
    expect(names(as({ voice: { by: 'me', parts: [] } }))).toEqual([]);
    expect(names(as({ cue: { of: 'pop', hit: 0, gain: 100 } }))).toEqual([]);
    // That there are none is known too.
    const none = { beats: { at: [], bar: 0 }, turns: { at: [], size: [], marked: 0 } };
    expect(names(putHeard(project, new Map([[song, none]])))).toEqual([]);
  });
  it('leaves what is there, as somebody may have changed it', () => {
    const { project, song } = music();
    const other = new Map([[song, { beats: { at: [1], bar: 0 }, turns: { at: [1], size: [1], marked: 1 } }]]);
    expect(putHeard(project, other)).toBe(project);
    // One that was listened to by a version that heard no changes is again, and its beats stay as they are.
    const old = {
      ...project,
      media: project.media.map((one) => (one.id === song ? { ...one, turns: undefined } : one)),
    };
    expect(unheard(old).map(({ id }) => id)).toEqual([song]);
    const now = putHeard(old, other).media.find(({ id }) => id === song)!;
    expect([now.beats, now.turns]).toEqual([TWO, other.get(song)!.turns]);
  });
});

it('what was found is put in the places of the file, in order and within it', () => {
  expect(beatsFrom({ at: [0, 0.5, 0.5001, 1, 99], bar: 3 }, 6000)).toEqual({ at: [0, 1500, 3000], bar: 2 });
  expect(beatsFrom(undefined, 6000)).toEqual({ at: [], bar: 0 });
});

describe('counted otherwise', () => {
  it('there are twice or half as many, and a bar begins where one did', () => {
    const { project, song, of } = music();
    expect(rateOf(of(project)!)).toBe(120);
    const more = twice(project, song);
    expect([of(more)!.at.slice(0, 4), of(more)!.bar, rateOf(of(more)!)]).toEqual([[1500, 2250, 3000, 3750], 2, 240]);
    expect(of(half(more, song))).toEqual(of(project));
    const less = half(project, song);
    expect([of(less)!.at.slice(0, 3), of(less)!.bar, rateOf(of(less)!)]).toEqual([[3000, 6000, 9000], 0, 60]);
    // Nearer than a fifth of a second they are of no use, and of a few there are no fewer.
    expect(twice(more, song)).toBe(more);
    const few = music({ at: [0, 1000, 2000], bar: 0 });
    expect(half(few.project, few.song)).toBe(few.project);
  });
  it('a bar begins one later, and after four times as it did', () => {
    const { project, song, of } = music();
    const bars = [1, 2, 3, 4].map((times) => of(Array.from({ length: times }).reduce((from: Project) => later(from, song), project))!.bar); // prettier-ignore
    expect(bars).toEqual([2, 3, 0, 1]);
  });
  it('is nothing where there are none', () => {
    const { project, song } = music({ at: [], bar: 0 });
    for (const how of [twice, half, later]) expect(how(project, song)).toBe(project);
    expect(rateOf({ at: [], bar: 0 })).toBeUndefined();
    expect(rateOf({ at: [5], bar: 0 })).toBeUndefined();
  });
});

describe('kept', () => {
  it('they are as they were, and so is that there are none', () => {
    for (const beats of [TWO, { at: [], bar: 0 }]) {
      const { project, of } = music(beats);
      expect(of(back(project))).toEqual(beats);
    }
  });
  it.each([7, {}, { at: [] }, { at: 'x', bar: 0 }, { at: [1, 1], bar: 0 }, { at: [2, 1], bar: 0 }, { at: [1.5], bar: 0 }, { at: [-1], bar: 0 }, { at: [1], bar: 1 }, { at: [1e9], bar: 0 }, { at: Array.from({ length: 5001 }, (_, i) => i), bar: 0 }])('what cannot be read, number %#, is listened to again', (beats) => {
    const { project, of } = music(beats as Beats);
    const read = back(project);
    expect(of(read)).toBeUndefined();
    expect(unheard(read)).toHaveLength(1);
  }); // prettier-ignore
});

it('an assistant is told how fast music goes and when its bars begin, or that it has no beat', () => {
  const told = (project: Project) => JSON.stringify(telling(project));
  expect(told(music().project)).toContain('"changes":[1,4,6],"beat":{"a_minute":120,"bars":[1,3,5,7,9]}');
  expect(told(music({ at: [], bar: 0 }).project)).toContain('"beat":"none that is clear"');
});

describe('on the timeline', () => {
  const beats = (project: Project, id: string) => beatsOn(project, findItem(project, id)!.item);
  it('only so many are marked as leave room between them', () => {
    const { project, id } = music();
    const shown = (scale: number) => beatsShown(beats(project, id), scale).map(({ at }) => at);
    expect(shown(1.1)).toHaveLength(20);
    expect(shown(1)).toEqual([30, 90, 150, 210, 270]);
    expect(shown(0.25)).toEqual([30, 270]);
    expect(shown(0.05)).toEqual([]);
  });
  it('an edge is caught before a change, that before a beat, and a beat from nearer', () => {
    // At two pixels a frame an edge or a change catches from 4 frames off, and a beat from 3.
    const by = (at: number, edges: number[], turns: number[], beats: number[]) => caughtOn([at], edges, { turns, beats }, 2); // prettier-ignore
    expect(by(103, [100], [104], [104])).toBe(-3);
    expect(by(103, [90], [107], [104])).toBe(4);
    expect(by(103, [90], [108], [105])).toBe(2);
    expect(by(103, [90], [], [107])).toBe(0);
    expect(by(100, [100], [101], [101])).toBe(0);
  });
});

describe('where music changes', () => {
  const turned = (project: Project, id: string) => turnsOn(project, findItem(project, id)!.item);
  it('is kept in the places of the file, with a mark for each that is worth one', () => {
    const found = [{ at: 1, size: 1 }, { at: 1.001, size: 5 }, { at: 2, size: 0.994 }, { at: 3, size: 900 }, { at: 99, size: 3 }]; // prettier-ignore
    expect(turnsFrom(found, 9000)).toEqual({ at: [3000, 3003, 6000, 9000], size: [100, 500, 99, 10000], marked: 3 });
    expect(turnsFrom([], 9000)).toEqual({ at: [], size: [], marked: 0 });
  });
  it('is marked for those that stand out most, in order, as many as are asked for', () => {
    expect(markedOf(TURNS)).toEqual([3000, 12000, 18000]);
    expect(markedOf({ ...TURNS, marked: 2 })).toEqual([3000, 12000]);
    const { project, song } = music();
    const marked = (from: Project) => from.media.find(({ id }) => id === song)!.turns!.marked;
    expect(marked(more(project, song))).toBe(5);
    expect(more(more(project, song), song)).toEqual(more(project, song));
    expect(marked(fewer(project, song))).toBe(2);
    const none = [1, 2, 3].reduce((from) => fewer(from, song), project);
    expect(marked(none)).toBe(0);
    expect(fewer(none, song)).toBe(none);
    expect(marked(more(none, song))).toBe(1);
    expect(more(project, 'n9999')).toBe(project);
  });
  it('goes along as the music is moved, trimmed or made faster', () => {
    const { project, id, long } = music();
    expect(turned(project, id)).toEqual([30, 120, 180]);
    expect(turned(move(project, id, 100), id)).toEqual([130, 220, 280]);
    expect(turned(trimStart(project, id, 40), id)).toEqual([120, 180]);
    expect(turned(setSpeed(project, id, 200), id)).toEqual([15, 60, 90]);
    const next = add(project, PICTURES, { media: long });
    expect(turned(next, idOf(next))).toEqual([]);
  });
  it('is kept, and what of it cannot be read is listened for again, with the beats as they were', () => {
    const read = (turns: unknown) => back(music(TWO, turns as Turns).project).media.find(({ beats }) => beats)!;
    expect(read(TURNS).turns).toEqual(TURNS);
    for (const wrong of [
      7,
      {},
      { ...TURNS, marked: 6 },
      { ...TURNS, marked: -1 },
      { ...TURNS, size: [1] },
      { ...TURNS, size: [1, 2, 3, 4, 'x'] },
      { ...TURNS, size: [0, 1, 1, 1, 1] },
      { ...TURNS, at: [5, 4, 3, 2, 1] },
      { at: Array.from({ length: 1001 }, (_, i) => i), size: Array.from({ length: 1001 }, () => 1), marked: 0 },
    ]) {
      // prettier-ignore
      expect(read(wrong).turns).toBeUndefined();
      expect(read(wrong).beats).toEqual(TWO);
    }
  });
});
