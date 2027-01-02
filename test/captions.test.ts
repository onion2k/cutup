/** Captions, on clips whose times are worked out by hand. A frame is 100 of a file at its usual speed. */
import { describe, expect, it } from 'vitest';
import { layersAt, seenAt } from '../src/core/at';
import * as core from '../src/core/captions';
import { CARDS, cardsIn, filesOfCards } from '../src/core/cards';
import { MORE } from '../src/core/figures';
import * as edits from '../src/core/edits';
import { begun, filesToHear, piecesOf } from '../src/core/fromscript';
import { faceOf } from '../src/core/face';
import { USUAL_PACK } from '../src/core/pack';
import type { Caption, Item, Project, Shot } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { files, PICTURES, SOUNDS } from './scene';

const { project: empty, long, short, song } = files();
/** A video of ten seconds with two captions, from 1 s to 2 s and on to 4 s, and all of it on the timeline. */
const TWO: Caption[] = [
  { says: 'One', from: 3000, to: 6000 },
  { says: 'Two', from: 6000, to: 12_000 },
];
const start = edits.add(core.putCaptions(empty, long, TWO), PICTURES, { media: long });
const id = edits.idOf(start);
const one = { media: long, i: 0 };
const two = { media: long, i: 1 };
const says = (project: Project, frame: number) => core.captionAt(project, frame)?.says;
const list = (project: Project) => core.captionsIn(project).map(({ says, at, ends }) => `${says} ${at}-${ends}`).join(', '); // prettier-ignore
const timed = (project: Project, media = long) => (project.media.find((one) => one.id === media)!.captions ?? []).map(({ says, from, to }) => `${says} ${from}-${to}`).join(', '); // prettier-ignore

describe('the caption at a frame', () => {
  it('is there from the frame it begins at up to that it ends at', () => {
    expect([29, 30, 59, 60, 119, 120].map((frame) => says(start, frame))).toEqual([undefined, 'One', 'One', 'Two', 'Two', undefined]); // prettier-ignore
    expect(list(start)).toBe('One 30-60, Two 60-120');
  });
  it('stays on its words however its item is trimmed, moved, cut or sped up', () => {
    expect(list(edits.trimStart(start, id, 45))).toBe('One 45-60, Two 60-120');
    expect(list(edits.move(start, id, 100))).toBe('One 130-160, Two 160-220');
    // The place of a frame is its middle, so at twice the speed a caption at frame 60 of the file is at 30.
    expect(list(edits.setSpeed(start, id, 200))).toBe('One 15-30, Two 30-60');
    expect(list(edits.setSpeed(start, id, 50))).toBe('One 60-120, Two 120-240');
    const cut = edits.split(start, id, 80);
    expect(list(cut)).toBe('One 30-60, Two 60-120');
    // Its end is taken away, and what comes after closes up.
    const less = edits.remove(edits.split(cut, edits.idOf(cut), 100), [edits.idOf(cut)], true);
    expect(list(less)).toBe('One 30-60, Two 60-100');
  });
  it('is of what can be heard, or of what has no sound at all', () => {
    expect(list(edits.change(start, id, { volume: 0 }))).toBe('');
    const later = edits.change(start, id, { volume: [{ at: 40, value: 0, ease: 'hold' }, { at: 90, value: 1, ease: 'hold' }] }); // prettier-ignore
    expect(list(later)).toBe('Two 90-120');
    expect([says(later, 89), says(later, 90)]).toEqual([undefined, 'Two']);
    const silent = edits.add(core.putCaptions(empty, short, [{ says: 'Quiet', from: 0, to: 500 }]), PICTURES, { media: short }); // prettier-ignore
    expect(list(silent)).toBe('Quiet 0-5');
  });
  it('is that of a sound before that of a video, and one that says nothing hides none', () => {
    const talks = (says: string) => edits.add(core.putCaptions(start, song, [{ says, from: 0, to: 4500 }]), SOUNDS, { media: song }, 0); // prettier-ignore
    expect([says(talks('Voice'), 35), says(talks('Voice'), 45), says(talks(' '), 35)]).toEqual(['Voice', 'One', 'One']);
  });
  it('is that of the clip that came last, where one becomes another', () => {
    const joined = edits.setJoin(edits.add(start, PICTURES, { media: long }), `n${start.made + 1}`, 60);
    const both = core.putCaptions(joined, long, [{ says: 'All', from: 0, to: 30_000 }]);
    // The second is of the same caption, so it is told apart by where it is in it.
    expect(core.captionAt(both, 299)).toMatchObject({ says: 'All' });
    const parts = core.putCaptions(joined, long, [{ says: 'Start', from: 0, to: 6000 }, { says: 'End', from: 24_000, to: 30_000 }]); // prettier-ignore
    expect([says(parts, 239), says(parts, 240)]).toEqual([undefined, 'Start']);
  });
  it('is over all else, on the card of the pack, and is no part of the picture a project is known by', () => {
    const [clip, caption] = seenAt(start, 40);
    expect(clip).toEqual(layersAt(start, 40)[0]);
    expect(caption).toMatchObject({ one: { what: { kind: 'title', text: 'One', style: 'captions' }, opacity: 1 } });
    expect(seenAt(start, 20)).toEqual(layersAt(start, 20));
    const face = faceOf(edits.trimStart(start, id, 40))!;
    expect(layersAt(face.project, face.frame)).toHaveLength(1);
    expect(cardsIn(start)).toEqual(['title', 'credits', 'strip', 'list', 'ticker', ...Object.keys(MORE)]);
    expect(Object.keys(CARDS)).toContain('captions');
  });
  it('has the fonts of the pack handed over for it', () => {
    const font = { kind: 'font', name: 'a.ttf', lasts: 0, width: 0, height: 0, heard: false } as const;
    const with_ = (project: Project) => {
      const next = edits.addMedia(project, font);
      return filesOfCards({ ...next, pack: { ...USUAL_PACK, fonts: { body: edits.idOf(next) } } });
    };
    expect([with_(start).length, with_(empty).length]).toEqual([1, 0]);
  });
});

