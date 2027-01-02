/** Each thing an assistant can ask for, with what comes of it worked out by hand, and the words for what cannot be. */
import { describe, expect, it } from 'vitest';
import { again, USUALLY } from '../src/core/again';
import { given } from '../src/core/asking';
import { captionsIn, putCaptions } from '../src/core/captions';
import { doAll } from '../src/core/doing';
import { findItem } from '../src/core/edits';
import { putHeard } from '../src/core/onbeat';
import type { Item, Project } from '../src/core/project';
import { differs, telling } from '../src/core/telling';
import { KNOWN } from './asked';
import { frozen } from './rules';
import { files, laid, line, SOUNDS } from './scene';

const ask = (project: Project, ...edits: unknown[]) => doAll(frozen(project), edits, KNOWN);
/** What there is after all of these, and the last words said of it. */
function done(project: Project, ...edits: unknown[]): { project: Project; said: string } {
  const all = ask(project, ...edits);
  if ('refused' in all) throw new Error(all.refused);
  return { project: all.project, said: all.said.at(-1)! };
}
function refused(project: Project, ...edits: unknown[]): string {
  const all = ask(project, ...edits);
  return 'refused' in all ? all.refused : expect.fail(`It was done: ${all.said.join()}`);
}
const item = (project: Project, id: string): Item => findItem(project, id)!.item;
/** Two images, from 0 to 2 s and from 2 to 5 s. */
const two = () => {
  const { project, ids } = laid([0, 60], [60, 150]);
  return { project, a: ids[0]!, b: ids[1]! };
};
const { project: bare, long, short, image, song } = files();

describe('what is asked for', () => {
  it('is done whole, or not at all, and says which could not be', () => {
    const { project, a } = two();
    const words = refused(project, { do: 'opacity', id: a, opacity: 0.5 }, { do: 'split', id: a, at: 9 });
    expect(words).toBe(`Number 2 of 2 cannot be done, so none was. ${a} is there from 0 to 2 s, and 9 s is not inside that.`); // prettier-ignore
  });
  it('is refused with what there is, where something is not known', () => {
    const { project, a, b } = two();
    expect(refused(project, { do: 'fly' })).toMatch(/^There is nothing that does "fly"\. There is: add, card, /);
    expect(refused(project, { do: 'split', id: 'n99', at: 1 })).toBe(`There is no item on the timeline by the id "n99". There is: ${a}, ${b}.`); // prettier-ignore
    expect(refused(project, { do: 'split', id: image, at: 1 })).toMatch(`${image} is a file.`);
    expect(refused(project, { do: 'split', id: a, when: 1 })).toBe('"when" is not known. There is: id, at.');
    expect(refused(project, { do: 'split', id: a })).toBe('at is missing: Where it is cut.');
    expect(refused(project, { do: 'split', id: a, at: '1' })).toBe('at is to be a number of seconds from 0 to 300, and not "1".'); // prettier-ignore
    expect(refused(project, { do: 'place', id: a, x: 7 })).toBe('x is to be a number from -2 to 3, and not 7.');
  });
  it('says that nothing was changed where it is so already, and gives back the same project', () => {
    const { project, a } = two();
    const all = ask(project, { do: 'opacity', id: a, opacity: 1 });
    expect(all).toEqual({ project, said: [`${a} is so already, so nothing was changed.`] });
    expect('project' in all && all.project).toBe(project);
  });
  it('is not taken from what every object has', () => {
    expect(refused(bare, { do: 'constructor' })).toMatch('nothing that does');
    expect(() => given({}, { toString: 1 })).toThrow('not known');
    expect(refused(bare, 7)).toBe('Each is to say what it does by do, and not 7.');
    expect(doAll(bare, 'move', KNOWN)).toEqual({ refused: 'edits is to be a list, and not "move".' });
    expect(doAll(bare, [], KNOWN)).toHaveProperty('refused', expect.stringMatching(/^The list is empty/));
  });
  it('is a list of times where that is wanted, as plain numbers', () => {
    const takes = { at: { is: 'times', most: 2, words: 'When' } } as const;
    expect(given(takes, { at: [1.5, 0] })).toEqual({ at: [1.5, 0] });
    expect(() => given(takes, { at: 1 })).toThrow('at is to be a list of numbers of seconds, and not 1.');
    expect(() => given(takes, { at: [1, '2'] })).toThrow('at, number 2, is to be a number of seconds from 0 to 300');
    expect(() => given(takes, { at: [1, 2, 3] })).toThrow('at has 3, and there can be 2.');
  });
});

