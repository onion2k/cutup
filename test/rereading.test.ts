/** A shot that is read again in a video that is laid out: all that was put by its words is by them still, worked out by hand. */
import { describe, expect, it } from 'vitest';
import { captionsIn, putCaptions } from '../src/core/captions';
import { add, addMedia, change, findItem, idOf, move, setJoin, setSpeed, split, trimEnd } from '../src/core/edits';
import { putWords } from '../src/core/following';
import type { Caption, Item, Project, Voice } from '../src/core/project';
import { addShot, changeShot } from '../src/core/script';
import { voicedInLine } from '../src/core/shots';
import { ME, voiceOf } from '../src/core/voice';
import { broken } from './rules';
import { files, line, PICTURES, SOUNDS } from './scene';

const SAYS = 'One two.';
/** A voice of so many frames, said for a shot. */
function read(
  project: Project,
  shot: string,
  frames: number,
  words: readonly Caption[] = [],
  voice: Partial<Voice> = {},
) {
  const lasts = frames * 100;
  const file = addMedia(project, { kind: 'sound', name: `v${frames}`, lasts, width: 0, height: 0, heard: true });
  return voicedInLine(file, shot, idOf(file), { by: 'heart', parts: [{ says: SAYS, ends: lasts }], ...voice }, words);
}
const good = (project: Project) => {
  expect(broken(project)).toEqual([]);
  return project;
};
const items = (project: Project, id = PICTURES): readonly Item[] => project.layers.find((one) => one.id === id)!.items;
const last = (project: Project, id = PICTURES) => items(project, id).at(-1)!.id;

/**
 * A voice from 0 to 100, over a video of 60 frames with no more to it and an image that it becomes, and after those a video
 * that is heard, from 130, which nobody lined up.
 */
function finished() {
  const all = files();
  let project = addShot(all.project, { says: SAYS });
  const shot = idOf(project);
  project = add(project, PICTURES, { media: all.short }, 0);
  const video = last(project);
  project = add(project, PICTURES, { media: all.image }, 3000);
  const image = last(project);
  project = trimEnd(project, image, findItem(project, image)!.item.at + 80);
  project = setJoin(move(project, image, 60), image, 10);
  project = add(project, PICTURES, { media: all.long }, 5000);
  const heard = last(project);
  project = move(trimEnd(project, heard, findItem(project, heard)!.item.at + 100), heard, 130);
  project = read(project, shot, 100);
  expect(line(project)).toBe('0-60 50-130 130-230');
  expect(line(project, SOUNDS)).toBe('0-100');
  return { ...all, project, shot, video, image, heard };
}

