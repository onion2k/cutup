/** What is said before a video is saved, on projects laid out by hand. */
import { describe, expect, it } from 'vitest';
import {
  checksOf,
  drawnChecks,
  fineOf,
  gapsIn,
  hushesIn,
  inWords,
  leftOut,
  momentsOf,
  trimmed,
} from '../src/core/checks';
import { add, change, idOf } from '../src/core/edits';
import { addShot } from '../src/core/script';
import { lengthOf, PARTS, USUAL_PLACE, type Item, type Project } from '../src/core/project';
import { setMount } from '../src/core/mounting';
import { letBe, lookAgain } from '../src/core/letting';
import { addPart, setPart, spare } from '../src/core/plan';
import { film, setShot } from '../src/core/shots';
import { longStills } from '../src/core/stills';
import { files, laid, PICTURES, SOUNDS } from './scene';

const { project, long, song } = files();
const REST = { place: USUAL_PLACE, opacity: 1, volume: 1, effects: [] } as const;
const words = (from: typeof project) => checksOf(from).map((one) => one.words);

describe('what is worth a look before it is saved', () => {
  it('is where there is nothing to see, but for a blink', () => {
    expect(gapsIn(laid([10, 100], [104, 200], [230, 300]).project)).toEqual([
      { from: 0, to: 10 },
      { from: 200, to: 230 },
    ]);
    const over = add(laid([0, 100]).project, SOUNDS, { media: song }, 0);
    expect(gapsIn(over)).toEqual([{ from: 100, to: 1800 }]);
    expect(checksOf(over)).toEqual([
      { id: 'black', kind: 'warning', much: 1700, words: 'The picture is black for 56.7 s.', at: 100, ends: 1800 },
      { id: 'hook', kind: 'suggestion', much: 0, words: 'It has no hook, which says the most surprising thing first.', to: 'hook' }, // prettier-ignore
    ]);
  });
  it('is a shot that is nowhere in it, and that nothing is heard', () => {
    const one = addShot(project, { says: 'One.' });
    const three = addShot(addShot(addShot(one, { says: 'Two.' }), { sees: 'only seen' }), { says: 'Four.' });
    const filmed = film(three, idOf(one), long);
    expect(leftOut(filmed)).toEqual([2, 4]);
    expect(words(filmed)).toEqual([
      'Shots 2 and 4 of the script are not in it.',
      'No shot is marked as the hook. Use your opening shot as the hook?',
      'There are no captions, for whoever watches with no sound.',
    ]);
    const quiet = add(project, PICTURES, { media: long });
    expect(words(quiet)).toEqual([]);
    expect(words(change(quiet, idOf(quiet), { volume: 0 }))).toEqual(['There is no sound in it.']);
    expect(words(project)).toEqual([]);
  });

  it('is a shot that goes on for long after its words, but where there is music', () => {
    const one = addShot(project, { says: 'One.' });
    const [shot, voice] = [idOf(one), one.made + 1];
    const media = { id: `n${voice}`, name: 'v.wav', kind: 'sound', width: 0, height: 0, lasts: 60 * PARTS, heard: true, voice: { by: 'heart', parts: [{ says: 'One.', ends: 60 * PARTS }] } } as const; // prettier-ignore
    const said = { id: 'n901', at: 0, lasts: 60, what: { kind: 'sound', media: media.id, from: 0, speed: 100 }, shot, ...REST } as const; // prettier-ignore
    const seen = (lasts: number) => ({ id: 'n900', at: 0, lasts, what: { kind: 'video', media: long, from: 0, speed: 100 }, shot, ...REST, volume: 0 }) as const; // prettier-ignore
    const spoken = (lasts: number, ...sounds: Item[]): Project => ({
      ...one,
      made: 999,
      media: [...one.media, media],
      layers: [
        { id: PICTURES, kind: 'picture', items: [seen(lasts)] },
        { id: SOUNDS, kind: 'sound', items: [said, ...sounds] },
      ],
    });
    // The voice ends at 60, and 45 frames are let go.
    expect(hushesIn(spoken(105))).toEqual([]);
    expect(hushesIn(spoken(106))).toEqual([{ from: 60, to: 106, id: 'n900' }]);
    // A quarter of a second of it is left at each end, and the voice is as it was.
    const cut = trimmed(spoken(150));
    expect(hushesIn(cut)).toEqual([]);
    expect(lengthOf(cut)).toBe(75);
    expect(cut.layers[1]!.items[0]).toMatchObject({ at: 0, lasts: 60 });
    expect(trimmed(spoken(105))).toEqual(spoken(105));
    expect(words(spoken(150))).toContain('Nothing is heard for 3.0 s in a shot that is spoken.');
    const music = { id: 'n902', at: 60, lasts: 90, what: { kind: 'sound', media: song, from: 0, speed: 100 }, ...REST } as const; // prettier-ignore
    expect(hushesIn(spoken(150, music))).toEqual([]);
    expect(hushesIn(spoken(150, { ...music, volume: 0 }))).toEqual([{ from: 60, to: 150, id: 'n900' }]);
    // Its picture ends before its words do, which is said by its number.
    expect(words(spoken(30))).toEqual(['Only the background is seen for 1.0 s in shot 1.', 'There are no captions, for whoever watches with no sound.']); // prettier-ignore
    // Less than half a second of that would be a flash, and stays black.
    expect(words(spoken(50))[0]).toBe('The picture is black for 0.3 s in shot 1.');
    const said1 = { ...media, captions: [{ from: 0, to: 60 * PARTS, says: 'One.' }] };
    const captioned = spoken(60);
    expect(words({ ...captioned, media: captioned.media.map((one) => (one.id === media.id ? said1 : one)) })).toEqual([]); // prettier-ignore
  });

  it('is a video with no hook, or a long one, but for a short video and one that is to do without', () => {
    const none = 'It has no hook, which says the most surprising thing first.';
    expect(words(laid([0, 449]).project)).not.toContain(none);
    expect(words(laid([0, 450]).project)).toContain(none);
    const plain = laid([0, 450], [450, 500]).project;
    expect(checksOf(plain).find(({ id }) => id === 'hook')).toMatchObject({
      kind: 'suggestion',
      words: none,
      to: 'hook',
    });
    expect(words(spare(plain, 'hook', true))).not.toContain(none);
    // One that is written and not filmed is said once, as a shot that is not in it.
    const written = addPart(plain, 'hook', 'Guess what.');
    expect(words(written)).toContain('Shot 1 of the script is not in it.');
    expect(words(written)).not.toContain(none);
    const hooked = (ends: number) => { const { project, ids } = laid([0, ends], [ends, 500]); const hook = addPart(project, 'hook', 'Guess what.'); const more = addPart(hook, 'chapter', 'It is so.'); return setShot(setShot(more, ids[0]!, idOf(hook)), ids[1]!, idOf(more)); }; // prettier-ignore
    expect(words(hooked(314)).join()).not.toMatch(/hook/);
    expect(checksOf(hooked(315)).find(({ id }) => id === 'long-hook')).toMatchObject({
      kind: 'suggestion',
      words: 'The hook takes 11 s. Best is about 8 seconds.',
      at: 0,
      ends: 315,
    });
  });

  it('asks for the opening shot as the hook, and no more once it is that', () => {
    const { project, ids } = laid([0, 400], [400, 500]);
    const one = addShot(project, { says: 'One.' });
    const two = addShot(one, { says: 'Two.' });
    const filmed = setShot(setShot(two, ids[0]!, idOf(one)), ids[1]!, idOf(two));
    expect(words(filmed)).toContain('No shot is marked as the hook. Use your opening shot as the hook?');
    expect(words(setPart(filmed, idOf(one), 'hook')).join()).not.toContain('marked');
  });
  it('is an error where a file is not here, which cannot be let be', () => {
    const quiet = add(project, PICTURES, { media: long });
    const gone = (from: Project) => checksOf(from, (id) => id !== long);
    expect(gone(quiet)).toMatchObject([{ id: 'missing', kind: 'error', to: 'files' }]);
    expect(gone(letBe(quiet, 'missing', 9))).toHaveLength(1);
    // One that is in none of it is not missed.
    expect(gone(project)).toEqual([]);
    expect(fineOf(quiet).join()).toContain('files are here');
    expect(fineOf(quiet, () => false).join()).not.toContain('files are here');
  });
  it('says no more of what was let be, until there is more of it', () => {
    const black = laid([0, 100], [130, 200]).project;
    const [found] = checksOf(black);
    expect(found).toMatchObject({ id: 'black', much: 30 });
    expect(inWords(found!)).toBe('Warning, at 3.33 s: The picture is black for 1.0 s.');
    const left = letBe(black, 'black', 30);
    expect(words(left).join()).not.toContain('black');
    // It is no better than it was for that.
    expect(fineOf(left).join()).not.toContain('all the way');
    expect(words({ ...laid([0, 100], [131, 200]).project, letBe: left.letBe! }).join()).toContain('black');
    expect(letBe(left, 'black', 20)).toBe(left);
    expect(letBe(left, 'black', 40).letBe).toEqual([{ check: 'black', much: 40 }]);
    expect(lookAgain(left)).toEqual(black);
    expect(lookAgain(black)).toBe(black);
  });

  describe('is what stands still for long', () => {
    const card = (text: string, lasts: number, more: object = {}, style = 'title') => ({ id: 'n900', at: 0, lasts, what: { kind: 'title', text, style, ...more }, ...REST }) as Item; // prettier-ignore
    const on = (...all: Item[][]): Project => ({ ...project, made: 999, layers: [{ id: SOUNDS, kind: 'sound', items: [] }, ...all.map((items, i) => ({ id: `n95${i}`, kind: 'picture' as const, items }))] }); // prettier-ignore
    const picture = (lasts: number, more: Partial<Item> = {}, at = 0): Item => ({ id: `n8${at}`, at, lasts, what: { kind: 'image', media: 'n3' }, ...REST, ...more }); // prettier-ignore
    const clip = { ...picture(400), id: 'n700', what: { kind: 'video', media: long, from: 0, speed: 100 } } as Item;

    it('a card over 5 s, or for longer than it takes to be read', () => {
      expect(longStills(on([card('Two words', 150)]))).toEqual([]);
      expect(longStills(on([card('Two words', 151)]))).toEqual([{ from: 0, to: 151, card: true }]);
      const many = 'word '.repeat(20);
      expect(longStills(on([card(many, 300)]))).toEqual([]);
      expect(longStills(on([card(many, 301)]))).toHaveLength(1);
      expect(words(on([card('Two words', 180)]))).toContain('A card stands still for 6.0 s.');
    });
    it('but from when its words have come, and not one that moves throughout', () => {
      const comes = (id: string) => ({ appears: { id, by: 'word', lasts: 30 } });
      expect(longStills(on([card('Two words', 180, comes('rise'))]))).toEqual([]);
      expect(longStills(on([card('Two words', 181, comes('rise'))]))).toEqual([{ from: 30, to: 181, card: true }]);
      expect(longStills(on([card('Two words', 900, comes('drift'))]))).toEqual([]);
      expect(longStills(on([card('Two words', 151, comes('unheard'))]))).toHaveLength(1);
    });
    it('a picture over 8 s, up to where it moves or anything else comes', () => {
      expect(longStills(on([picture(240)]))).toEqual([]);
      expect(longStills(on([picture(241)]))).toEqual([{ from: 0, to: 241, card: false }]);
      const size = [{ at: 0, value: 1, ease: 'straight' as const }, { at: 100, value: 2, ease: 'straight' as const }]; // prettier-ignore
      expect(longStills(on([picture(340, { place: { ...USUAL_PLACE, size } })]))).toEqual([]);
      expect(longStills(on([picture(400, { place: { ...USUAL_PLACE, size } })]))).toEqual([{ from: 100, to: 400, card: false }]); // prettier-ignore
      expect(longStills(on([picture(200), picture(200, {}, 200)]))).toEqual([]);
      expect(longStills(on([picture(400)], [picture(10, {}, 200)]))).toEqual([]);
      expect(longStills(on([picture(400, { effects: [{ id: 'Grain', settings: {}, strength: 1 }] })]))).toEqual([]);
    });
    it('and not over a clip that goes on, but where the card hides it', () => {
      expect(longStills(on([clip], [card('A name', 300, {}, 'strip')]))).toEqual([]);
      expect(longStills(on([clip], [card('Two words', 300)]))).toEqual([{ from: 0, to: 300, card: true }]);
      expect(longStills(on([clip], [{ ...card('Two words', 300), opacity: 0.5 }]))).toEqual([]);
    });
  });
  it('is drawn at a moment of each clip that is by itself, as something is said where that is so', () => {
    const { project: two } = laid([0, 100], [100, 200]);
    expect(momentsOf(two).map(({ at, all, alone }) => [at, all.length, alone.length])).toEqual([[49, 1, 1], [149, 1, 1]]); // prettier-ignore
    const clip = add(project, PICTURES, { media: long }, 0);
    const captioned = { ...clip, media: clip.media.map((one) => (one.id === long ? { ...one, captions: [{ from: 40 * PARTS, to: 60 * PARTS, says: 'Hello.' }] } : one)) }; // prettier-ignore
    const [moment] = momentsOf(captioned);
    expect(moment!.at).toBe(49);
    expect(moment!.caption).toBeDefined();
  });
  it('is drawn with the background behind a clip in a part of the frame, or nothing round it would be black', () => {
    const clip = add(project, PICTURES, { media: long }, 0);
    const layers = (from: Project) => momentsOf(from).map(({ all, alone }) => [all.map(({ layer }) => layer), alone.length]); // prettier-ignore
    expect(layers(clip)).toEqual([[[PICTURES], 1]]);
    const id = clip.layers.flatMap(({ items }) => items)[0]!.id;
    expect(layers(setMount(clip, id, 'browser'))).toEqual([[['backdrop', PICTURES], 1]]);
  });
  it('is what a drawing shows: a caption over a picture, and black round one', () => {
    const [yes, no] = [true, false];
    const full = Array<boolean>(20).fill(yes);
    const some = full.map((_, i) => i < 10);
    const at = (caption: boolean[], alone = some, all = full) => ({ at: 7, all, alone, caption });
    expect(drawnChecks([at(full.map((_, i) => i >= 10))])).toEqual([]);
    expect(drawnChecks([at(full.map((_, i) => i >= 8 && i < 12))])).toMatchObject([{ kind: 'warning', words: 'The captions lie over the picture.', at: 7 }]); // prettier-ignore
    // One that fills the frame is meant to have them on it.
    expect(drawnChecks([at(some, full)])).toEqual([]);
    expect(drawnChecks([{ at: 3, all: some, alone: some }, { at: 9, all: some, alone: some }])).toMatchObject([{ kind: 'warning', words: 'There is black round the picture 2 times, as nothing covers all of the frame.', at: 3 }]); // prettier-ignore
    // One dot in twenty is let go.
    expect(drawnChecks([{ at: 3, all: full.map((_, i) => (i ? yes : no)), alone: full }])).toEqual([]);
  });
});
