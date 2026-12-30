/** Several items moved, copied and put down, with where each comes to worked out by hand. */
import { describe, expect, it } from 'vitest';
import { copied, duplicated, lookLike, moveAll, pasted } from '../src/core/blocks';
import { add, addCard, addLayer, addMedia, change, findItem, idOf, removeMedia, setEffects, setTransition, trimEnd } from '../src/core/edits'; // prettier-ignore
import { files, laid, line, PICTURES, SOUNDS } from './scene';

const its = (project: Parameters<typeof findItem>[0], id: string) => findItem(project, id)!.item;

describe('moving', () => {
  it('moves them together, and has what is after them make way', () => {
    const { project, ids } = laid([0, 50], [50, 100], [100, 200], [200, 300]);
    const [, b, c] = ids as [string, string, string, string];
    expect(line(moveAll(project, [b, c], 200))).toBe('0-50 200-300 300-350 350-450');
    // Over the next by a little, the last of them becomes it.
    expect(line(moveAll(project, [b, c], 20))).toBe('0-50 70-120 120-220 200-300');
    expect(line(moveAll(project, [b, c], -20))).toBe('0-50 30-80 80-180 200-300');
    expect(moveAll(project, [b, c], 0)).toBe(project);
    expect(moveAll(project, [], 9)).toBe(project);
    expect(moveAll(project, ids, -9)).toBe(project);
    expect(moveAll(project, ids, 8800)).toBe(project);
  });
  it('moves two with another between them, which stays between', () => {
    const { project, ids } = laid([0, 100], [100, 200], [200, 300]);
    expect(line(moveAll(project, [ids[0]!, ids[2]!], 80))).toBe('80-180 180-280 280-380');
  });
  it('goes as much farther on every layer as one of them needs', () => {
    const { project, ids } = laid([0, 20], [100, 200]);
    const { song } = files();
    const first = trimEnd(add(project, SOUNDS, { media: song }, 0), `n${project.made + 1}`, 80);
    const all = trimEnd(add(first, SOUNDS, { media: song }, 100), `n${first.made + 1}`, 200);
    const both = [ids[1]!, idOf(all)];
    const near = moveAll(all, both, -50);
    expect([line(near), line(near, SOUNDS)]).toEqual(['0-20 50-150', '0-80 50-150']);
    // Half of the first sound is the most that can be spent in a crossfade, so beside it both of them go.
    const next = moveAll(all, both, -70);
    expect([line(next), line(next, SOUNDS)]).toEqual(['0-20 80-180', '0-80 80-180']);
    expect(moveAll(next, both, -60)).toBe(next);
  });
  it('goes to another layer where all are of one', () => {
    const { project, ids } = laid([0, 100], [90, 200], [200, 300]);
    const two = addLayer(project, 'picture');
    const up = moveAll(two, ids.slice(0, 2), 10, idOf(two));
    expect([line(up), line(up, idOf(two))]).toEqual(['200-300', '10-110 100-210']);
    expect(its(up, ids[1]!).transition).toBeDefined();
    expect(moveAll(two, ids.slice(0, 2), 10, SOUNDS)).toBe(two);
  });
});

describe('pasting', () => {
  const { project, ids } = laid([0, 100], [70, 200], [200, 260]);
  const [a, b, c] = ids as [string, string, string];
  it('duplicates one right after itself, and the copy becomes what it did', () => {
    const with_ = setTransition(project, b, { id: 'InkBleed', settings: {} });
    const next = duplicated(with_, [a]);
    expect(line(next)).toBe('0-100 100-200 170-300 300-360');
    expect(its(next, b).transition?.id).toBe('InkBleed');
    expect(its(next, idOf(next))).toEqual({ ...its(project, a), id: idOf(next), at: 100 });
    expect(line(duplicated(project, [a, b]))).toBe('0-100 70-200 200-300 270-400 400-460');
    expect(duplicated(project, [])).toBe(project);
    expect(duplicated(project, ['n999'])).toBe(project);
  });
  it('goes at the line, or beside what is there, whichever end is nearer', () => {
    const one = copied(project, [c]);
    expect(line(pasted(project, one, 500))).toBe('0-100 70-200 200-260 500-560');
    expect(line(pasted(project, one, 20))).toBe('0-60 60-160 130-260 260-320');
    expect(line(pasted(project, one, 180))).toBe('0-100 70-200 200-260 260-320');
    // The longer goes before a shorter that begins there, too.
    expect(line(pasted(project, copied(project, [b]), 200))).toBe('0-100 70-200 200-330 330-390');
    expect(pasted(project, one, -1)).toBe(project);
    expect(pasted(project, [], 0)).toBe(project);
    expect(pasted(project, one, 8960)).toBe(project);
  });
  it('keeps what is heard with what is seen, and goes on the layer that is asked for', () => {
    const { song } = files();
    const both = trimEnd(add(project, SOUNDS, { media: song }, 210), `n${project.made + 1}`, 250);
    const next = pasted(both, copied(both, [c, idOf(both)]), 400);
    expect([line(next), line(next, SOUNDS)]).toEqual(['0-100 70-200 200-260 400-460', '210-250 410-450']);
    const two = addLayer(project, 'picture');
    expect(line(pasted(two, copied(two, [c]), 5, idOf(two)), idOf(two))).toBe('5-65');
    expect(line(pasted(two, copied(two, [c]), 300, SOUNDS))).toMatch(/300-360$/);
  });
  it('leaves out what shows a file that has gone since', () => {
    const one = copied(project, [a]);
    const [{ item }] = one as [(typeof one)[number]];
    const gone = removeMedia(project, 'media' in item.what ? item.what.media : '');
    expect(pasted(gone, one, 0)).toBe(gone);
    const drawn = addMedia(project, { kind: 'image', name: 'Logo', lasts: 0, width: 9, height: 9, heard: false });
    const carded = addCard({ ...drawn, pack: undefined }, 'title', 0);
    const card = its(carded, idOf(carded));
    const held = [{ layer: PICTURES, kind: 'picture', item: { ...card, what: { ...card.what, picture: idOf(drawn) } } }] as ReturnType<typeof copied>; // prettier-ignore
    const next = pasted(removeMedia(carded, idOf(drawn)), held, 0);
    expect(its(next, idOf(next)).what).toEqual(card.what);
  });
});

it('gives the look alone, of which a sound has only how loud it is', () => {
  const { project, long, short, song } = files();
  const film = add(project, PICTURES, { media: long });
  const one = change(film, idOf(film), { fit: 'whole' });
  const three = add(one, PICTURES, { media: short });
  const all = add(three, SOUNDS, { media: song }, 0);
  const [a, b, c] = [idOf(one), idOf(three), idOf(all)];
  const dressed = setEffects(change(all, a, { x: 0.2, size: 2, opacity: 0.5, volume: 0.3, fit: 'fill' }), a, [{ id: 'Blur', settings: {}, strength: 1 }]); // prettier-ignore
  const from = its(dressed, a);
  const next = lookLike(dressed, [b, c], from);
  const { place, opacity, effects, fit } = from;
  // The short one has no sound, and does not say that it is quieter.
  expect(its(next, b)).toEqual({ ...its(dressed, b), place, opacity, effects, fit });
  expect(its(next, c)).toEqual({ ...its(dressed, c), volume: 0.3 });
  expect(lookLike(next, [b, c], from)).toBe(next);
  expect('fit' in its(lookLike(next, [b], its(all, a)), b)).toBe(false);
});
