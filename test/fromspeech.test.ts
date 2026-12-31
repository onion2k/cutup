/** Captions written down from words that were heard, with times worked out by hand. A second is 3,000 of a file. */
import { describe, expect, it } from 'vitest';
import * as core from '../src/core/captions';
import * as edits from '../src/core/edits';
import { captionsFrom, filesThatSpeak, stretchesOf, written, type Said, type Stretch } from '../src/core/fromspeech';
import type { Project } from '../src/core/project';
import { nextStep, stepsOf } from '../src/core/steps';
import { addSound, setUnder } from '../src/core/tools';
import { files, PICTURES, SOUNDS } from './scene';

const { project: empty, long, short, song } = files();
const start = edits.add(empty, PICTURES, { media: long });
const id = edits.idOf(start);
const nothing = () => undefined;
/** Words as `says from-to`, in seconds. */
const words = (...all: string[]): Said[] =>
  all.map((one) => {
    const [, says, from, to] = /^(.*) (\S+)-(\S+)$/.exec(one)!;
    return { says: says!, from: Number(from), to: Number(to) };
  });
const lines = (all: readonly Said[]) =>
  all.map(({ says, from, to }) => `${says} ${+from.toFixed(3)}-${+to.toFixed(3)}`);
const spans = (all: readonly Stretch[]) => all.map(({ media, from, to }) => `${media} ${from}-${to}`);
const timed = (project: Project, media = long) => (project.media.find((one) => one.id === media)!.captions ?? []).map(({ says, from, to }) => `${says} ${from}-${to}`); // prettier-ignore
const minutes = (project: Project, seconds: number): Project => ({ ...project, media: project.media.map((one) => (one.id === song ? { ...one, lasts: seconds * 3000 } : one)) }); // prettier-ignore

describe('what is listened to', () => {
  it('is what is heard of each file, with half a second round it', () => {
    expect(spans(stretchesOf(start, nothing))).toEqual([`${long} 0-30000`]);
    const cut = edits.trimEnd(edits.trimStart(start, id, 90), id, 150);
    expect(filesThatSpeak(cut)).toEqual([long]);
    expect(spans(stretchesOf(cut, nothing))).toEqual([`${long} 7500-16500`]);
    expect(stretchesOf(empty, nothing)).toEqual([]);
  });
  it('is not what is silent, has no sound, or is music', () => {
    expect(filesThatSpeak(edits.change(start, id, { volume: 0 }))).toEqual([]);
    expect(filesThatSpeak(edits.add(empty, PICTURES, { media: short }))).toEqual([]);
    expect(filesThatSpeak(addSound(start, song))).toEqual([long]);
    // A voice that was recorded elsewhere is as any other sound, unless it makes way for the rest.
    const voice = edits.add(empty, SOUNDS, { media: song });
    expect(filesThatSpeak(voice)).toEqual([song]);
    expect(filesThatSpeak(setUnder(voice, SOUNDS, 0.25))).toEqual([]);
  });
  it('is one stretch where little was cut out, and once where a file is there twice', () => {
    // Two seconds and a half are gone, and then all but a second at each end.
    const at = (one: number, other: number) => {
      const first = edits.split(start, id, one);
      const second = edits.split(first, edits.idOf(first), other);
      return edits.remove(second, [edits.idOf(first)], true);
    };
    expect(spans(stretchesOf(at(100, 175), nothing))).toEqual([`${long} 0-30000`]);
    expect(spans(stretchesOf(at(30, 270), nothing))).toEqual([`${long} 0-4500`, `${long} 25500-30000`]);
    expect(spans(stretchesOf(edits.add(start, PICTURES, { media: long }), nothing))).toEqual([`${long} 0-30000`]);
  });
  it('is cut where it is quietest, before there is more than can be heard at once', () => {
    const voice = edits.add(minutes(empty, 60), SOUNDS, { media: song });
    // Loud but from 20 s to 21 s and from 40 s to 41 s: five frames about each place are looked at.
    const loud = Float32Array.from({ length: 1800 }, (_, i) => ((i >= 600 && i < 630) || (i >= 1200 && i < 1230) ? 0 : 0.5)); // prettier-ignore
    const all = stretchesOf(voice, () => loud);
    expect(spans(all)).toEqual([`${song} 0-62500`, `${song} 62500-122500`, `${song} 122500-180000`]);
    // Not known: halfway between 15 s and 27 s.
    const blind = stretchesOf(voice, nothing);
    expect(blind[0]).toEqual({ media: song, from: 0, to: 63_000 });
    for (const some of [all, blind])
      some.forEach(({ from, to }, i) => {
        expect(to - from).toBeLessThanOrEqual(81_000);
        expect(from).toBe(some[i - 1]?.to ?? 0);
      });
  });
});

describe('words as captions', () => {
  it('end with a sentence, and stay a little after their last word', () => {
    const all = words('This 0.5-0.7', 'is 0.7-0.9', 'the 0.9-1', 'first. 1-1.5', 'And 2-2.2', 'this 2.2-2.4', 'one 2.4-2.6', 'comes 2.6-3', 'after. 3-3.5'); // prettier-ignore
    // Half a second to the next, of which three tenths are taken, so the rest is no gap to see.
    expect(lines(captionsFrom(all))).toEqual(['This is the first. 0.5-2', 'And this one comes after. 2-3.8']);
  });
  it('end at a rest, and are there for a second where there is room', () => {
    const all = words('So 1-1.2', 'anyway 4-4.4', 'yes 4.5-4.6');
    expect(lines(captionsFrom(all))).toEqual(['So 1-2', 'anyway yes 4-5']);
    expect(captionsFrom([])).toEqual([]);
  });
  it('are no longer than is read at a glance, and all the words are there in their time', () => {
    const all = Array.from({ length: 60 }, (_, i) => ({ says: i % 9 === 8 ? `wörd${i},` : `w${i}`, from: i / 3, to: i / 3 + 0.3 })); // prettier-ignore
    const made = captionsFrom(all);
    expect(made.map(({ says }) => says).join(' ')).toBe(all.map(({ says }) => says).join(' '));
    for (const { says, from } of made) {
      expect(says.length).toBeLessThanOrEqual(42);
      expect(all.find((one) => one.says === says.split(' ')[0])!.from).toBe(from);
    }
  });
});