describe('the timeline', () => {
  it('has files put on it, music under all of it', () => {
    const one = done(bare, { do: 'add', file: image });
    expect(line(one.project)).toBe('0-120');
    expect(one.said).toBe('n7, “image”, is on n2 from 0 to 4 s.');
    // It becomes the last over a second, as it does by hand.
    expect(line(done(one.project, { do: 'add', file: long }).project)).toBe('0-120 90-390');
    expect(line(done(one.project, { do: 'add', file: long, at: 5 }).project)).toBe('0-120 150-450');
    expect(line(done(one.project, { do: 'add', file: song }).project, SOUNDS)).toBe('0-120');
    expect(refused(bare, { do: 'add', file: short, layer: SOUNDS })).toBe(`There is no sound in ${short}, and n1 is a sound layer.`); // prettier-ignore
  });
  it('has items moved, trimmed, made longer, cut and taken off', () => {
    const { project, a, b } = two();
    expect(line(done(project, { do: 'move', id: b, at: 3 }).project)).toBe('0-60 90-180');
    // On top of the other by more than half of it, so it goes beside it.
    expect(done(project, { do: 'move', id: a, at: 3 }).said).toBe(`${a}, “image”, is on n2 from 5 to 7 s, as near to 3 s as it could be.`); // prettier-ignore
    expect(line(done(project, { do: 'trim', id: b, from: 2.5, to: 4 }).project)).toBe('0-60 75-120');
    expect(line(done(project, { do: 'length', id: a, seconds: 1 }).project)).toBe('0-30 30-120');
    const { project: cut, said } = done(project, { do: 'split', id: b, at: 3 });
    expect([line(cut), said]).toEqual(['0-60 60-90 90-150', `${b} ends at 3 s, and n9 is the rest of it.`]);
    expect(line(done(project, { do: 'remove', ids: [a], close: true }).project)).toBe('0-90');
    expect(line(done(project, { do: 'remove', ids: [a] }).project)).toBe('60-150');
  });
  it('has the length of a file for its limit, and says so', () => {
    const { project } = done(bare, { do: 'add', file: short });
    const { said } = done(project, { do: 'length', id: 'n7', seconds: 1.5 });
    expect(said).toBe('n7 lasts 1.5 s, from 0 to 1.5 s.');
    expect(refused(project, { do: 'length', id: 'n7', seconds: 9 })).toBe('n7 cannot be longer: its file has no more, or the video would be over 300 s.'); // prettier-ignore
  });
  it('has speeds, and closer in from a time on', () => {
    const { project } = done(bare, { do: 'add', file: long });
    expect(line(done(project, { do: 'speed', id: 'n7', speed: 2 }).project)).toBe('0-150');
    const { project: near, said } = done(project, { do: 'punch', id: 'n7', at: 4 });
    expect([line(near), item(near, 'n8').place.size, said]).toEqual(['0-120 120-300', 1.2, 'n8 is closer in, from 4 to 10 s.']); // prettier-ignore
    expect(refused(bare, { do: 'add', file: image }, { do: 'speed', id: 'n7', speed: 2 })).toMatch('n7 is an image, and has no speed'); // prettier-ignore
  });
  it('has something behind all of it, for as long as that is there', () => {
    const { project } = two();
    const { project: next, said } = done(project, { do: 'background', file: image });
    const back = next.layers[0]!;
    expect(line(next).length).toBeGreaterThan(0);
    expect(back.items).toMatchObject([{ at: 0, lasts: 150, what: { kind: 'image', media: image }, fit: 'cover' }]);
    expect(said).toBe(`${back.items[0]!.id} is behind all of it, on ${back.id}, from 0 to 5 s.`);
    const part = done(project, { do: 'background', file: image, from: 1, to: 3 }).project;
    expect(part.layers[0]!.items).toMatchObject([{ at: 30, lasts: 60 }]);
    expect(refused(project, { do: 'background', file: long })).toMatch(`${long} is not a picture`);
    expect(refused(project, { do: 'background', file: image, from: 3, to: 3 })).toMatch('nothing between');
    expect(refused(bare, { do: 'background', file: image })).toMatch('nothing on the timeline');
  });
  it('has layers', () => {
    const { project, said } = done(bare, { do: 'add_layer', kind: 'picture' });
    expect(said).toBe('n7 is a new picture layer, in front.');
    expect(done(project, { do: 'move_layer', layer: 'n7', to: 0 }).said).toBe('From the back to the front: n7, n1, n2.'); // prettier-ignore
    expect(done(project, { do: 'remove_layer', layer: 'n7' }).project.layers).toEqual(bare.layers);
    expect(done(bare, { do: 'shape', shape: 'tall' }).project.frame).toBe('tall');
  });
});

