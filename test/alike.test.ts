/** One pack on many videos: what becomes of the transitions and the lengths of each, by frames worked out by hand. */
import { describe, expect, it } from 'vitest';
import { alike } from '../src/core/alike';
import { wear } from '../src/core/dress';
import { add, addCard, addLayer, remove, addMedia, change, findItem, idOf, setJoin, setLength, setTransition, split, trimStart } from '../src/core/edits'; // prettier-ignore
import { USUAL_PACK, type Joins, type Packed } from '../src/core/pack';
import { LONGEST, type Item, type Project } from '../src/core/project';
import { addShot } from '../src/core/script';
import { film, lineUp, voicedInLine } from '../src/core/shots';
import { addSound, soundApart } from '../src/core/tools';
import { broken } from './rules';
import { files, laid, line, PICTURES, SOUNDS } from './scene';

const FADE = { id: 'Fade', settings: {} };
const WHIP = { id: 'WhipPan', settings: { blur: 0.2 } };
const INK = { id: 'InkBleed', settings: {} };
const pack = (joins?: Joins, more: Partial<Packed> = {}): Packed => ({ ...USUAL_PACK, from: { id: 'guide', name: 'Guide', made: 2, files: {} }, transitions: [WHIP, FADE], media: [], ...(joins ? { joins } : {}), ...more }); // prettier-ignore
const put = (project: Project, packed: Packed) => {
  const got = alike(project, packed, {}, { joins: true });
  expect(broken(got.project)).toEqual([]);
  expect(alike(got.project, packed, {}, { joins: true }), 'once more').toEqual({ project: got.project, transitions: 0, lengths: 0, longer: 0, full: got.full }); // prettier-ignore
  return got;
};
const looks = (project: Project) => project.layers.flatMap(({ items }) => items.flatMap(({ transition }) => transition ?? [])); // prettier-ignore
const itemOf = (project: Project, id: string): Item => findItem(project, id)!.item;

describe('the transitions', () => {
  const { project, ids } = laid([0, 100], [80, 200], [180, 300], [300, 400]);
  const mixed = setTransition(setTransition(project, ids[1]!, INK), ids[2]!, { id: 'Fade', settings: { odd: 1 } });
  it('are the first of the pack where it has them not, and set as it has them where it does', () => {
    const got = put(mixed, pack());
    expect(looks(got.project)).toEqual([WHIP, FADE]);
    expect(got).toMatchObject({ transitions: 2, lengths: 0, longer: 0, full: false });
    expect(line(got.project)).toBe('0-100 80-200 180-300 300-400');
  });
  it('stay as they are where nobody asked for more than the look, or the pack has all there are', () => {
    const plain = alike(mixed, pack({ shots: 0 }), {}, { joins: false });
    expect(plain).toEqual({ project: wear(mixed, pack({ shots: 0 }), {}), transitions: 0, lengths: 0, longer: 0, full: false }); // prettier-ignore
    expect(plain.project.layers).toBe(mixed.layers);
    const every = { ...pack(), transitions: undefined };
    expect(put(mixed, JSON.parse(JSON.stringify(every)) as Packed).project.layers).toBe(mixed.layers);
  });
});

