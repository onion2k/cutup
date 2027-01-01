/** A video begun as another was, and its empty places filled, on projects whose frames were worked out by hand. */
import { describe, expect, it } from 'vitest';
import { again, USUALLY } from '../src/core/again';
import { layersAt, seenAt } from '../src/core/at';
import { backdropsIn } from '../src/core/backdrop';
import { checksOf, gapsIn, momentsOf } from '../src/core/checks';
import { add, addCard, addLayer, addMedia, change, idOf, setEffects, setJoin, setLength, setSpeed, setTitle, split, trimEnd } from '../src/core/edits'; // prettier-ignore
import { copied, pasted } from '../src/core/blocks';
import { files, line, PICTURES, SOUNDS } from './scene';
import { endOf, lengthOf, type Item, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot, changeShot, pasteShots } from '../src/core/script';
import { fill, film, firstEmpty, lineUp, nextToFilm, setShot } from '../src/core/shots';
import { planOf, titledAfter } from '../src/core/plan';
import { stepsOf } from '../src/core/steps';
import { addSound, punch, withMusic } from '../src/core/tools';
import { ME, voiced } from '../src/core/voice';
import { begunFrom, waits } from '../src/page/anew';
import { addMark } from '../src/core/marks';
import { addZoom } from '../src/core/zoom';
import { broken, frozen } from './rules';

const ALL = { music: true, clips: true, pictures: true, words: true };
const items = (project: Project, layer = PICTURES) => project.layers.find(({ id }) => id === layer)!.items;
const empties = (project: Project) =>
  project.layers.flatMap(({ items }) => items.filter(({ what }) => what.kind === 'empty'));
const sound = (project: Project) =>
  fine(addMedia(project, { kind: 'sound', name: 'said', lasts: 9000, width: 0, height: 0, heard: true }));
/** It breaks no rule, and is the same once it is written and read. */
function fine(project: Project): Project {
  expect(broken(project)).toEqual([]);
  expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
  return frozen(project);
}

/** A title, a clip of 3 s for each of two shots, an image of a second for none, music under it, and a voice for the first shot. */
function scene() {
  const { project, long, short, image, song } = files();
  let all = addShot(project, { says: 'We built a thing. It broke.', sees: 'The thing' });
  const one = idOf(all);
  all = addShot(all, { says: 'Then we fixed it.' });
  const two = idOf(all);
  all = film(film(all, one, long), two, long);
  for (const { id, what } of items(all)) if (what.kind === 'video') all = trimEnd(all, id, items(all).find((its) => its.id === id)!.at + 90); // prettier-ignore
  all = lineUp(all, { cards: false });
  all = addSound(all, song);
  const said = sound(all);
  all = voiced(said, one, idOf(said), { by: ME, parts: [{ says: 'We built a thing.', ends: 9000 }] });
  return { project: fine(all), long, short, image, song, one, two, voice: idOf(said) };
}