describe('how it looks', () => {
  it('is set, and told as it is after', () => {
    const { project, a } = two();
    const { project: next, said } = done(project, { do: 'place', id: a, x: 0.25, size: 2, fit: 'fill' });
    expect(item(next, a)).toMatchObject({ place: { x: 0.25, y: 0.5, size: 2, turn: 0 }, fit: 'fill' });
    expect(said).toBe(`${a} is at 0.25, 0.5, 2 large, turned by 0, covering the frame.`);
    expect(item(done(project, { do: 'opacity', id: a, opacity: 0.5 }).project, a).opacity).toBe(0.5);
    const alone = done(project, { do: 'place', id: a, x: 0, only_this_shape: true }).project;
    expect([item(alone, a).place.x, item(alone, a).shapes?.wide?.place.x]).toEqual([0.5, 0]);
  });
  it('has transitions, which are a second where nobody says', () => {
    const { project, a, b } = two();
    const { project: next, said } = done(project, { do: 'transition', id: b, transition: 'InkBleed', settings: { blur: 0.5 } }); // prettier-ignore
    expect([line(next), item(next, b).transition]).toEqual(['0-60 30-120', { id: 'InkBleed', settings: { blur: 0.5 } }]); // prettier-ignore
    expect(said).toBe(`${b} comes by InkBleed over 1 s, from 1 s.`);
    expect(line(done(next, { do: 'transition', id: b, seconds: 0 }).project)).toBe('0-60 60-150');
    expect(refused(project, { do: 'transition', id: a, transition: 'Fade' })).toMatch('is the first on its layer');
    expect(refused(project, { do: 'transition', id: b, transition: 'Nope' })).toBe('There is no transition "Nope". There is: Fade, InkBleed.'); // prettier-ignore
    expect(refused(project, { do: 'transition', id: b, settings: { blur: 2 } })).toBe('blur of Fade goes from 0 to 1, and not to 2.'); // prettier-ignore
  });
  it('knows a transition and an effect whatever the capitals of their names', () => {
    const { project, a, b } = two();
    const next = done(project, { do: 'transition', id: b, transition: 'inkbleed' }, { do: 'effect', id: a, effect: 'BLUR' }).project; // prettier-ignore
    expect([item(next, b).transition?.id, item(next, a).effects[0]?.id]).toEqual(['InkBleed', 'Blur']);
  });
  it('says where words would be lost in a transition', () => {
    const { project } = done(bare, { do: 'add', file: image }, { do: 'add', file: long });
    expect(done(project, { do: 'transition', id: 'n8', seconds: 0.5 }).said).toMatch(/heard over the other meanwhile\.$/); // prettier-ignore
  });
  it('has effects put on, changed and taken off', () => {
    const { project, a } = two();
    const { project: on } = done(project, { do: 'effect', id: a, effect: 'Blur', strength: 0.5, settings: { size: 3 } }); // prettier-ignore
    expect(item(on, a).effects).toEqual([{ id: 'Blur', settings: { size: 3 }, strength: 0.5 }]);
    const { project: more, said } = done(on, { do: 'effect', id: a, effect: 'Blur', comes: 'on' });
    expect(item(more, a).effects).toHaveLength(1);
    expect(said).toBe(`${a} has Blur, 0.5 strong, and it goes on.`);
    expect(item(done(on, { do: 'remove_effect', id: a, effect: 'Blur' }).project, a).effects).toEqual([]);
    expect(refused(on, { do: 'remove_effect', id: a, effect: 'Glow' })).toBe(`${a} has no effect "Glow". It has: Blur.`); // prettier-ignore
  });
  it('has movement, ready-made and by points', () => {
    const { project, a } = two();
    const { project: next, said } = done(project, { do: 'movement', id: a, way: 'in', by: 0.2 });
    expect(said).toBe(`${a} goes in by 0.2 all through it.`);
    expect(item(next, a).place.size).toMatchObject([{ at: 0, value: 1 }, { at: 60, value: 1.2 }]); // prettier-ignore
    expect(item(done(next, { do: 'movement', id: a, way: 'still' }).project, a).place.size).toBe(1);
    const { project: own, said: told } = done(project, { do: 'point', id: a, at: 0, x: 0 }, { do: 'point', id: a, at: 1, x: 1 }); // prettier-ignore
    expect(item(own, a).place.x).toMatchObject([{ at: 0, value: 0 }, { at: 30, value: 1 }]); // prettier-ignore
    expect(told).toBe(`${a} has 2 points, at 0 s, 1 s.`);
    expect(item(done(own, { do: 'remove_point', id: a, at: 0 }).project, a).place.x).toMatchObject([{ at: 30 }]);
  });
  it('has a frame round a picture, with an address or none', () => {
    const { project, a } = two();
    const { project: next, said } = done(project, { do: 'frame_round', id: a, frame: 'browser', address: ' a.example ' }); // prettier-ignore
    expect([item(next, a).mount, said]).toEqual([{ kind: 'browser', says: 'a.example' }, `${a} has a frame round it: browser, a.example.`]); // prettier-ignore
    expect(JSON.stringify(telling(next))).toContain('"frame_round_it":"browser","address":"a.example"');
    expect(done(next, { do: 'frame_round', id: a, address: 'b.example' }).said).toMatch(/b\.example\.$/);
    expect(done(next, { do: 'frame_round', id: a, frame: 'browser' }).said).toMatch(/so already/);
    expect(done(next, { do: 'frame_round', id: a, frame: 'none' })).toMatchObject({ said: `${a} has no frame round it.` }); // prettier-ignore
    expect(refused(next, { do: 'frame_round', id: a })).toBe('Say frame or address.');
    expect(refused(project, { do: 'frame_round', id: a, frame: 'phone', address: 'x' })).toBe('Only a browser has an address.'); // prettier-ignore
    expect(refused(project, { do: 'frame_round', id: a, address: 'x' })).toBe('Only a browser has an address.');
    expect(refused(project, { do: 'frame_round', id: a, frame: 'laptop' })).toMatch(/plain, browser, phone/);
  });
  it('has a part of a picture gone in to, and says by which id that is changed', () => {
    const { project, a } = two();
    const box = { left: 0.5, top: 0.25, wide: 0.25, high: 0.5 };
    const { project: next, said } = done(project, { do: 'zoom', id: a, at: 0.5, seconds: 1, ...box });
    const [{ id: zoom } = { id: '' }] = item(next, a).zooms!;
    expect(item(next, a).zooms).toEqual([{ id: zoom, at: 15, lasts: 30, box: [0.5, 0.25, 0.25, 0.5] }]);
    expect(said).toBe(`${a} is gone in to from 0.5 to 1.5 s, by the zoom ${zoom}: 0.5, 0.25, 0.25, 0.5.`);
    expect(JSON.stringify(telling(next))).toContain(`"zooms":[{"id":"${zoom}","from":0.5,"to":1.5,"box":[0.5,0.25,0.25,0.5]}]`); // prettier-ignore
    const { project: more } = done(next, { do: 'zoom', id: a, zoom, at: 0.2, left: 0 });
    expect(item(more, a).zooms).toMatchObject([{ id: zoom, at: 6, lasts: 30, box: [0, 0.25, 0.25, 0.5] }]);
    expect(done(next, { do: 'zoom', id: a, zoom, left: 0.5 }).said).toBe(`${zoom} is so already, so nothing was changed.`); // prettier-ignore
    expect(item(done(next, { do: 'remove_zoom', id: a, zoom }).project, a).zooms).toBeUndefined();
    expect(refused(next, { do: 'zoom', id: a, at: 1, ...box })).toBe(`${a} has the zoom ${zoom} there already.`);
    expect(refused(project, { do: 'zoom', id: a, ...box })).toBe('Say when it begins, by at.');
    expect(refused(project, { do: 'zoom', id: a, at: 0 })).toBe('Say where the box is: left, top, wide and high.');
    expect(refused(project, { do: 'zoom', id: a, at: 0, ...box, left: 1 })).toMatch('next to nothing of the picture');
    expect(refused(next, { do: 'remove_zoom', id: a, zoom: 'n99' })).toMatch(
      `There is no zoom on ${a} by the id "n99".`,
    );
    const { project: card } = done(project, { do: 'card', card: 'title', text: 'Hello' });
    expect(refused(card, { do: 'zoom', id: card.layers[1]!.items[0]!.id, at: 0, ...box })).toMatch('is a card');
  });
  it('has something drawn on a picture, and says by which id that is changed', () => {
    const { project, a } = two();
    const ends = { from_left: 0.25, from_top: 0.75, to_left: 0.5, to_top: 0.5 };
    const { project: next, said } = done(project, { do: 'mark', id: a, kind: 'arrow', at: 0.5, seconds: 1, ...ends });
    const [{ id: mark } = { id: '' }] = item(next, a).marks!;
    expect(item(next, a).marks).toEqual([{ id: mark, at: 15, lasts: 30, kind: 'arrow', from: [0.25, 0.75], to: [0.5, 0.5] }]); // prettier-ignore
    expect(said).toBe(`${a} has an arrow from 0.5 to 1.5 s, by the id ${mark}: 0.25, 0.75 to 0.5, 0.5.`);
    expect(JSON.stringify(telling(next))).toContain(`"marks":[{"id":"${mark}","kind":"arrow","from":0.5,"to":1.5,"goes_from":[0.25,0.75],"goes_to":[0.5,0.5]}]`); // prettier-ignore
    const { project: more } = done(next, { do: 'mark', id: a, mark, at: 0.2, to_left: 0.7, colour: 'ink', line: 'thick' }); // prettier-ignore
    expect(item(more, a).marks).toEqual([{ id: mark, at: 6, lasts: 30, kind: 'arrow', from: [0.25, 0.75], to: [0.7, 0.5], colour: 'ink', wide: 'thick' }]); // prettier-ignore
    expect(JSON.stringify(telling(more))).toContain('"colour":"ink","line":"thick"');
    expect(done(next, { do: 'mark', id: a, mark, line: 'usual', colour: 'accent' }).said).toBe(`${mark} is so already, so nothing was changed.`); // prettier-ignore
    expect(item(done(next, { do: 'remove_mark', id: a, mark }).project, a).marks).toBeUndefined();
    // Another may be there at once.
    expect(item(done(next, { do: 'mark', id: a, kind: 'box', at: 1, ...ends }).project, a).marks).toHaveLength(2);
    expect(refused(project, { do: 'mark', id: a, kind: 'box', ...ends })).toBe('Say when it begins, by at.');
    expect(refused(project, { do: 'mark', id: a, at: 0, ...ends })).toBe('Say what it is, by kind.');
    expect(refused(project, { do: 'mark', id: a, at: 0, kind: 'box' })).toMatch('Say where it goes');
    expect(refused(project, { do: 'mark', id: a, at: 0, kind: 'box', ...ends, to_top: 0.75 })).toMatch(
      'next to no size',
    );
    expect(refused(next, { do: 'remove_mark', id: a, mark: 'n99' })).toMatch(`There is no mark on ${a} by the id "n99".`); // prettier-ignore
    const full = Array.from({ length: 12 }).reduce<typeof project>((to) => done(to, { do: 'mark', id: a, kind: 'box', at: 0, ...ends }).project, project); // prettier-ignore
    expect(refused(full, { do: 'mark', id: a, kind: 'box', at: 0, ...ends })).toMatch('can have no more than 12');
    const { project: card } = done(project, { do: 'card', card: 'title', text: 'Hello' });
    expect(refused(card, { do: 'mark', id: card.layers[1]!.items[0]!.id, kind: 'box', at: 0, ...ends })).toMatch('is a card'); // prettier-ignore
  });
});