describe('the lengths', () => {
  it('leave what is heard later where it is, where a voice has all that is seen be where it was', () => {
    const { project } = files();
    const clip = addMedia(project, { kind: 'video', name: 'c', lasts: 7200, width: 9, height: 9, heard: false });
    const shot = addShot({ ...clip, script: [] }, { says: 'Yes.' });
    const its = idOf(shot);
    const filmed = film(shot, its, idOf(clip));
    const [title] = filmed.layers.find(({ id }) => id === PICTURES)!.items;
    const bare = remove(filmed, [title!.id], true);
    const file = addMedia(bare, { kind: 'sound', name: 'v', lasts: 3100, width: 0, height: 0, heard: true });
    const told = voicedInLine(file, its, idOf(file), { by: 'heart', parts: [{ says: 'Yes.', ends: 3100 }] });
    const noise = addMedia(addLayer(told, 'sound'), { kind: 'sound', name: 'n', lasts: 3000, width: 0, height: 0, heard: true }); // prettier-ignore
    const heard = add(noise, noise.layers.findLast(({ kind }) => kind === 'sound')!.id, { media: idOf(noise) }, 900);
    // Shorter than that it goes along, and longer there is nothing to go along with.
    const later = (cards: number) => put(heard, pack({ cards })).project.layers.at(-1)!.items[0]!.at;
    expect([0, 12, 45, 90].map(later)).toEqual([929, 917, 900, 900]);
  });
  it('are those of the pack between shots, a gap staying as long as it is', () => {
    const { project } = laid([0, 100], [80, 200], [200, 300], [340, 400]);
    const cut = put(project, pack({ shots: 0 }));
    expect(line(cut.project)).toBe('0-100 100-220 220-320 360-420');
    expect(cut).toMatchObject({ transitions: 0, lengths: 1, longer: 20 });
    const ten = put(project, pack({ shots: 10 }));
    expect(line(ten.project)).toBe('0-100 90-210 200-300 340-400');
    expect(ten).toMatchObject({ lengths: 2, longer: 0 });
  });
  it('are no more than half of the shorter shot', () => {
    const { project } = laid([0, 100], [100, 121], [121, 200]);
    expect(line(put(project, pack({ shots: 30 })).project)).toBe('0-100 90-111 101-180');
  });
  it('are others beside a card', () => {
    const { project } = laid([0, 100], [100, 200]);
    const both = addCard(addCard(project, 'title', 0), 'credits', 0);
    expect(line(both)).toBe('0-120 120-220 220-320 290-410');
    expect(line(put(both, pack({ cards: 6 })).project)).toBe('0-120 114-214 214-314 308-428');
  });
  it('lose no words that are said', () => {
    const { project: from, long, short } = files();
    const more = addMedia(from, from.media[0]!);
    const other = [long, idOf(more), short].reduce((all, media) => add(all, PICTURES, { media }), more);
    const [, second, third] = other.layers[1]!.items.map(({ id }) => id);
    const cuts = setJoin(setJoin(other, second!, 0), third!, 0);
    expect(line(cuts)).toBe('0-300 300-600 600-660');
    expect(line(put(cuts, pack({ shots: 20 })).project)).toBe('0-300 300-600 600-660');
    // One that was there already is not made longer, but it can be made shorter.
    const some = setJoin(cuts, second!, 15);
    expect(line(put(some, pack({ shots: 20 })).project)).toBe('0-300 285-585 585-645');
    expect(line(put(some, pack({ shots: 5 })).project)).toBe('0-300 295-595 595-655');
    // With nothing to hear there is nothing to lose.
    const quiet = cuts.layers[1]!.items.reduce((all, { id }) => change(all, id, { volume: 0 }), cuts);
    expect(line(put(quiet, pack({ shots: 20 })).project)).toBe('0-300 280-580 560-620');
    const card = addCard(cuts, 'title', 0);
    expect(line(put(card, pack({ cards: 40 })).project)).toBe('0-120 108-408 408-708 708-768');
  });
  it('leave the pieces of one clip as they are', () => {
    const { project: from, short } = files();
    const one = add(from, PICTURES, { media: short });
    const two = split(one, idOf(one), 30);
    expect(line(put(two, pack({ shots: 12 })).project)).toBe('0-30 30-60');
  });
  it('stay as they were in a video that would be too long, though its transitions do not', () => {
    const { project: from, ids } = laid([0, 100], [100, 200]);
    const full = setLength(setLength(from, ids[0]!, 5000), ids[1]!, LONGEST - 4980 - 20);
    const project = setLength(setJoin(full, ids[1]!, 20), ids[1]!, LONGEST - 4980);
    const got = put(project, pack({ shots: 0 }));
    expect(line(got.project)).toBe('0-5000 4980-9000');
    expect(itemOf(got.project, ids[1]!).transition).toEqual(FADE);
    expect(got).toMatchObject({ full: true, lengths: 0, longer: 0 });
  });
});