describe('a video that is started from another', () => {
  it('has its shape, cards, timing and music, with a place as long as each clip was', () => {
    const { project, song, one, two } = scene();
    const before = writeProject(project);
    const next = fine(again(project, USUALLY));
    expect(writeProject(project)).toBe(before);
    expect(line(next)).toBe(line(project));
    expect(items(next).map(({ what }) => what.kind)).toEqual(items(project).map(({ what }) => (what.kind === 'video' ? 'empty' : what.kind))); // prettier-ignore
    expect(empties(next).map(({ shot }) => shot)).toEqual([one, two]);
    expect(next.media.map(({ id }) => id)).toEqual([song]);
    expect(next.script).toEqual([
      { id: one, says: '', sees: 'The thing', like: 'We built a thing. It broke.' },
      { id: two, says: '', sees: '', like: 'Then we fixed it.' },
    ]);
    const words = (its: Project) => items(its).flatMap(({ what }) => (what.kind === 'title' ? [what.text] : []));
    expect(words(project)[0]).toBe('We built a thing');
    expect(words(next)).toEqual(['', ...words(project).slice(1)]);
  });

  it('keeps what each switch is for', () => {
    const { project, long, song, voice, one } = scene();
    const kept = (keeps: Partial<typeof ALL>) => fine(again(project, { ...USUALLY, music: false, ...keeps }));
    expect(kept({}).media).toEqual([]);
    expect(kept({ music: true }).media.map(({ id }) => id)).toEqual([song]);
    expect(empties(kept({ clips: true }))).toEqual([]);
    expect(kept({ clips: true }).media.map(({ id }) => id)).toContain(long);
    expect(kept({ words: true }).script).toEqual(project.script);
    expect(items(kept({ words: true }))[0]!.what).toEqual(items(project)[0]!.what);
    const copy = fine(again(project, ALL));
    expect(copy.media).toEqual(project.media.filter(({ id }) => id !== voice));
    expect(items(copy)).toEqual(items(project));
    expect(copy.layers.flatMap(({ items }) => items).some(({ what }) => 'media' in what && what.media === voice)).toBe(false); // prettier-ignore
    expect(copy.script).toEqual(project.script);
    expect(one).toBeTruthy();
  });

  it('has no captions, no words heard, no post, nothing that was let be and nothing measured', () => {
    const { project, long } = scene();
    const more: Project = { ...project, letBe: [{ check: 'hook', much: 0 }], post: { linkedin: 'About the first.', youtube: '' }, evened: { to: long }, media: project.media.map((one) => (one.id === long ? { ...one, tone: { light: 3 }, captions: [{ says: 'x', from: 0, to: 300 }], words: [{ says: 'x', from: 0, to: 300 }] } : one)) }; // prettier-ignore
    const copy = fine(again(fine(more), ALL));
    expect(copy.media.find(({ id }) => id === long)).toEqual(files().project.media.find(({ id }) => id === long));
    expect(copy.letBe).toBeUndefined();
    for (const keeps of [ALL, USUALLY]) expect('post' in again(more, keeps)).toBe(false);
    expect(copy.evened).toEqual({ to: long });
    expect(fine(again(more, USUALLY)).evened).toEqual({});
  });

  it('has no fade left on a sound that came out of a voice that is gone', () => {
    const { project, song } = files();
    const shot = addShot(project, { says: 'x' });
    const file = sound(shot);
    const said = voiced(file, idOf(shot), idOf(file), { by: ME, parts: [{ says: 'x', ends: 9000 }] });
    const layer = said.layers.find(({ items }) => items.length)!;
    const two = add(said, layer.id, { media: song }, 70);
    expect(items(two, layer.id)[1]!.transition).toBeDefined();
    expect(items(fine(again(fine(two), USUALLY)), layer.id).map(({ at, transition }) => [at, transition])).toEqual([[70, undefined]]); // prettier-ignore
  });

  it('has no zoom and no mark in an empty place, and those of a clip that is kept', () => {
    const { project, one } = scene();
    const clip = items(project).find(({ shot }) => shot === one)!;
    const near = fine(addZoom(project, clip.id, clip.at + 30, [0.5, 0.25, 0.25, 0.5]));
    const zooms = (its: Project) => items(its).find(({ shot }) => shot === one)!.zooms;
    expect(zooms(near)).toHaveLength(1);
    const drawn = addMark(near, items(near).find(({ shot }) => shot === one)!.id, items(near).find(({ shot }) => shot === one)!.at, { kind: 'box', from: [0.1, 0.1], to: [0.4, 0.4] }); // prettier-ignore
    const marks = (its: Project) => items(its).find(({ shot }) => shot === one)!.marks;
    expect(marks(drawn)).toHaveLength(1);
    expect(marks(fine(again(drawn, USUALLY)))).toBeUndefined();
    expect(marks(fine(again(drawn, ALL)))).toEqual(marks(drawn));
    expect(zooms(fine(again(near, USUALLY)))).toBeUndefined();
    expect(zooms(fine(again(near, ALL)))).toEqual(zooms(near));
    const begun = again(near, USUALLY);
    expect(addZoom(begun, clip.id, clip.at + 30, [0.5, 0.25, 0.25, 0.5])).toBe(begun);
  });

  it('has one place for the pieces of one clip, and two where another is between them', () => {
    const { project, two } = scene();
    const [, first, second] = items(project);
    const cut = fine(split(split(project, second!.id, second!.at + 20), second!.id, second!.at + 10));
    expect(items(cut).filter(({ shot }) => shot === two)).toHaveLength(3);
    expect(line(again(cut, USUALLY))).toBe(line(project));
    const other = setShot(cut, idOf(cut), first!.shot);
    expect(empties(again(other, USUALLY))).toHaveLength(4);
  });

  it('has a place for a shot that was only heard, as it would be black once the voice is gone', () => {
    const { project } = files();
    const shot = addShot(project, { says: 'Nothing filmed' });
    const file = sound(shot);
    const said = voiced(file, idOf(shot), idOf(file), { by: ME, parts: [{ says: 'x', ends: 9000 }] });
    expect(backdropsIn(said)).toEqual([{ from: 0, to: 90 }]);
    const next = fine(again(fine(said), USUALLY));
    expect(line(next)).toBe('0-90');
    expect(empties(next)[0]).toMatchObject({ shot: idOf(shot), what: { kind: 'empty', of: 'video' } });
  });

  it('can be of nothing but cards, of nothing at all, and of one that is itself half empty', () => {
    const { project } = files();
    expect(fine(again(project, USUALLY)).layers).toEqual(project.layers);
    const cards = addCard(project, 'title', 0);
    expect(line(again(cards, USUALLY))).toBe(line(cards));
    const { project: whole, long, one, two } = scene();
    const half = fine(film(again(whole, USUALLY), one, whole.media.find(({ id }) => id === long)!.id));
    expect(half).toBeTruthy();
    const begun = changeShot(again(whole, USUALLY), one, { says: 'New.' });
    expect(fine(again(begun, USUALLY)).script!.map(({ like }) => like)).toEqual(['New.', 'Then we fixed it.']);
    expect(empties(again(begun, USUALLY)).map(({ shot }) => shot)).toEqual([one, two]);
  });

  it('leaves a picture out, but for one that is of the pack', () => {
    const { project, image } = files();
    const shown = add(project, PICTURES, { media: image });
    expect(empties(again(shown, USUALLY))[0]!.what).toEqual({ kind: 'empty', of: 'image' });
    const from = { id: 'p', name: 'p', made: 1, files: { n1: image } };
    const pack = { colours: { paper: '#000000', ink: '#ffffff', accent: '#ff0000', second: '#00ff00', subject: '#0000ff' }, fonts: {}, always: {}, from }; // prettier-ignore
    const packed = { ...shown, pack } as Project;
    expect(fine(again(packed, USUALLY)).layers).toEqual(shown.layers);
  });
});