describe('cards', () => {
  it('go where one of their kind goes, with what they are to say', () => {
    const { project } = two();
    const { project: next } = done(project, { do: 'card', card: 'title', text: 'Hello' }, { do: 'card', card: 'credits' }); // prettier-ignore
    expect(next.layers[1]!.items.map(({ what }) => (what.kind === 'title' ? what.style : what.kind))).toEqual(['title', 'image', 'image', 'credits']); // prettier-ignore
    expect(next.layers[1]!.items[0]!.what).toMatchObject({ text: 'Hello' });
    expect(refused(project, { do: 'card', card: 'title', at: 2 })).toMatch('goes to the start of the video by itself');
    expect(refused(project, { do: 'card', card: 'strip' })).toBe('Say when strip begins, by at.');
    expect(refused(project, { do: 'card', card: 'strip', at: 1, words: { shoe: 'x' } })).toMatch(/has no place for "shoe"\. It has: text, /); // prettier-ignore
  });
  it('are put right, all of them alike too', () => {
    const { project } = done(two().project, { do: 'card', card: 'title', text: 'Hello' });
    const id = project.layers[1]!.items[0]!.id;
    expect(done(project, { do: 'words', id, text: 'Goodbye' }).said).toBe(`${id} says “Goodbye” now.`);
    expect(item(done(project, { do: 'words_come', id, way: 'rise', seconds: 1 }).project, id).what).toMatchObject({ appears: { id: 'rise', by: 'word', lasts: 30 } }); // prettier-ignore
    expect(done(project, { do: 'on_every_card', link: 'a.example' }).project.pack?.always).toEqual({ link: 'a.example' }); // prettier-ignore
    expect(refused(project, { do: 'words_come', id: 'captions', way: 'roll' })).toMatch('no caption is there long enough'); // prettier-ignore
    expect(refused(project, { do: 'words_come', id, way: 'build' })).toMatch('drawn from its text');
    const { project: drawn } = done(project, { do: 'card', card: 'bars', at: 0, text: 'Sales\nMay: 10\nJune: 90' });
    expect(drawn.layers.flatMap(({ items }) => items.map(({ what }) => what))).toContainEqual({ kind: 'title', style: 'bars', text: 'Sales\nMay: 10\nJune: 90', appears: { id: 'build', by: 'word', lasts: 30 } }); // prettier-ignore
  });
});

