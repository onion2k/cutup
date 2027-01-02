/** What is behind a voice with nothing filmed for it, on projects whose frames were worked out by hand. */
import { describe, expect, it } from 'vitest';
import { layersAt, seenAt } from '../src/core/at';
import { backdropShown, backdropsIn } from '../src/core/backdrop';
import { BACKDROP, BEHIND, cardOf, CARDS, filesOfCards } from '../src/core/cards';
import { gapsIn } from '../src/core/checks';
import { add, addCard, addMedia, change, idOf, trimEnd } from '../src/core/edits';
import { USUAL_PACK, type Pack } from '../src/core/pack';
import { FRAMES, type FrameId, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot } from '../src/core/script';
import { film } from '../src/core/shots';
import { ME, voiced } from '../src/core/voice';
import { files, laid, PICTURES, SOUNDS } from './scene';

/** With a voice of so many frames for a shot of its own, from a frame on. */
function say(project: Project, frames: number, at = 0): Project {
  const shot = addShot(project, { says: 'x' });
  const file = addMedia(shot, { kind: 'sound', name: 'v', lasts: frames * 100, width: 0, height: 0, heard: true });
  const said = voiced(file, idOf(shot), idOf(file), { by: ME, parts: [{ says: 'x', ends: frames * 100 }] });
  return { ...said, layers: said.layers.map((one) => (one.id === SOUNDS ? { ...one, items: [{ ...one.items[0]!, at }] } : one)) }; // prettier-ignore
}
const voiceOf = (project: Project) => project.layers.find(({ id }) => id === SOUNDS)!.items[0]!;
const at = (project: Project, frame: number) => seenAt(project, frame).map(({ layer }) => layer);

describe('a voice with nothing filmed for it', () => {
  it('has the background from its first frame to its last, and nothing is put in the project', () => {
    const project = say(files().project, 60);
    expect(backdropsIn(project)).toEqual([{ from: 0, to: 60 }]);
    expect([0, 59, 60].map((frame) => at(project, frame))).toEqual([['backdrop'], ['backdrop'], []]);
    expect(layersAt(project, 0)).toEqual([]);
    expect(gapsIn(project)).toEqual([]);
    const read = readProject(JSON.parse(writeProject(project)));
    expect(read).toMatchObject({ project, problems: [] });
    expect(writeProject(project)).not.toContain(BACKDROP);
  });
  it('has it for all of the time between two pictures, the quiet before and after it too', () => {
    // A picture to 100 and one from 200, and a voice from 120 to 180.
    const project = say(laid([0, 100], [200, 300]).project, 60, 120);
    expect(backdropsIn(project)).toEqual([{ from: 100, to: 200 }]);
    expect([99, 100, 199, 200].map((frame) => at(project, frame).includes('backdrop'))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
  it('has none once it is filmed, or nothing is heard of it, or the sound is no voice', () => {
    const { project, song, long } = files();
    const spoken = say(project, 60);
    const filmed = film(spoken, spoken.script![0]!.id, long);
    expect(backdropsIn(filmed)).toEqual([]);
    expect(backdropsIn(change(spoken, voiceOf(spoken).id, { volume: 0 }))).toEqual([]);
    const music = add(project, SOUNDS, { media: song }, 0);
    expect(backdropsIn(music)).toEqual([]);
    expect(gapsIn(music)).toEqual([{ from: 0, to: 1800 }]);
  });
  it('has it where its clip is over long before it, and not for a flash', () => {
    const over = (left: number) => {
      const { project, image } = files();
      const spoken = say(project, 100);
      const shown = add(spoken, PICTURES, { media: image }, 0);
      return trimEnd(shown, idOf(shown), 100 - left);
    };
    expect(backdropsIn(over(15))).toEqual([{ from: 85, to: 100 }]);
    expect(backdropsIn(over(14))).toEqual([]);
    expect(gapsIn(over(14))).toEqual([{ from: 86, to: 100 }]);
  });
  it('has it behind a name strip, and not behind a card', () => {
    const spoken = say(files().project, 60);
    expect(at(addCard(spoken, 'strip', 0), 10)).toEqual(['backdrop', expect.any(String)]);
    expect(at(addCard(spoken, 'title', 0), 10)).toEqual([PICTURES]);
  });
  it('is known of before it comes, so that it is ready', () => {
    const project = say(laid([0, 100]).project, 60, 100);
    expect([39, 40, 159, 160].map((frame) => !!backdropShown(project, frame, 60))).toEqual([false, true, true, false]);
    expect(backdropShown(project, 99)).toBeUndefined();
  });
  it('needs the fonts of the pack', () => {
    const project = say(files().project, 60);
    const font = addMedia(project, { kind: 'font', name: 'f', lasts: 0, width: 0, height: 0, heard: false });
    expect(filesOfCards({ ...font, pack: { ...USUAL_PACK, fonts: { heading: idOf(font) } } })).toEqual([idOf(font)]);
  });
});

describe('the background', () => {
  it('is the title card with only its bars, and whose series it is', () => {
    const { ground, marks, lines, picture } = cardOf({ style: BACKDROP }, undefined);
    expect([ground, marks, lines.map(({ name }) => name), picture]).toEqual(['paper', CARDS.title.marks.slice(0, 2), ['series'], undefined]); // prettier-ignore
  });
  it('is as the pack has its title card', () => {
    const box = (part: (width: number, height: number) => readonly [number, number, number, number]) =>
      Object.fromEntries(Object.entries(FRAMES).map(([id, { width, height }]) => [id, part(width, height)])) as Record<FrameId, readonly [number, number, number, number]>; // prettier-ignore
    const side = { colour: 'accent', at: box((_, height) => [0, 0, 40, height]) } as const;
    const block = { colour: 'second', at: box(() => [100, 100, 300, 300]) } as const;
    const line = { colour: 'paper', at: box((width) => [50, 50, Math.ceil(0.9 * width), 4]) } as const;
    const short = { colour: 'paper', at: box((width) => [50, 90, Math.ceil(0.9 * width) - 1, 4]) } as const;
    const look = { name: 'Title', ground: 'ink', marks: [side, block, line, short], lines: [], asks: {} } as const;
    const pack: Pack = { ...USUAL_PACK, cards: { title: { text: 'x', look } } };
    // Behind parts of the frame there are no lines but those of a pack.
    expect(cardOf({ style: BEHIND }, undefined).marks).toEqual([]);
    expect(cardOf({ style: BEHIND }, pack).marks).toEqual([side, line]);
    expect(cardOf({ style: BACKDROP }, pack)).toMatchObject({ ground: 'ink', marks: [side, line], lines: [] });
  });
});