/** Two places of a second each, with a transition of ten frames between them, and another shot on a layer over the second. */
function places() {
  const { project, long, short, image } = files();
  let all = project;
  for (let i = 0; i < 3; i++) all = setLength(add(all, PICTURES, { media: image }), `n${all.made + 1}`, 60);
  all = setJoin(setJoin(all, items(all)[1]!.id, 10), items(all)[2]!.id, 0);
  const over = addLayer(all, 'picture');
  const strip = addCard(over, 'strip', 120, idOf(over));
  const next = again(strip, { ...USUALLY });
  // The files are there to fill them with, as they are once somebody chooses them.
  return { project: { ...next, media: project.media }, front: idOf(over), long, short, image };
}

describe('an empty place', () => {
  it('is never seen, and has the background of the pack whether or not anything is heard', () => {
    const { project } = places();
    fine(project);
    expect(line(project)).toBe('0-60 50-110 110-170');
    for (let frame = 0; frame < lengthOf(project); frame++) {
      expect(layersAt(project, frame).filter(({ layer }) => layer === PICTURES)).toEqual([]);
      expect(seenAt(project, frame)[0]!.layer).toBe('backdrop');
    }
    expect(gapsIn(project)).toEqual([]);
    expect(momentsOf(project)).toEqual([]);
  });

  it('has what is beside it seen whole for as long as that is there, in place of a transition with nothing', () => {
    const { project, long } = places();
    const [first] = items(project);
    const next = fine(fill(project, first!.id, long));
    expect(seenAt(next, 55).map((one) => ('one' in one ? one.one.what.kind : 'two'))).toEqual(['video']);
    expect(seenAt(next, 60).map(({ layer }) => layer)).toEqual(['backdrop']);
    const other = fine(fill(project, items(project)[1]!.id, long));
    expect(seenAt(other, 49).map(({ layer }) => layer)).toEqual(['backdrop']);
    expect(seenAt(other, 50).map((one) => ('one' in one ? one.one.what.kind : 'two'))).toEqual(['video']);
    expect(other.layers).not.toBe(project.layers);
    const both = fine(fill(next, items(next)[1]!.id, long));
    expect('from' in seenAt(both, 55)[0]!).toBe(true);
  });

  it('is an error before a video is saved, which leads to the first', () => {
    const { project, image } = places();
    const check = () => checksOf(project).filter(({ id }) => id === 'empty-place');
    expect(check()).toMatchObject([{ kind: 'error', much: 3, at: 0 }]);
    const one = fill(project, items(project)[0]!.id, image);
    expect(checksOf(one).find(({ id }) => id === 'empty-place')).toMatchObject({ much: 2, at: 50 });
    // It is said once, and not as black or as a background besides.
    expect(checksOf(project).filter(({ id }) => ['black', 'backdrop', 'picture'].includes(id))).toEqual([]);
  });

  it('can be cut, pasted and trimmed, and has no speed', () => {
    const { project } = places();
    const last = items(project)[2]!;
    const cut = fine(split(project, last.id, 130));
    expect(line(cut)).toBe('0-60 50-110 110-130 130-170');
    expect(setSpeed(project, last.id, 200)).toBe(project);
    expect(punch(project, last.id, 130)).toBe(project);
    expect(empties(fine(pasted(project, copied(project, [last.id]), 170)))).toHaveLength(4);
    expect(line(fine(trimEnd(project, last.id, 400)))).toBe('0-60 50-110 110-400');
  });
});