describe('sound', () => {
  const { project } = done(bare, { do: 'add', file: long });
  it('is louder, fades, and is taken off its picture', () => {
    expect(item(done(project, { do: 'volume', id: 'n7', volume: 0.5 }).project, 'n7').volume).toBe(0.5);
    expect(item(done(project, { do: 'fades', id: 'n7', in: 1 }).project, 'n7').fades).toEqual({ in: 30, out: 0 });
    const { project: next, said } = done(project, { do: 'sound_apart', id: 'n7' });
    expect([line(next, SOUNDS), said]).toEqual(['0-300', 'The sound of n7 is n8, on n1.']);
    expect(refused(two().project, { do: 'volume', id: two().a, volume: 0 })).toMatch('There is no sound in');
  });
  it('has its layer called something', () => {
    const { project: next, said } = done(project, { do: 'layer_name', layer: SOUNDS, name: ' Theme ' });
    expect([next.layers[0]!.name, said]).toEqual(['Theme', 'n1 is called Theme.']);
    expect(done(next, { do: 'quieter_under_speech', layer: SOUNDS }).project.layers[0]!.name).toBe('Theme');
    expect(done(next, { do: 'layer_name', layer: SOUNDS }).project.layers[0]).not.toHaveProperty('name');
  });
  it('makes way for speech', () => {
    const { project: next } = done(project, { do: 'quieter_under_speech', layer: SOUNDS });
    expect(next.layers[0]!.under).toBe(0.25);
    expect(done(next, { do: 'quieter_under_speech', layer: SOUNDS, on: false }).project.layers[0]).not.toHaveProperty('under'); // prettier-ignore
  });
  it('has its silences cut, once it was listened to', () => {
    // 20 frames of speech and 20 of silence, 4 of which are left at each end of it. The last goes on to the end.
    const { project: next, said } = done(project, { do: 'cut_silences' });
    expect(said).toBe(`Cut out 7 silences, ${Math.round(((7 * 12) / 30) * 100) / 100} s in all.`);
    expect(line(next).split(' ').slice(0, 3)).toEqual(['0-24', '24-52', '52-80']);
    expect(doAll(project, [{ do: 'cut_silences' }], { ...KNOWN, loud: () => undefined })).toEqual({ refused: 'It is not known yet how loud n7 is. Ask again in a moment.' }); // prettier-ignore
  });
});