describe('what is written down', () => {
  const stretch = { media: long, from: 3000, to: 27_000 };
  it('is where it was said in its file, whatever became of the item', () => {
    const done = written(start, [{ stretch, words: words('Hello 1-1.5', 'there. 1.5-2') }], nothing);
    // Six seconds and three tenths after a second into the file.
    expect(timed(done)).toEqual(['Hello there. 6000-9900']);
    const moved = written(edits.move(start, id, 50), [{ stretch, words: words('Hello 1-1.5', 'there. 1.5-2') }], nothing); // prettier-ignore
    expect(core.captionsIn(moved)).toMatchObject([{ at: 110, ends: 149 }]);
  });
  it('has when each word was said, and those that were elsewhere before', () => {
    const its = (project: Project) => project.media.find(({ id }) => id === long)!.words?.map(({ says, from, to }) => `${says} ${from}-${to}`); // prettier-ignore
    // Six seconds after the first of the file, and one that is said to begin before the last had ended.
    const had = written(
      start,
      [{ stretch: { media: long, from: 0, to: 3000 }, words: words('Well 0.2-0.6') }],
      nothing,
    );
    const done = written(had, [{ stretch, words: words('Hello 1-1.5', 'there. 1.4-2') }], nothing);
    expect(its(done)).toEqual(['Well 600-1800', 'Hello 6000-7500', 'there. 7500-9000']);
    expect(its(written(done, [{ stretch, words: words('Hey. 1-1.5') }], nothing))).toEqual(['Well 600-1800', 'Hey. 6000-7500']); // prettier-ignore
  });
  it('goes on as one sentence from a stretch into the next', () => {
    const next = { media: long, from: 27_000, to: 30_000 };
    const done = written(start, [{ stretch: next, words: words('of it. 0.1-0.5') }, { stretch, words: words('The 7-7.4', 'end 7.5-7.9') }], nothing); // prettier-ignore
    expect(timed(done)).toEqual(['The end of it. 24000-29400']);
  });
  it('takes the place of what was there, and leaves what is elsewhere, or where nothing was heard', () => {
    const had = core.putCaptions(start, long, [{ says: 'Before', from: 0, to: 3000 }, { says: 'Wrong', from: 20_000, to: 21_000 }]); // prettier-ignore
    expect(timed(written(had, [{ stretch, words: words('Right. 1-2') }], nothing))).toEqual(['Before 0-3000', 'Right. 6000-9900']); // prettier-ignore
    expect(written(had, [{ stretch, words: [] }], nothing)).toBe(had);
    expect(written(had, [], nothing)).toBe(had);
  });
  it('never goes past the end of its file, and is left out where that has gone', () => {
    const last = { media: long, from: 27_000, to: 30_000 };
    expect(timed(written(start, [{ stretch: last, words: words('Bye. 0.8-1') }], nothing))).toEqual(['Bye. 29400-30000']); // prettier-ignore
    const gone = edits.removeMedia(start, long);
    expect(written(gone, [{ stretch, words: words('Hi. 1-2') }], nothing)).toBe(gone);
  });
  it('is refused where a file would have more than it can', () => {
    const all = Array.from({ length: 1001 }, (_, i) => ({ says: 'No.', from: i, to: i + 0.1 }));
    const voice = edits.add(minutes(empty, 1100), SOUNDS, { media: song });
    const heard = (some: Said[]) => written(voice, [{ stretch: { media: song, from: 0, to: 3_300_000 }, words: some }], nothing); // prettier-ignore
    expect(heard(all)).toBe(voice);
    expect(timed(heard(all.slice(1)), song)).toHaveLength(1000);
  });
  it('is the very words that a voice of ours read, which need not be listened to', () => {
    const said = (by: string) => ({ ...empty, media: empty.media.map((one) => (one.id === song ? { ...one, voice: { by, parts: [{ says: 'Zorblax, hello.', ends: 9000 }] } } : one)) }); // prettier-ignore
    const read = edits.add(edits.add(said('heart'), PICTURES, { media: long }), SOUNDS, { media: song }, 0);
    expect(spans(stretchesOf(read, nothing))).toEqual([`${long} 0-30000`]);
    const done = written(read, [{ stretch, words: words('Hi. 1-2') }], nothing);
    expect([timed(done), timed(done, song)]).toEqual([['Hi. 6000-9900'], ['Zorblax, hello. 0-9000']]);
    // Whoever recorded it may have said something else than was written.
    const own = edits.add(said('me'), SOUNDS, { media: song }, 0);
    expect(stretchesOf(own, nothing)).not.toEqual([]);
    expect(written(own, [], nothing)).toBe(own);
  });
});

it('is a step for clips with sound and no script, that nobody is led to', () => {
  expect(stepsOf(start).map(({ id }) => id)).toContain('captions');
  expect(nextStep(start).id).toBe('save');
});