describe('filling a place', () => {
  it('gives the file all that the place had', () => {
    const { project, long } = places();
    const { id } = items(project)[1]!;
    let set = change(project, id, { x: 0.3, size: 0.5, volume: 0, fit: 'cover' });
    set = setEffects(set, id, [{ id: 'Blur', settings: {}, strength: 1 }]);
    const was = items(set)[1]!;
    const next = fine(fill(set, id, long));
    expect(items(next)[1]).toEqual({ ...was, what: { kind: 'video', media: long, from: 0, speed: 100 } });
    expect(items(next).filter((_, i) => i !== 1)).toEqual(items(set).filter((_, i) => i !== 1));
    // How a clip lies goes unsaid of a picture, and is as of any new one.
    expect(items(fill(project, id, long))[1]!.fit).toBe('fill');
  });

  it('makes the place as short as the file, and has what follows come sooner with what lies over it', () => {
    const { project, front, short } = places();
    const long = setLength(project, items(project)[0]!.id, 100);
    expect(line(long)).toBe('0-100 90-150 150-210');
    const at = items(long, front)[0]!.at;
    const next = fine(fill(long, items(long)[0]!.id, short));
    expect(line(next)).toBe('0-60 50-110 110-170');
    expect(items(next, front)[0]!.at).toBe(at - (at >= 90 ? 40 : 0));
  });

  it('has what follows wait until its shot is no longer heard, where the file is shorter than that', () => {
    const { project, one, two } = scene();
    const begun = again(project, { ...USUALLY, words: true });
    const said = sound(begun);
    const heard = fine(voiced(said, one, idOf(said), { by: ME, parts: [{ says: 'We built a thing.', ends: 6000 }] }));
    const brief = addMedia(heard, { kind: 'video', name: 'b', lasts: 3000, width: 9, height: 9, heard: false });
    const next = fine(film(brief, one, idOf(brief)));
    const voice = next.layers.flatMap(({ items }) => items).find(({ what }) => 'media' in what && what.media === idOf(said))!; // prettier-ignore
    const clip = items(next).find(({ shot }) => shot === one)!;
    const after = items(next).find(({ shot }) => shot === two)!;
    expect(endOf(clip)).toBeLessThan(endOf(voice));
    expect(after.at).toBe(endOf(voice));
  });

  it('has a file that is shorter than the transitions beside it', () => {
    const { project } = places();
    const second = items(project)[1]!.id;
    const joined = setJoin(project, items(project)[2]!.id, 20);
    expect(line(joined)).toBe('0-60 50-110 90-150');
    for (const frames of [1, 5, 10, 15, 25, 30]) {
      const made = addMedia(joined, { kind: 'video', name: 'b', lasts: frames * 100, width: 9, height: 9, heard: false }); // prettier-ignore
      const next = fine(fill(made, second, idOf(made)));
      const [a, b, c] = items(next) as [Item, Item, Item];
      expect([b.what.kind, b.lasts, endOf(a)]).toEqual(['video', frames, 60]);
      expect(b.at).toBeLessThanOrEqual(60);
      expect(c.at).toBeLessThanOrEqual(endOf(b));
    }
  });

  it('takes an image for a clip and a clip for an image, and nothing that is no picture', () => {
    const { project, long, image } = places();
    const { id } = items(project)[0]!;
    expect(items(fill(project, id, image))[0]!.what).toEqual({ kind: 'image', media: image });
    expect(items(fill(project, id, long))[0]!.what.kind).toBe('video');
    const song = sound(project);
    for (const [place, file] of [[id, idOf(song)], [id, 'n999'], ['n999', image]] as const) expect(fill(song, place, file)).toBe(song); // prettier-ignore
    const filled = fill(project, id, image);
    expect(fill(filled, id, long)).toBe(filled);
  });

  it('goes to the first place, in the order of the video', () => {
    const { project, image } = places();
    const at = (one: Project) => firstEmpty(one)?.at;
    expect(at(project)).toBe(0);
    const one = fill(project, firstEmpty(project)!.id, image);
    expect(at(one)).toBe(50);
    expect(at(files().project)).toBeUndefined();
  });

  it('goes to the place of its shot, which is not filmed until then', () => {
    const { project, long, one, two } = scene();
    const begun = again(project, { ...USUALLY, words: true });
    const next = { ...begun, media: [...begun.media, ...project.media.filter(({ id }) => id === long)] };
    const state = (its: Project) => stepsOf(its).find(({ id }) => id === 'clips')!.state;
    expect([nextToFilm(next)?.id, state(next)]).toEqual([one, '0 of 2 shots filmed']);
    expect(checksOf(next).find(({ id }) => id === 'shots')).toBeUndefined();
    const second = fine(film(next, two, long));
    expect(line(second)).toBe(line(next));
    expect(empties(second).map(({ shot }) => shot)).toEqual([one]);
    const both = film(second, one, long);
    expect([nextToFilm(both), state(both)]).toEqual([undefined, '2 of 2 shots filmed']);
    // And once more it is one more, as there is no place left.
    expect(items(film(both, one, long))).toHaveLength(items(both).length + 1);
    expect(planOf(next).find(({ kind }) => kind === 'chapter')!.spans).toHaveLength(1);
  });

  it('has music end with the picture still', () => {
    const { project, song, one } = scene();
    const begun = again(project, USUALLY);
    const long = fine(setLength(begun, empties(begun)[0]!.id, 300));
    const file = addMedia(withMusic(begun, long), { kind: 'video', name: 's', lasts: 3000, width: 9, height: 9, heard: false }); // prettier-ignore
    const next = withMusic(file, film(file, one, idOf(file)));
    const music = next.layers.flatMap(({ items }) => items).find(({ what }) => 'media' in what && what.media === song)!;
    expect(endOf(music)).toBe(Math.max(...items(next).map(endOf)));
  });
});