describe('the script', () => {
  const { project } = done(bare, { do: 'script', shots: [{ says: 'One.' }, { says: 'Two.', sees: 'a cat' }] });
  const [one, other] = project.script!.map(({ id }) => id) as [string, string];
  it('is written whole, and a shot with its id goes on being that', () => {
    expect(project.script).toEqual([{ id: one, says: 'One.', sees: '' }, { id: other, says: 'Two.', sees: 'a cat' }]); // prettier-ignore
    const { project: filmed } = done(project, { do: 'film', shot: one, file: image });
    const { project: next, said } = done(filmed, { do: 'script', shots: [{ id: other, says: 'Zwei.' }, { says: 'New' }] }); // prettier-ignore
    expect(next.script!.slice(0, 1)).toEqual([{ id: other, says: 'Zwei.', sees: 'a cat' }]);
    expect(said).toMatch(/on the timeline is of a shot that is gone, and stays there\.$/);
    expect(refused(project, { do: 'script', shots: [{ id: one }, { id: one }] })).toBe(`${one} is there twice.`);
    expect(refused(project, { do: 'script', shots: [{ says: 1 }] })).toBe('shots, number 1, says is to be text, and not 1.'); // prettier-ignore
  });
  it('has a hook, chapters and a close, which come where they are to', () => {
    const parts = [{ says: 'Look!', part: 'hook' }, { says: 'One.', chapter: 'The how' }, { says: 'Why?', part: 'close' }]; // prettier-ignore
    const { project: next } = done(bare, { do: 'spare', part: 'hook' }, { do: 'script', shots: parts });
    expect(next.script!.map(({ part, chapter }) => part ?? chapter)).toEqual(['hook', 'The how', 'close']);
    // One that is there is not to be done without.
    expect(next.without).toBeUndefined();
    expect(refused(next, { do: 'spare', part: 'hook' })).toMatch('There is a hook in the script.');
    expect(refused(bare, { do: 'script', shots: [parts[1], parts[0]] })).toMatch('The hook is to be first');
    expect(refused(bare, { do: 'script', shots: [{ ...parts[0], chapter: 'x' }] })).toBe('A chapter cannot begin in the hook.'); // prettier-ignore
    // A shot by its id goes on being for what it was for, and is in the chapters by a word.
    const [hook] = next.script!;
    expect(done(next, { do: 'script', shots: [{ id: hook!.id, says: 'Oh!' }] }).project.script).toEqual([{ ...hook, says: 'Oh!' }]); // prettier-ignore
    expect(done(next, { do: 'script', shots: [{ id: hook!.id, part: 'chapter' }] }).project.script).toEqual([{ id: hook!.id, says: 'Look!', sees: '' }]); // prettier-ignore
    const none = done(bare, { do: 'spare', part: 'close' });
    expect([none.project.without, none.said]).toEqual([['close'], 'The video does without a close.']);
    expect(done(none.project, { do: 'spare', part: 'close', is: false }).project).toEqual(bare);
    expect((telling(next) as { plan: string[] }).plan).toEqual([
      'Hook: written, and not in the video yet, best about 8 seconds. The most surprising thing',
      'Title: not there, best about 2 seconds. What it is called',
      'The how: written, and not in the video yet, best about 20 seconds. One thing',
      'Chapter 2: not there, best about 20 seconds. One thing',
      'Chapter 3: not there, best about 20 seconds. One thing',
      'Close: written, and not in the video yet, best about 8 seconds. A question, or what to do',
      'Credits: not there, best about 3 seconds. Who made it',
    ]);
  });
  it('has pictures put on its shots, and is lined up', () => {
    const { project: next } = done(project, { do: 'film', shot: other, file: image }, { do: 'film', shot: one, file: short }); // prettier-ignore
    expect(next.layers[1]!.items.map(({ shot }) => shot)).toEqual([undefined, one, other, undefined]);
    expect(done(next, { do: 'line_up' }).said).toBe('It is lined up already, so nothing was changed.');
    expect(refused(project, { do: 'line_up' })).toMatch('nothing to line up');
    const { id } = next.layers[1]!.items[1]!;
    expect(item(done(next, { do: 'of_shot', id, shot: other }).project, id).shot).toBe(other);
  });
});

describe('captions', () => {
  const { project: clip } = done(bare, { do: 'add', file: long });
  const project = putCaptions(clip, long, [{ says: 'One', from: 3000, to: 6000 }, { says: 'Two', from: 9000, to: 12000 }]); // prettier-ignore
  const said = (project: Project) => captionsIn(project).map(({ says, at, ends }) => `${says} ${at}-${ends}`);
  it('are put somewhere else, all of them or some', () => {
    const [one, two] = [`${long}@3000`, `${long}@9000`];
    const top = done(project, { do: 'captions_place', down: 'top' });
    expect(top.said).toBe('Captions are at the top, centre.');
    const right = done(top.project, { do: 'captions_place', ids: [two], across: 'right', down: 'middle' });
    expect(right.said).toBe(`${two}: middle, right.`);
    expect(telling(right.project)).toMatchObject({ captions_place: { across: 'centre', down: 'top' }, captions: [{ id: one }, { place: { across: 'right', down: 'middle' } }] }); // prettier-ignore
    expect(done(right.project, { do: 'captions_place', across: 'left' }).said).toMatch('top, left, but for 1 with');
    expect(differs(project, right.project).join(' ')).toMatch('Where captions are was changed');
    expect(done(right.project, { do: 'captions_place', ids: [two], as_all: true }).project).toEqual(top.project);
    expect(done(project, { do: 'captions_place', down: 'bottom' }).said).toMatch('already');
    const low = done(right.project, { do: 'captions_place', height: 70, across: 'left' });
    expect(low.said).toBe('Captions are at the height 70, left, but for 1 with a place of their own.');
    expect(telling(low.project)).toMatchObject({ captions_place: { across: 'left', height: 70 } });
    expect(done(low.project, { do: 'captions_place', as_all: true }).said).toBe('Captions are at the height 70, left.');
    for (const wrong of [
      {},
      { height: 5, down: 'top' },
      { height: 5, ids: [one] },
      { ids: [], down: 'top' },
      { ids: [one], as_all: true, down: 'top' },
      { down: 'up' },
      { ids: ['n1@1'], down: 'top' },
    ])
      // prettier-ignore
      refused(project, { do: 'captions_place', ...wrong });
  });
  it('are put right, put in and taken out, by where they are in their file', () => {
    expect(said(done(project, { do: 'caption', id: `${long}@3000`, says: 'Uno', to: 2.5 }).project)).toEqual(['Uno 30-75', 'Two 90-120']); // prettier-ignore
    expect(done(project, { do: 'caption', id: `${long}@9000`, from: 3.5 }).said).toBe(`${long}@10500 says “Two” from 3.5 to 4 s.`); // prettier-ignore
    expect(said(done(project, { do: 'add_caption', at: 6, says: 'Three' }).project)).toEqual(['One 30-60', 'Two 90-120', 'Three 180-240']); // prettier-ignore
    expect(said(done(project, { do: 'remove_captions', ids: [`${long}@3000`] }).project)).toEqual(['Two 90-120']);
    expect(said(done(project, { do: 'remove_captions' }).project)).toEqual([]);
    expect(refused(project, { do: 'add_caption', at: 1.5, says: 'x' })).toMatch('there is a caption already');
    expect(refused(project, { do: 'caption', id: `${long}@1`, says: 'x' })).toMatch(`There is: ${long}@3000, ${long}@9000.`); // prettier-ignore
  });
  it('go by what is said, or are there whole', () => {
    const { project, said } = done(bare, { do: 'captions_follow', way: 'colour' });
    expect(project.follows).toBe('colour');
    expect(said).toBe('Captions go by what is said: Spoken word in colour.');
    expect(differs(bare, project)).toEqual(['How captions come on was changed.']);
    expect(telling(project)).toMatchObject({ captions_follow: 'colour' });
    expect(done(project, { do: 'captions_follow', way: 'none' }).project).toEqual(bare);
    expect(done(bare, { do: 'captions_follow', way: 'none' }).said).toMatch('already');
  });
  it('begin with the words of the script', () => {
    const { project: filmed } = done(bare, { do: 'script', shots: [{ says: 'One two three.' }] });
    const { project: next, said: words } = done(filmed, { do: 'film', shot: filmed.script![0]!.id, file: long }, { do: 'begin_captions' }); // prettier-ignore
    expect(words).toBe('There is 1 caption, from the words of the script.');
    expect(captionsIn(next)[0]!.says).toBe('One two three.');
    expect(refused(bare, { do: 'begin_captions' })).toMatch(
      'Nothing that is heard on the timeline says the words of the script',
    );
  });
});