describe('what goes along', () => {
  it('is what lies over a picture, and music, which ends with the picture', () => {
    const { project: from } = laid([0, 100], [70, 200], [170, 300]);
    const song = from.media.find(({ kind }) => kind === 'sound')!.id;
    const music = addSound(from, song);
    const layer = addLayer(music, 'picture');
    const strip = add(layer, idOf(layer), { text: 'Ada', style: 'strip' }, 180);
    const got = put(strip, pack({ shots: 0 }));
    expect(line(got.project)).toBe('0-100 100-230 230-360');
    expect(itemOf(got.project, idOf(strip)).at).toBe(240);
    const heard = got.project.layers.find(({ under }) => under !== undefined)!.items[0]!;
    expect([heard.at, heard.lasts]).toEqual([0, 360]);
    expect(got.longer).toBe(60);
  });
  it('is a sound that was taken off its picture, with that and not with the one it runs into', () => {
    const { project: from, long, image } = files();
    const one = add(add(from, PICTURES, { media: image }), PICTURES, { media: long });
    expect(line(one)).toBe('0-120 90-390');
    const apart = soundApart(one, idOf(one));
    const got = put(apart, pack({ shots: 0 }));
    expect(line(got.project)).toBe('0-120 120-420');
    expect(line(got.project, SOUNDS)).toBe('120-420');
  });
  it('is a sound that begins once the next picture has, but is of the one before', () => {
    const { project: from, long, image } = files();
    const one = add(from, PICTURES, { media: long });
    const both = add(one, PICTURES, { media: image });
    expect(line(both)).toBe('0-300 270-390');
    const apart = trimStart(
      soundApart(both, idOf(one)),
      idOf(both).replace(/\d+/, (n) => `${Number(n) + 1}`),
      280,
    );
    expect(line(apart, SOUNDS)).toBe('280-300');
    const got = put(apart, pack({ shots: 0 }));
    expect(line(got.project)).toBe('0-300 300-420');
    expect(line(got.project, SOUNDS)).toBe('280-300');
  });
  it('is not music that begins later on, which nobody laid by a picture', () => {
    const { project: from } = laid([0, 100], [70, 200]);
    const music = addSound(from, from.media.find(({ kind }) => kind === 'sound')!.id);
    const its = music.layers.find(({ under }) => under !== undefined)!;
    const late = trimStart(music, its.items[0]!.id, 150);
    const got = put(late, pack({ shots: 0 })).project;
    expect(line(got)).toBe('0-100 100-230');
    expect(line(got, its.id)).toBe('150-230');
  });
  it('is the script, which it is still lined up by', () => {
    const { project: from, long, short, image } = files();
    let project = from;
    const shots = ['One.', 'Two.', 'Three.'].map((says) => idOf((project = addShot(project, { says }))));
    [long, image, short].forEach((media, i) => (project = film(project, shots[i]!, media)));
    expect(line(project)).toBe('0-75 63-363 363-423 393-453 423-543');
    const got = put(project, pack({ shots: 0, cards: 5 }));
    expect(line(got.project)).toBe('0-75 70-370 370-430 430-490 485-605');
    expect(lineUp(got.project, { cards: false })).toBe(got.project);
    // And whatever is filmed from then on goes by the pack too.
    const next = film(wear(project, pack({ shots: 6 }), {}), shots[1]!, image); // prettier-ignore
    expect(lineUp(next, { cards: false })).toBe(next);
  });
});

it('a new video by a pack is lined up as the pack has it', () => {
  const { project: from, long, short, image } = files();
  let project = wear(from, pack({ shots: 10, cards: 6 }), {});
  const shots = ['One.', 'Two.', 'Three.'].map((says) => idOf((project = addShot(project, { says }))));
  [long, image, short].forEach((media, i) => (project = film(project, shots[i]!, media)));
  expect(line(project)).toBe('0-75 69-369 369-429 419-479 473-593');
  expect(put(project, pack({ shots: 10, cards: 6 })).project).toBe(project);
});