describe('the words of the one before', () => {
  it('go as something is said there, by typing or by pasting, and not as it is said what is seen', () => {
    const { project, one, two } = scene();
    const next = again(project, USUALLY);
    const like = (its: Project) => its.script!.map(({ like }) => !!like);
    expect(like(changeShot(next, one, { sees: 'x' }))).toEqual([true, true]);
    const typed = fine(changeShot(next, one, { says: 'N' }));
    expect(like(typed)).toEqual([false, true]);
    expect(like(changeShot(typed, one, { says: '' }))).toEqual([false, true]);
    expect(like(fine(pasteShots(next, two, 0, 0, 'A.\n\nB.')))).toEqual([true, false, false]);
  });

  it('are in no video: a title waits for the first words that are written, and then says them', () => {
    const { project, one, two } = scene();
    const next = again(project, USUALLY);
    const title = (its: Project) => items(its).map(({ what }) => what).find((what) => what.kind === 'title')!.text; // prettier-ignore
    const late = changeShot(next, two, { says: 'Second.' });
    expect(title(titledAfter(next, late))).toBe('');
    const typed = changeShot(late, one, { says: 'A new one. It is.' });
    expect(title(titledAfter(late, typed))).toBe('A new one');
    // Where no title is to say it, it is the very same project, or it would be a step back that does nothing.
    const bare = addShot(files().project, { says: 'One.' });
    const other = changeShot(bare, idOf(bare), { says: 'Two.' });
    expect(titledAfter(bare, other)).toBe(other);
    // One that somebody has left empty, over a script that was there, stays so.
    const own = setTitle(project, items(project)[0]!.id, { text: '' });
    expect(titledAfter(own, changeShot(own, one, { says: 'Other.' }))).toEqual(changeShot(own, one, { says: 'Other.' })); // prettier-ignore
  });
});

