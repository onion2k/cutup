/** What is said before a video is saved, on projects laid out by hand. */
import { describe, expect, it } from 'vitest';
import { checksOf, drawnChecks, gapsIn, hushesIn, leftOut, momentsOf } from '../src/core/checks';
import { add, change, idOf } from '../src/core/edits';
import { addShot } from '../src/core/script';
import { PARTS, USUAL_PLACE, type Item, type Project } from '../src/core/project';
import { film } from '../src/core/shots';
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
    expect(checksOf(over)).toEqual([{ words: 'The picture is black for 56.7 s.', at: 100 }]);
  });
  it('is a shot that is nowhere in it, and that nothing is heard', () => {
    const one = addShot(project, { says: 'One.' });
    const three = addShot(addShot(addShot(one, { says: 'Two.' }), { sees: 'only seen' }), { says: 'Four.' });
    const filmed = film(three, idOf(one), long);
    expect(leftOut(filmed)).toEqual([2, 4]);
    expect(words(filmed)).toEqual(['Shots 2 and 4 of the script are not in it.']);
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
    expect(hushesIn(spoken(106))).toEqual([{ from: 60, to: 106 }]);
    expect(words(spoken(150))).toEqual(['Nothing is heard for 3.0 s in a shot that is spoken.']);
    const music = { id: 'n902', at: 60, lasts: 90, what: { kind: 'sound', media: song, from: 0, speed: 100 }, ...REST } as const; // prettier-ignore
    expect(hushesIn(spoken(150, music))).toEqual([]);
    expect(hushesIn(spoken(150, { ...music, volume: 0 }))).toEqual([{ from: 60, to: 150 }]);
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
  it('is what a drawing shows: a caption over a picture, and black round one', () => {
    const [yes, no] = [true, false];
    const full = Array<boolean>(20).fill(yes);
    const some = full.map((_, i) => i < 10);
    const at = (caption: boolean[], alone = some, all = full) => ({ at: 7, all, alone, caption });
    expect(drawnChecks([at(full.map((_, i) => i >= 10))])).toEqual([]);
    expect(drawnChecks([at(full.map((_, i) => i >= 8 && i < 12))])).toEqual([{ words: 'The captions lie over the picture.', at: 7 }]); // prettier-ignore
    // One that fills the frame is meant to have them on it.
    expect(drawnChecks([at(some, full)])).toEqual([]);
    expect(drawnChecks([{ at: 3, all: some, alone: some }, { at: 9, all: some, alone: some }])).toEqual([{ words: 'There is black round the picture 2 times, as nothing covers all of the frame.', at: 3 }]); // prettier-ignore
    // One dot in twenty is let go.
    expect(drawnChecks([{ at: 3, all: full.map((_, i) => (i ? yes : no)), alone: full }])).toEqual([]);
  });
});