describe('a caption that is changed', () => {
  it('says something else, and no more than there is room for', () => {
    expect(list(core.setCaption(start, one, 'Won'))).toBe('Won 30-60, Two 60-120');
    expect(core.setCaption(start, one, 'One')).toBe(start);
    expect(core.setCaption(start, { media: long, i: 9 }, 'x')).toBe(start);
    expect(core.captionsIn(core.setCaption(start, one, 'x'.repeat(300)))[0]!.says).toHaveLength(200);
  });
  it('is cut in two by its letters, and joined again', () => {
    const more = core.setCaption(start, two, 'aaaa bbbbbbbbb');
    // 5 of 15 parts of 60 frames.
    const cut = core.splitCaption(more, two, 5);
    expect(timed(cut)).toBe('One 3000-6000, aaaa 6000-8000, bbbbbbbbb 8000-12000');
    expect(core.splitCaption(more, two, 0)).toBe(more);
    expect(core.splitCaption(more, two, 14)).toBe(more);
    expect(timed(core.joinCaption(cut, { media: long, i: 2 }))).toBe(timed(more));
    expect(core.joinCaption(cut, one)).toBe(cut);
    const full = core.setCaption(core.setCaption(start, one, 'x'.repeat(100)), two, 'x'.repeat(100));
    expect(core.joinCaption(full, two)).toBe(full);
  });
  it('is taken out, or all of them are', () => {
    expect(timed(core.removeCaption(start, one))).toBe('Two 6000-12000');
    const none = core.clearCaptions(start);
    expect(none.media.some((file) => 'captions' in file)).toBe(false);
    expect(core.clearCaptions(none)).toBe(none);
  });
  it('begins where the line is, and that before it goes along', () => {
    expect(timed(core.startCaption(start, two, 50))).toBe('One 3000-5000, Two 5000-12000');
    expect(timed(core.startCaption(start, two, 70))).toBe('One 3000-7000, Two 7000-12000');
    // It would be there after its own end, so it is moved whole, and there is a gap that was not.
    expect(timed(core.startCaption(start, one, 70))).toBe('One 7000-10000, Two 10000-16000');
    expect(core.startCaption(start, two, 30)).toBe(start);
    expect(core.startCaption(start, one, 30)).toBe(start);
    // Two would end at 31600, past the end of the file.
    expect(core.startCaption(start, one, 226)).toBe(start);
    const moved = edits.move(start, id, 100);
    expect(timed(core.startCaption(moved, two, 150))).toBe('One 3000-5000, Two 5000-12000');
    expect(core.startCaption(moved, two, 50)).toBe(moved);
  });
  it('ends where the line is, and the next goes along or makes way', () => {
    // The frame at the line is the last that has it.
    expect(timed(core.endCaption(start, one, 49))).toBe('One 3000-5000, Two 5000-12000');
    expect(timed(core.endCaption(start, one, 79))).toBe('One 3000-8000, Two 8000-12000');
    expect(timed(core.endCaption(start, one, 129))).toBe('One 3000-13000, Two 13000-19000');
    expect(core.endCaption(start, one, 29)).toBe(start);
    expect(timed(core.endCaption(start, two, 99))).toBe('One 3000-6000, Two 6000-10000');
  });
  it('is moved as long as it was, up to those beside it and no farther than its clip', () => {
    expect(timed(core.shiftCaption(start, two, 10))).toBe('One 3000-6000, Two 7000-13000');
    expect(timed(core.shiftCaption(start, one, -900))).toBe('One 0-3000, Two 6000-12000');
    expect(timed(core.shiftCaption(start, two, 900))).toBe('One 3000-6000, Two 24000-30000');
    // Right against each other, neither goes over the other.
    expect(core.shiftCaption(start, one, 5)).toBe(start);
    expect(core.shiftCaption(start, two, -5)).toBe(start);
    // At twice the speed a frame of the video is two of the file.
    expect(timed(core.shiftCaption(edits.setSpeed(start, id, 200), two, 10))).toBe('One 3000-6000, Two 8000-14000');
  });
  it('is put in at the line, up to the next', () => {
    const made = core.addCaption(start, 10)!;
    expect([timed(made.project), made.which]).toEqual([' 1000-3000, One 3000-6000, Two 6000-12000', { media: long, i: 0 }]); // prettier-ignore
    expect(core.addCaption(start, 40)).toBeUndefined();
    expect(timed(core.addCaption(start, 200)!.project)).toContain(' 20000-26000');
    expect(core.addCaption(start, 400)).toBeUndefined();
    // A voice and music on layers of their own, with the music in front: it is the voice that says it.
    const sounds = edits.addLayer(edits.addLayer(edits.addLayer(empty, 'picture'), 'sound'), 'sound');
    const [voice, music] = sounds.layers.filter(({ kind }) => kind === 'sound').slice(-2).map(({ id }) => id) as [string, string]; // prettier-ignore
    const both = edits.add(edits.add(sounds, voice, { media: song }, 0), music, { media: long }, 0);
    const under = { ...both, layers: both.layers.map((one) => (one.id === music ? { ...one, under: 0.25 } : one)) };
    expect(core.addCaption(under, 10)?.which.media ?? 'none').toBe(song);
    const told = { ...both, media: both.media.map((one) => (one.id === song ? { ...one, voice: { by: 'heart', parts: [] } } : one)) }; // prettier-ignore
    expect(core.addCaption(told, 10)?.which.media ?? 'none').toBe(song);
  });
  it('is read as no longer than one can be', () => {
    const captions = [{ says: 'a'.repeat(300), from: 0, to: 100 }];
    const read = readProject({ ...start, media: start.media.map((one) => (one.id === long ? { ...one, captions } : one)) }); // prettier-ignore
    expect('project' in read && timed(read.project)).toBe(`${'a'.repeat(200)} 0-100`);
  });
  it('is kept and read as it was, and one that is no good is named', () => {
    expect(readProject(JSON.parse(writeProject(start)))).toEqual({ project: start, problems: [] });
    const odd = [{ says: 'a', from: 0, to: 100 }, { says: 'b', from: 50, to: 200 }, { says: 4, from: 200, to: 300 }, { says: 'c', from: 300, to: 300 }, { says: 'd', from: 400, to: 1e9 }, 'e']; // prettier-ignore
    const read = readProject({ ...start, media: start.media.map((one) => ({ ...one, captions: odd })) });
    expect('project' in read && timed(read.project)).toBe('a 0-100');
    // An image has no time for any.
    expect('problems' in read && read.problems).toEqual(['5 captions of video could not be read.', '5 captions of video could not be read.', '6 captions of image could not be read.', '5 captions of sound could not be read.']); // prettier-ignore
    expect('project' in read && read.project.media.filter((one) => 'captions' in one)).toHaveLength(3);
  });
});