it('is read as if anyone had written it', () => {
  const { project } = places();
  const loose = JSON.parse(writeProject(project)) as { layers: { kind: string; items: Record<string, unknown>[] }[]; script?: unknown }; // prettier-ignore
  const layer = loose.layers.find(({ items }) => items.length === 3)!;
  layer.items[0]!.what = { kind: 'empty', of: 'sound' };
  layer.items[1]!.fades = { in: 3, out: 3 };
  loose.script = [{ id: 'n90', says: '', like: 'x'.repeat(3000) }, { id: 'n91', says: 'Said', like: 'no' }, { id: 'n92', says: '', like: 7 }]; // prettier-ignore
  const sounds = loose.layers.find(({ kind }) => kind === 'sound')!;
  sounds.items.push({ ...layer.items[2]!, id: 'n80' });
  const read = readProject(loose);
  if ('refused' in read) throw new Error(read.refused);
  expect(read.problems).toHaveLength(1);
  expect(broken(read.project)).toEqual([]);
  expect(items(read.project)[0]!.what).toEqual({ kind: 'empty', of: 'video' });
  expect(items(read.project, SOUNDS)).toEqual([]);
  expect(read.project.script!.map(({ like }) => like?.length)).toEqual([2000, undefined, undefined]);
});

it('is kept as a new one with no name, by which only its own files are named', () => {
  const { project, long, song, voice } = scene();
  const file = (key: string) => ({ key, type: 'x/y', size: 1 });
  const files = { [long]: file('a'), [song]: file('b'), [voice]: file('c') };
  const from = { id: 'old', name: 'One', changed: 5, project, files, picture: { ...file('p'), of: '1' } };
  const before = JSON.stringify(from);
  const { kept, places } = begunFrom(from, 'new', USUALLY);
  expect(JSON.stringify(from)).toBe(before);
  expect(kept).toEqual({ id: 'new', name: '', changed: kept.changed, project: again(project, USUALLY), files: { [song]: file('b') } }); // prettier-ignore
  expect([places, waits(places), waits(0)]).toEqual([2, '2 places wait for a clip. Files you add go in them, in order.', '']); // prettier-ignore
  // One whose file is gone is begun all the same.
  expect(begunFrom({ ...from, files: {} }, 'new', ALL).kept.files).toEqual({});
});