describe('a voice that says the same again', () => {
  it('slower, has what is seen go along with it, with no gap and every transition as long', () => {
    const { project, shot, video, heard } = finished();
    const next = good(read(project, shot, 125));
    // 50 comes to 62.5, and all after the voice is 25 later.
    expect(line(next)).toBe('0-73 63-155 155-255');
    expect(line(next, SOUNDS)).toBe('0-125');
    expect(items(next)[1]!.transition).toEqual(items(project)[1]!.transition);
    // All of its 60 frames in 73, and what is heard as fast as it was.
    expect(findItem(next, video)!.item.what).toMatchObject({ from: 0, speed: 82 });
    expect(findItem(next, heard)!.item.what).toMatchObject({ from: 0, speed: 100 });
    // The voice before it is gone.
    expect(next.media).toHaveLength(project.media.length);
  });
  it('slower, leaves a gap after a clip that has no more to show and is as slow as can be', () => {
    const all = files();
    let project = addShot(all.project, { says: SAYS });
    const shot = idOf(project);
    project = add(project, PICTURES, { media: all.short }, 0);
    project = setSpeed(project, last(project), 25);
    project = read(project, shot, 240);
    expect(line(project)).toBe('0-240');
    expect(line(good(read(project, shot, 300)))).toBe('0-240');
  });
  it('faster, has it be over sooner', () => {
    const { project, shot, video } = finished();
    const next = good(read(project, shot, 50));
    expect(line(next)).toBe('0-35 25-80 80-180');
    expect(findItem(next, video)!.item.what).toMatchObject({ speed: 100 });
  });
  it('slower, shows more of a clip that has more, but nothing that its next piece shows', () => {
    const { project, shot, long } = finished();
    const alone = {
      ...project,
      layers: project.layers.map((one) => (one.id === PICTURES ? { ...one, items: [] } : one)),
    };
    const clip = trimEnd(add(alone, PICTURES, { media: long }, 0), idOf(add(alone, PICTURES, { media: long }, 0)), 80);
    const its = items(clip)[0]!.id;
    const whats = (from: Project) => items(from).map(({ what }) => what);
    const more = good(read(clip, shot, 125));
    expect(line(more)).toBe('0-100');
    expect(whats(more)).toMatchObject([{ from: 0, speed: 100 }]);
    expect(whats(good(read(more, shot, 100)))).toEqual(whats(clip));
    expect(line(read(more, shot, 100))).toBe('0-80');
    // Cut at 40, 40 frames would be seen in 50 of the video, and the second goes on from there as fast as it was.
    const cut = good(read(split(clip, its, 40), shot, 125));
    expect(line(cut)).toBe('0-50 50-100');
    expect(whats(cut)).toMatchObject([
      { from: 0, speed: 80 },
      { from: 4000, speed: 100 },
    ]);
  });
  it('slower and then as before, has all of it where it was', () => {
    const { project, shot, video } = finished();
    const again = good(read(read(project, shot, 125), shot, 100));
    expect(line(again)).toBe(line(project));
    expect(findItem(again, video)!.item).toEqual(findItem(project, video)!.item);
  });
  it('goes by its words, and not by how long it is alone', () => {
    const { project, shot } = finished();
    const words = (from: number, to: number) => [
      { says: 'One', from: 0, to: 2000 },
      { says: 'two.', from, to },
    ];
    // The second word is begun at 50, as the image is, and then at 80.
    const timed = read(project, shot, 100, words(5000, 10000));
    expect(line(timed)).toBe(line(project));
    const next = good(read(timed, shot, 125, words(8000, 12500)));
    expect(items(next)[1]!.at).toBe(80);
    expect(voiceOf(next, shot)!.media.words).toEqual(words(8000, 12500));
  });
  it('goes by its sentences where no word of it is known', () => {
    const { project, shot } = finished();
    const parts = (first: number, last: number) => ({ parts: [{ says: 'One', ends: first }, { says: 'two.', ends: last }] }); // prettier-ignore
    const next = good(read(read(project, shot, 100, [], parts(5000, 10000)), shot, 125, [], parts(8000, 12500)));
    expect(items(next)[1]!.at).toBe(80);
  });
  it('has every caption there for a frame, however little time is left for them', () => {
    const { project, shot } = finished();
    const spans = [[0, 9000], [9000, 9900], [9900, 10000]] as const; // prettier-ignore
    const its = voiceOf(project, shot)!.media.id;
    const said = putCaptions(project, its, spans.map(([from, to]) => ({ says: 'a', from, to }))); // prettier-ignore
    const next = good(read(said, shot, 10));
    expect(voiceOf(next, shot)!.media.captions!.map(({ from, to }) => [from, to])).toEqual([[0, 800], [800, 900], [900, 1000]]); // prettier-ignore
  });
  it('goes along where two that become each other are over at once, just before a third', () => {
    const all = files();
    let project = addShot(all.project, { says: SAYS });
    const shot = idOf(project);
    for (const [at, till] of [
      [0, 34],
      [500, 514],
      [1000, 1060],
    ] as const) {
      // prettier-ignore
      project = add(project, PICTURES, { media: all.image }, at);
      project = trimEnd(project, last(project), till);
    }
    const [, second, third] = items(project).map(({ id }) => id);
    project = setJoin(move(project, second!, 20), second!, 14);
    project = read(move(project, third!, 35), shot, 100);
    expect(line(project)).toBe('0-34 20-34 35-95');
    const voice = voiceOf(project, shot)!;
    project = putCaptions(project, voice.media.id, [{ says: 'One two', from: 0, to: 9900 }]);
    for (let frames = 50; frames <= 200; frames++) {
      const next = good(read(project, shot, frames));
      expect(captionsIn(next), `${frames}`).toHaveLength(1);
      expect(items(next)[2]!.at, `${frames}`).toBe(Math.round((35 * frames) / 100));
    }
  });
  it('has the captions it had, by the words they were at, whatever was put right in them', () => {
    const { project, shot } = finished();
    const its = voiceOf(project, shot)!.media.id;
    const words = [{ says: 'One', from: 0, to: 4000 }, { says: 'two.', from: 5000, to: 10000 }]; // prettier-ignore
    const sits = { across: 'left', down: 'top' } as const;
    const captions = [{ says: '1', from: 0, to: 5000, sits }, { says: 'and 2', from: 5000, to: 10000 }]; // prettier-ignore
    const said = putCaptions(putWords(project, its, words), its, captions);
    const next = good(read(said, shot, 125, [{ says: 'One', from: 0, to: 7000 }, { says: 'two.', from: 8000, to: 12500 }])); // prettier-ignore
    expect(voiceOf(next, shot)!.media.captions).toEqual([
      { says: '1', from: 0, to: 8000, sits },
      { says: 'and 2', from: 8000, to: 12500 },
    ]);
    expect(captionsIn(next).map(({ at, ends }) => [at, ends])).toEqual([[0, 80], [80, 125]]); // prettier-ignore
    // With no words known of either, by how long they are.
    const guessed = good(read(putCaptions(project, its, captions), shot, 125));
    expect(voiceOf(guessed, shot)!.media.captions!.map(({ from, to }) => [from, to])).toEqual([[0, 6250], [6250, 12500]]); // prettier-ignore
  });
  it('stays cut where it was cut, at its speed and as loud', () => {
    const { project, shot } = finished();
    const whole = voiceOf(project, shot)!.items[0]!.id;
    const cut = split(change(project, whole, { volume: 0.5 }), whole, 40);
    const second = last(cut, SOUNDS);
    const apart = move(cut, second, 50);
    expect(line(apart, SOUNDS)).toBe('0-40 50-110');
    const next = good(read(apart, shot, 125));
    expect(line(next, SOUNDS)).toBe('0-50 60-135');
    expect(items(next, SOUNDS).map(({ id, volume, what }) => [id, volume, (what as { from: number }).from])).toEqual([
      [whole, 0.5, 0],
      [second, 0.5, 5000],
    ]);
    const fast = setSpeed(project, whole, 200);
    expect(line(good(read(fast, shot, 120)), SOUNDS)).toBe('0-60');
  });
  it('has music go on up to the end of the picture, as loud as it was, and later voices as long as they are', () => {
    const { project, shot, song } = finished();
    const other = addShot(project, { says: SAYS });
    const second = idOf(other);
    let all = read(other, second, 60);
    const at = voiceOf(all, second)!.items[0]!.at;
    all = { ...all, layers: [...all.layers, { id: 'n900', kind: 'sound', items: [] }], made: 900 };
    all = trimEnd(add(all, 'n900', { media: song }, 0), 'n901', 230);
    const next = good(read(all, shot, 125));
    expect(line(next, 'n900')).toBe('0-255');
    expect(line(next, SOUNDS)).toBe(`0-125 ${at + 25}-${at + 85}`);
  });
  it('leaves the pictures be where the words are others, or somebody recorded one of the two', () => {
    const { project, shot } = finished();
    const parts = [{ says: 'Other words.', ends: 12500 }];
    expect(line(read(changeShot(project, shot, { says: 'Other words.' }), shot, 125, [], { parts }))).toBe(line(project)); // prettier-ignore
    expect(line(read(project, shot, 125, [], { by: ME }))).toBe(line(project));
  });
  it('is refused where the video would be too long', () => {
    const { project, shot, heard } = finished();
    const far = move(project, heard, 8890);
    expect(items(far).at(-1)!.at).toBe(8890);
    const file = addMedia(far, { kind: 'sound', name: 'v', lasts: 12500, width: 0, height: 0, heard: true });
    expect(voicedInLine(file, shot, idOf(file), { by: 'heart', parts: [{ says: SAYS, ends: 12500 }] })).toBe(file);
  });
});
