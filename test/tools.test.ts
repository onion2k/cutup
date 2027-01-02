/** Fades, a sound taken off its picture and punching in, by numbers worked out by hand. */
import { describe, expect, it } from 'vitest';
import { heardIn } from '../src/core/at';
import {
  add,
  addLayer,
  addMedia,
  change,
  findItem,
  idOf,
  setJoin,
  setSpeed,
  split,
  trimEnd,
  trimStart,
} from '../src/core/edits';
import { mixing, type Sound } from '../src/core/mix';
import { lengthOf, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import {
  addCards,
  addEffect,
  addSound,
  missing,
  punch,
  scoreWith,
  setFades,
  setUnder,
  soundApart,
  withMusic,
  withoutSound,
} from '../src/core/tools';
import { addShot } from '../src/core/script';
import { voiced } from '../src/core/voice';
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
    // One that comes in from nothing after the cut is another shot, before which this one goes with no click.
    const plain = split(one, id, 50);
    expect(mixed(setFades(plain, idOf(plain), { in: 30 }), { [song]: 0.5 })[50 * 1600 - 1]).toBeLessThan(0.01);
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

describe('music under speech', () => {
  // Speech from 60 to 90 on the pictures, and music all through 200 on the sounds.
  const music = trimEnd(add(project, SOUNDS, { media: song }), `n${project.made + 1}`, 200);
  const both = trimEnd(add(music, PICTURES, { media: long }, 60), `n${music.made + 1}`, 90);
  const under = setUnder(both, SOUNDS, 0.25);
  const loud = { [song]: 0.4, [long]: 0.3 };
  it('is down before anyone speaks, waits, and comes up slowly', () => {
    const left = mixed(under, loud);
    // Nine frames down, fifteen of waiting, and eighteen up again, each half way at half of the way.
    for (const [at, is] of [
      [30, 0.4],
      [51, 0.4],
      [55.5, 0.25],
      [75, 0.4],
      [90, 0.1],
      [105, 0.1],
      [114, 0.25],
      [123, 0.4],
    ] as const)
      // prettier-ignore
      expect(frame(left, at), `${at}`).toBeCloseTo(is, 5);
    expect(differs(mixed(both, loud), mixed(setUnder(under, SOUNDS, undefined), loud))).toBe(-1);
  });
  it('makes way for what is loud enough to be speech, and not for what does so itself, or is shut off', () => {
    const same = (project: Project, loud: Record<string, number>) => frame(mixed(project, loud), 100);
    expect(same(under, { ...loud, [long]: 0.019 })).toBeCloseTo(0.4, 5);
    expect(same(under, { ...loud, [long]: 0.021 })).toBeCloseTo(0.1, 5);
    expect(same(change(under, idOf(both), { volume: 0 }), loud)).toBeCloseTo(0.4, 5);
    expect(same(setUnder(under, SOUNDS, 0), loud)).toBe(0);
    // Two that make way take no notice of each other.
    const more = addLayer(music, 'sound');
    const two = setUnder(setUnder(add(more, idOf(more), { media: long }), SOUNDS, 0.25), idOf(more), 0.25);
    expect(same(two, { [song]: 0.4, [long]: 0.3 })).toBeCloseTo(0.7, 5);
  });
  it('is kept with its layer, and only of a sound layer', () => {
    const read = readProject(JSON.parse(writeProject(under)));
    expect('project' in read && read.project).toEqual(under);
    for (const none of [-1, 2, '1', null]) {
      const text = JSON.parse(writeProject(both)) as Project;
      Object.assign(text.layers[0]!, { under: none });
      Object.assign(text.layers[1]!, { under: 0.5 });
      expect(readProject(text)).toEqual({ project: both, problems: [] });
    }
    expect(setUnder(both, PICTURES, 0.5)).toBe(both);
    expect(setUnder(both, SOUNDS, NaN)).toBe(both);
    expect(setUnder(under, SOUNDS, 0.25)).toBe(under);
    expect(setUnder(both, SOUNDS, 7).layers[0]!.under).toBe(1);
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

describe('a sound that was made for the video', () => {
  const pictures = add(project, PICTURES, { media: long });
  const sounds = (from: Project) => from.layers.filter(({ kind }) => kind === 'sound').map(({ id, under }) => `${line(from, id)}${under === undefined ? '' : ' under'}`); // prettier-ignore
  it('is the music, in the place of what was, and not one after the other', () => {
    const first = scoreWith(pictures, song);
    expect(first).toEqual(addSound(pictures, song));
    const again = scoreWith(first, song);
    expect(sounds(again)).toEqual(['0-300 under']);
    expect(again.layers.flatMap(({ items }) => items).some(({ id }) => id === idOf(first))).toBe(false);
  });
  it('is the music beside an effect that is there already, which stays', () => {
    const one = addEffect(pictures, song, 90);
    // The song is of 1800 frames from there on.
    expect(sounds(one)).toEqual(['90-1890']);
    expect(sounds(scoreWith(one, song)).sort()).toEqual(['0-300 under', '90-1890']);
  });
  it('comes where the line is, never on the layer of the music, and on another where there is something', () => {
    const scored = scoreWith(pictures, song);
    const one = addEffect(scored, song, 30);
    expect(sounds(one).sort()).toEqual(['0-300 under', '30-1830']);
    // There are no more than two layers of sound.
    expect(addEffect(one, song, 1829)).toBe(one);
    expect(sounds(addEffect(one, song, 1830)).sort()).toEqual(['0-300 under', '30-1830 1830-3630']);
  });
  it('is not put in where there is no such file, or no room, which changes nothing', () => {
    expect(addEffect(pictures, 'gone', 0)).toBe(pictures);
    expect(scoreWith(pictures, 'gone')).toBe(pictures);
    let full = pictures;
    for (let i = 0; i < 9; i++) full = addEffect(full, song, 0);
    expect(addEffect(full, song, 0)).toBe(full);
    expect(scoreWith(full, song)).toBe(full);
  });
});

describe('music', () => {
  const pictures = add(project, PICTURES, { media: long });
  it('ends with the picture, fading, and makes way for speech', () => {
    const next = addSound(pictures, song);
    // The song is of 1800 frames, and the video of 300.
    expect(line(next, SOUNDS)).toBe('0-300');
    expect(lengthOf(next)).toBe(300);
    expect(its(next, idOf(next)).fades).toEqual({ in: 0, out: 60 });
    expect(next.layers.find(({ id }) => id === SOUNDS)!.under).toBe(0.25);
  });
  it('that is shorter than the picture is left whole', () => {
    const long = trimEnd(add(project, PICTURES, { media: image }), `n${project.made + 1}`, 3000);
    const next = addSound(long, song);
    expect(line(next, SOUNDS)).toBe('0-1800');
    expect(its(next, idOf(next)).fades).toBeUndefined();
  });
  it('is on a layer of its own beside a voice, which goes on as loud', () => {
    const file = addMedia(addShot(pictures, { says: 'a' }), { kind: 'sound', name: 'v', lasts: 3000, width: 0, height: 0, heard: true }); // prettier-ignore
    const said = voiced(file, `n${pictures.made + 1}`, idOf(file), { by: 'me', parts: [{ says: 'a', ends: 3000 }] });
    const next = addSound(said, song);
    const sounds = next.layers.filter(({ kind }) => kind === 'sound');
    expect(sounds.map(({ under }) => under)).toEqual([undefined, 0.25]);
    expect(sounds.map(({ items }) => items.length)).toEqual([1, 1]);
  });
  it('is a sound like any other with nothing to see, or where there is some already', () => {
    expect(addSound(project, song)).toEqual(add(project, SOUNDS, { media: song }));
    const twice = addSound(addSound(pictures, song), song);
    expect(line(twice, SOUNDS)).toBe('0-300 300-2100');
    expect(addSound(pictures, 'n999')).toBe(pictures);
    const none = { ...pictures, layers: pictures.layers.filter(({ kind }) => kind === 'picture') };
    expect(line(addSound(none, song), `n${none.made + 1}`)).toBe('0-300');
  });
  it('goes on ending with the picture as that is made shorter or longer, as far as its file goes', () => {
    const with_ = addSound(pictures, song);
    const clip = its(pictures, idOf(pictures)).id;
    const shorter = withMusic(with_, trimEnd(with_, clip, 200));
    expect(line(shorter, SOUNDS)).toBe('0-200');
    const longer = withMusic(shorter, add(shorter, PICTURES, { media: image }));
    expect(line(longer)).toBe('0-200 170-290');
    expect(line(longer, SOUNDS)).toBe('0-290');
    // The song is over at 1800, goes no farther, and is cut again where the picture ends before that.
    const still = trimEnd(longer, idOf(longer), 3000);
    const most = withMusic(longer, still);
    expect(line(most, SOUNDS)).toBe('0-1800');
    expect(line(withMusic(most, trimEnd(most, idOf(longer), 1000)), SOUNDS)).toBe('0-1000');
  });
  it('that somebody had end elsewhere is left there, as is a sound that is no music', () => {
    const with_ = addSound(pictures, song);
    const clip = its(pictures, idOf(pictures)).id;
    const own = trimEnd(with_, idOf(with_), 120);
    expect(line(withMusic(own, trimEnd(own, clip, 200)), SOUNDS)).toBe('0-120');
    const loud = setUnder(with_, SOUNDS, undefined);
    expect(line(withMusic(loud, trimEnd(loud, clip, 200)), SOUNDS)).toBe('0-300');
    const gone = trimEnd(with_, clip, 200);
    expect(withMusic(gone, gone)).toBe(gone);
  });
});

describe('a title and credits', () => {
  const cards = (from: Project) =>
    from.layers.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'title' ? [what.style] : [])));
  it('come before and after all there is, and only what is not there comes', () => {
    const clip = add(project, PICTURES, { media: long });
    const done = addCards(clip);
    expect(cards(done)).toEqual(['title', 'credits']);
    expect(line(done)).toBe('0-120 120-420 390-510');
    expect(missing(done)).toEqual([]);
    expect(addCards(done)).toBe(done);
    const half = { ...done, layers: done.layers.map((layer) => ({ ...layer, items: layer.items.slice(1) })) };
    expect(missing(half)).toEqual(['title']);
    expect(cards(addCards(half))).toEqual(['title', 'credits']);
  });
  it('are not missed where there is nothing yet', () => {
    expect(addCards(project)).toBe(project);
  });
});

it('leaves out the sound of some layers, and nothing else of them', () => {
  const all = files();
  const music = addSound(add(all.project, PICTURES, { media: all.long }), all.song);
  const ids = music.layers.map(({ id }) => id);
  const loud = (project: Project) =>
    heardIn(project)
      .filter(({ volume }) => volume !== 0)
      .map(({ media }) => media);
  expect(loud(music).sort()).toEqual([all.long, all.song].sort());
  const without = withoutSound(music, [SOUNDS]);
  expect(loud(without)).toEqual([all.long]);
  expect([line(without), lengthOf(without)]).toEqual([line(music), lengthOf(music)]);
  // A video is seen all the same, and loses its sound alone.
  expect(loud(withoutSound(music, [PICTURES]))).toEqual([all.song]);
  expect(loud(withoutSound(music, ids))).toEqual([]);
  // Where nothing was to be heard it is the very same project.
  for (const none of [[], ['gone']]) expect(withoutSound(music, none)).toBe(music);
  const still = add(all.project, PICTURES, { media: all.image });
  expect(withoutSound(still, [PICTURES, SOUNDS])).toBe(still);
});