describe('the colours of all the video', () => {
  it('have a look over them, or none, or that of the pack', () => {
    const { project, said } = done(bare, { do: 'grade', look: 'warm', strength: 0.5 });
    expect(said).toBe('All that was filmed is warm, 0.5 strong.');
    expect(telling(project)).toMatchObject({ look: { of: 'warm', strength: 0.5 } });
    expect(differs(bare, project)).toEqual(['The colours of all the video were changed.']);
    expect(done(project, { do: 'grade', look: 'none' }).project).toEqual(bare);
    expect(done(bare, { do: 'grade', look: 'none' }).said).toMatch('already');
    expect(refused(bare, { do: 'grade', look: 'as_pack' })).toMatch('there is none on');
  });
  it('are evened out, but for one that keeps its own', () => {
    const { project } = two();
    const even = done(project, { do: 'even_out', is: true, like: long });
    expect(even.said).toMatch(`to look like ${long}`);
    expect(telling(even.project)).toMatchObject({ evened_out: `to look like ${long}` });
    expect(refused(project, { do: 'even_out', is: true, like: image })).toMatch('is no clip');
    expect(refused(project, { do: 'even_out', is: false, like: long })).toMatch('like goes with');
    const { a } = two();
    const own = done(project, { do: 'own_colours', id: a, is: true });
    expect(item(own.project, a).ungraded).toBe(true);
    expect(done(own.project, { do: 'own_colours', id: a, is: false }).project).toEqual(project);
  });
});

describe('what is heard as shots come', () => {
  it('is on, as loud as is said, and off', () => {
    const { project, said } = done(bare, { do: 'sounds', on: true, volume: 0.5 });
    expect([said, project.cues]).toEqual(['Transitions and titles are heard, at 0.5.', { volume: 0.5 }]);
    expect(telling(project)).toMatchObject({ sounds: { volume: 0.5 } });
    expect(differs(bare, project)).toEqual(['The sounds of transitions and titles were changed.']);
    expect(done(project, { do: 'sounds', on: true }).said).toMatch('already');
    expect(done(project, { do: 'sounds', on: false }).project).toEqual(bare);
    expect(refused(bare, { do: 'sounds', on: false, volume: 1 })).toMatch('volume goes with on');
  });
  it('is another for one item, or none', () => {
    const { project, a } = two();
    const own = done(project, { do: 'sound_as_it_comes', id: a, of: 'pop' });
    expect(item(own.project, a).cue).toBe('pop');
    expect(done(own.project, { do: 'sound_as_it_comes', id: a, of: 'as_usual' }).project).toEqual(project);
  });
});

describe('what is told', () => {
  it('is in seconds and by names, with nothing said of what is as usual', () => {
    const { project, a, b } = two();
    const told = telling(done(project, { do: 'transition', id: b, seconds: 1 }).project) as { seconds: number; layers: unknown[]; files: unknown[] }; // prettier-ignore
    expect(told.seconds).toBe(4);
    expect(told.layers[1]).toEqual({
      id: 'n2',
      kind: 'picture',
      items: [
        { id: a, name: 'image', kind: 'image', file: image, from: 0, to: 2 },
        { id: b, name: 'image', kind: 'image', file: image, from: 1, to: 4, comes_by: 'Fade', over: 1 },
      ],
    });
    expect(told.files[0]).toEqual({ id: long, name: 'video', kind: 'video', seconds: 10, width: 1920, height: 1080, heard: true, used: false }); // prettier-ignore
  });
  it('is what is different between two, with what went along said together', () => {
    const { project, ids } = laid([0, 60], [60, 120], [120, 180], [180, 240], [240, 300]);
    const next = done(project, { do: 'length', id: ids[0]!, seconds: 1 }).project;
    expect(differs(project, next)).toEqual([
      `${ids[0]} was 0 to 2 s, and is 0 to 1 s.`,
      `${ids[1]} to ${ids[4]}, 4 in all, come 1 s sooner.`,
      'The video was 10 s, and is 9 s.',
    ]);
    expect(differs(project, done(project, { do: 'remove', ids: [ids[4]!] }).project)).toEqual([`Gone: ${ids[4]}.`, 'The video was 10 s, and is 8 s.']); // prettier-ignore
    expect(differs(project, project)).toEqual([]);
  });
});