describe('words cut into captions', () => {
  const cut = (text: string) => piecesOf(text).map(({ says, stops }) => says + (stops ? '|' : ''));
  it('are cut where a sentence ends, or at a comma, or evenly', () => {
    expect(cut('This is the first sentence. And here is another one of them.')).toEqual(['This is the first sentence.|', 'And here is another one of them.|']); // prettier-ignore
    expect(cut('When the first of them is over, there is one more to come.')).toEqual(['When the first of them is over,', 'there is one more to come.|']); // prettier-ignore
    // 48 letters are two of 24, and not one of 42 with a word left over.
    expect(cut('one two three four five six seven eight nine ten')).toEqual(['one two three four five', 'six seven eight nine ten|']); // prettier-ignore
  });
  it('are not left to flash by', () => {
    expect(cut('Hi. I am Ada, and I build engines. Yes.')).toEqual(['Hi. I am Ada, and I build engines. Yes.|']);
  });
  it('do not leave one word by itself', () => {
    expect(cut("Most teams buy an AI tool before they know what it's for.")).toEqual(['Most teams buy an AI tool', "before they know what it's for.|"]); // prettier-ignore
    const [, last] = cut('aaaaaaaaaa bbbbbbbbbb cccccccccc ddddddd eeeeeeeeeeeeeeeeeeeeee');
    expect(last).toBe('ddddddd eeeeeeeeeeeeeeeeeeeeee|');
  });
  it('have all their letters, whatever they are', () => {
    for (const text of ['x'.repeat(500), '\u{1F600}'.repeat(150), 'word '.repeat(300), 'a, '.repeat(200)]) {
      expect(cut(text).join('').replace(/[\s|]/g, '')).toBe(text.replace(/\s/g, ''));
      expect(Math.max(...piecesOf(text).map(({ says }) => says.length))).toBeLessThanOrEqual(200);
    }
    expect(cut(' \n ')).toEqual([]);
  });
});