it('cuts go to where the music changes, once it was listened to', () => {
  const { project } = laid([0, 100], [100, 200]);
  const its = project.media.find(({ kind }) => kind === 'sound')!.id;
  const sung = done(project, { do: 'add', file: its, at: 0 }).project;
  expect(refused(sung, { do: 'cuts_to_music' })).toMatch('still being listened to');
  const turns = { at: [13_000], size: [200], marked: 1 };
  const heard = putHeard(sung, new Map([[its, { beats: { at: [], bar: 0 }, turns }]]));
  const { project: next, said } = done(heard, { do: 'cuts_to_music' });
  expect(line(next)).toBe('0-130 130-200');
  expect(said).toMatch(/^1 cut goes to a change in the music, by 1\.0 s\./);
  expect(done(heard, { do: 'cuts_to_music', reach: 0.5 }).project).toBe(heard);
});

describe('an empty place', () => {
  /** Two of them, for images, from 0 to 2 s and from 2 to 5 s, with the files there to fill them. */
  const places = () => {
    const { project, a, b } = two();
    return { project: { ...again(project, USUALLY), media: project.media }, a, b };
  };
  it('is told of, and filled by its id, or the first where none is said', () => {
    const { project, a, b } = places();
    expect(JSON.stringify(telling(project))).toContain('"waits_for":"a picture"');
    const first = done(project, { do: 'fill', file: long });
    expect(first.said).toBe(`${a}, “video”, is there from 0 to 2 s.`);
    expect([item(first.project, a).what.kind, item(first.project, b).what.kind]).toEqual(['video', 'empty']);
    expect(item(done(project, { do: 'fill', id: b, file: image }).project, b).what).toEqual({ kind: 'image', media: image }); // prettier-ignore
  });
  it('cannot be filled twice, by a sound, or where there is none, nor made faster or gone in to', () => {
    const { project, a } = places();
    expect(refused(project, { do: 'fill', id: a, file: song })).toBe(`${song} is a sound, and cannot be seen.`);
    expect(refused(project, { do: 'fill', id: a, file: image }, { do: 'fill', id: a, file: image })).toContain(`${a} is not empty.`); // prettier-ignore
    expect(refused(two().project, { do: 'fill', file: image })).toBe('There is no empty place in it.');
    expect(refused(project, { do: 'speed', id: a, speed: 2 })).toBe(`${a} is an empty place, and has no speed. Its length is set by length.`); // prettier-ignore
  });
});

describe('a layout', () => {
  it('is asked for by its name, told of with what is empty, filled, and taken away again', () => {
    const { project, a } = two();
    const { project: next, said } = done(project, { do: 'layout', id: a, layout: 'beside' });
    const place = next.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'empty')!.id;
    expect(said).toBe(`${a}, ${place} are in the picture together, as beside. Still empty: ${place}.`);
    const told = JSON.stringify(telling(next));
    expect(told).toContain(`"layout":"beside","shares_the_frame_with":["${place}"],"pane":{"left":0,"right":0.5,"top":0,"bottom":1}`); // prettier-ignore
    expect(done(next, { do: 'layout', id: place, layout: 'beside' }).said).toBe(`${place} lies so already, so nothing was changed.`); // prettier-ignore
    expect(done(next, { do: 'layout', id: place, layout: 'none' }).said).toBe('There is one clip in the picture there.'); // prettier-ignore
    const filled = done(next, { do: 'fill', id: place, file: image }).project;
    expect(refused(filled, { do: 'layout', id: a, layout: 'none' })).toBe('There are 2 clips in this layout. Delete one of them first.'); // prettier-ignore
    expect(refused(project, { do: 'layout', id: a, layout: 'five' })).toContain('five');
  });
  it('has its sides moved, two that meet together, whichever of them is said first', () => {
    const { project, a } = two();
    const next = done(project, { do: 'layout', id: a, layout: 'beside' }).project;
    const { project: wider, said } = done(next, { do: 'pane', id: a, right: 0.7 });
    expect(said).toBe(`${a} goes from 0 to 0.7 across and from 0 to 1 down in wide.`);
    expect(wider.layers.flatMap(({ items }) => items.map(({ panes }) => panes?.wide.x))).toContain(0.7);
    const small = done(project, { do: 'layout', id: a, layout: 'corner' }).project;
    const place = small.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'empty')!.id;
    for (const [left, right] of [[0.05, 0.3], [0.5, 0.99]] as const)
      expect(item(done(small, { do: 'pane', id: place, left, right }).project, place).panes!.wide).toMatchObject({ x: left, wide: right - left }); // prettier-ignore
    expect(done(next, { do: 'pane', id: a, right: 0.5 }).said).toContain('already, so nothing was changed.');
    expect(refused(project, { do: 'pane', id: a, left: 0 })).toBe(`${a} is in no layout with parts. Ask for one by layout first.`); // prettier-ignore
    expect(refused(next, { do: 'pane', id: a })).toBe('Say where a side is to be: left, right, top or bottom.');
  });
});