/** Loud where somebody speaks, by the frames of the file. */
const loudly = (...spans: [number, number][]) =>
  Float32Array.from({ length: 1800 }, (_, i) => (spans.some(([from, to]) => from <= i && i < to) ? 0.5 : 0));
const shot = (id: string, says: string): Shot => ({ id, says, sees: '' });
const shotOf = (project: Project, id: string, shot: string): Project => ({ ...project, layers: project.layers.map((layer) => ({ ...layer, items: layer.items.map((item): Item => (item.id === id ? { ...item, shot } : item)) })) }); // prettier-ignore
const bare = core.clearCaptions(start);
const A = 'aaaaaaaaa aaaaaaaaa.';
const B = 'bbbbbbbbb bbbbbbbbb.';

describe('captions begun from the script', () => {
  const linked = shotOf({ ...bare, script: [shot('n50', `${A} ${B}`)] }, id, 'n50');

  it('are spread over the item of their shot, by their letters', () => {
    expect(timed(begun(linked, () => undefined))).toBe(`${A} 0-15000, ${B} 15000-30000`);
    // Eight letters are too few to be by themselves, and twelve are not: 19 and 13 parts, one for each beside its letters.
    const more = { ...linked, script: [shot('n50', `${A} bbbb bbbb.`)] };
    expect(timed(begun(more, () => undefined))).toBe(`${A} bbbb bbbb. 0-30000`);
    const uneven = { ...linked, script: [shot('n50', `${A} bbbbbb bbbbbb.`)] };
    expect(timed(begun(uneven, () => undefined))).toBe(`${A} 0-17813, bbbbbb bbbbbb. 17813-30000`);
  });
  it('go by where somebody speaks, and end with a rest that is near', () => {
    const long_ = `${A} ${A}`.replace('aaa.', 'aaa');
    const script = [shot('n50', `${long_} ${long_.replaceAll('a', 'b')}`)];
    // He speaks for 80 frames, rests for 60, and speaks for 100. One frame is left on either side of a rest.
    const said = begun({ ...linked, script }, () => loudly([20, 100], [160, 260]));
    const [first, second] = said.media.find(({ id }) => id === long)!.captions!;
    expect([first!.from, first!.to, second!.from, second!.to]).toEqual([1900, 10_100, 15_900, 26_100]);
  });
  it('are of the voice of a shot, by the parts it was said in, and not of its picture', () => {
    const said = {
      by: 'me',
      parts: [
        { says: 'First of all.', ends: 6000 },
        { says: 'And last.', ends: 9000 },
      ],
    };
    const voiced = edits.add({ ...linked, media: linked.media.map((one) => (one.id === song ? { ...one, voice: said } : one)) }, SOUNDS, { media: song }, 0); // prettier-ignore
    const all = begun(shotOf(voiced, edits.idOf(voiced), 'n50'), () => undefined);
    expect([timed(all), timed(all, song)]).toEqual(['', 'First of all. 0-6000, And last. 6000-9000']);
    expect(filesToHear(shotOf(voiced, edits.idOf(voiced), 'n50'))).toEqual([song]);
  });
  it('go on over what was cut out of a take', () => {
    // Frames 100 to 200 are taken away, and 200 are left.
    const once = edits.split(linked, id, 100);
    const twice = edits.split(once, edits.idOf(once), 200);
    const cut = edits.remove(twice, [edits.idOf(once)], true);
    // 37 of 61 parts of 200 frames are 121.31, of which 21.31 are after the cut.
    const words = 'aaaaaaaaa aaaaaaaaa, bbbbbbbbb bbbbbbbbb, ccccccccc ccccccccc ccccc';
    const all = begun({ ...cut, script: [shot('n50', words)] }, () => undefined);
    expect(timed(all)).toBe('aaaaaaaaa aaaaaaaaa, bbbbbbbbb bbbbbbbbb, 0-22131, ccccccccc ccccccccc ccccc 22131-30000'); // prettier-ignore
    expect(list(all)).toBe('aaaaaaaaa aaaaaaaaa, bbbbbbbbb bbbbbbbbb, 0-121, ccccccccc ccccccccc ccccc 121-200');
  });
  it('are kept apart where one file has two shots, and only what they are over is taken away', () => {
    const cut = edits.split(linked, id, 150);
    const next = edits.idOf(cut);
    const script = [shot('n50', A), shot('n51', B)];
    const both = shotOf({ ...cut, script }, next, 'n51');
    expect(timed(begun(both, () => undefined))).toBe(`${A} 0-15000, ${B} 15000-30000`);
    const had = core.putCaptions(shotOf(both, next, 'n99'), long, [{ says: 'Old', from: 0, to: 100 }, { says: 'Mine', from: 20_000, to: 21_000 }]); // prettier-ignore
    expect(timed(begun(had, () => undefined))).toBe(`${A} 0-15000, Mine 20000-21000`);
  });
  it('take the place of those that they are over in any part, and are the same begun twice', () => {
    const once = begun(linked, () => undefined);
    expect(begun(once, () => undefined)).toEqual(once);
    const had = core.putCaptions(linked, long, [{ says: 'Old', from: 3000, to: 4000 }]);
    expect(begun(had, () => undefined)).toEqual(once);
  });
  it('are said once by a stretch that is there twice', () => {
    const twice = edits.add(linked, PICTURES, { media: long });
    const both = shotOf(twice, edits.idOf(twice), 'n50');
    expect(timed(begun(both, () => undefined))).toBe(`${A} 0-15000, ${B} 15000-30000`);
  });
  it('are of the whole script, clip after clip, where nothing says which shot it is', () => {
    const second = edits.addMedia(bare, { kind: 'video', name: 'b', lasts: 30_000, width: 9, height: 9, heard: true });
    const more = edits.idOf(second);
    const all = edits.setJoin(edits.add(second, PICTURES, { media: more }), `n${second.made + 1}`, 0);
    const script = [shot('n50', `${A} ${A}`), shot('n51', `${B} ${B}`)];
    const said = begun({ ...all, script }, () => undefined);
    expect([timed(said), timed(said, more)]).toEqual([
      `${A} 0-15000, ${A} 15000-30000`,
      `${B} 0-15000, ${B} 15000-30000`,
    ]);
  });
  it('are none where nothing is written or heard, and change nothing', () => {
    expect(begun(bare, () => undefined)).toBe(bare);
    expect(begun({ ...bare, script: [shot('n50', ' ?!')] }, () => undefined).media).toBe(bare.media);
    const silent = edits.change(linked, id, { volume: 0 });
    expect(begun(silent, () => undefined)).toBe(silent);
    const much = { ...linked, script: Array.from({ length: 100 }, (_, i) => shot(`n${50 + i}`, 'word '.repeat(400))) };
    const loose = shotOf(much, id, 'n999');
    expect(begun(loose, () => undefined)).toBe(loose);
  });
  it('are there where all of it is silent, or as loud as nothing', () => {
    expect(timed(begun(linked, () => loudly()))).toBe(`${A} 0-15000, ${B} 15000-30000`);
  });
});
