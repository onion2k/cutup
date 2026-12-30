/** What the shots of a script say, as sounds: where each goes, what makes way for it, and what is still to be read. */
import { describe, expect, it } from 'vitest';
import { writeWav } from '../src/clipkit/wav';
import { add, addLayer, addMedia, change, findItem, idOf, remove, split } from '../src/core/edits';
import { newProject, type Item, type Project, type Voice } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot, changeShot, joinShot, moveShot, removeShot, splitShot } from '../src/core/script';
import { isSaid, sentencesOf, unread, voiced, voiceOf } from '../src/core/voice';
import { broken } from './rules';
import { files, line, PICTURES, SOUNDS } from './scene';

const by = (says: string, ends = 3000, by = 'heart'): Voice => ({ by, parts: [{ says, ends }] });
/** A sound of so many seconds, as the voice of a shot. */
function say(project: Project, shot: string, seconds: number, voice = by('x', seconds * 3000)): Project {
  const file = addMedia(project, { kind: 'sound', name: 'v', lasts: seconds * 3000, width: 0, height: 0, heard: true });
  const next = voiced(file, shot, idOf(file), voice);
  expect(broken(next)).toEqual([]);
  return next === file ? project : next;
}
/** Shots n3, n4 and n5. */
const three = () => ['One.', 'Two.', 'Three.'].reduce((so, says) => addShot(so, { says }), newProject());
const shots = (project: Project, layer = SOUNDS) => project.layers.find(({ id }) => id === layer)!.items.map(({ shot }) => shot); // prettier-ignore

describe('the voice of a shot', () => {
  it('goes after those of the shots before it, with 12 frames of quiet, in whatever order they come', () => {
    let project = say(three(), 'n3', 1);
    expect(line(project, SOUNDS)).toBe('0-30');
    project = say(project, 'n5', 2);
    expect(line(project, SOUNDS)).toBe('0-30 42-102');
    project = say(project, 'n4', 1);
    // The third makes way for the second: 72 + 12.
    expect(line(project, SOUNDS)).toBe('0-30 42-72 84-144');
    expect(shots(project)).toEqual(['n3', 'n4', 'n5']);
    // The first, when it comes last.
    project = say(say(three(), 'n4', 1), 'n3', 1);
    expect(line(project, SOUNDS)).toBe('0-30 42-72');
    expect(shots(project)).toEqual(['n3', 'n4']);
  });
  it('takes the place of the one before it, whose file goes, and moves the rest only where it must', () => {
    const two = say(say(three(), 'n3', 1), 'n4', 1);
    const shorter = say(two, 'n3', 0.5);
    expect(line(shorter, SOUNDS)).toBe('0-15 42-72');
    expect(shorter.media).toHaveLength(2);
    expect(line(say(two, 'n3', 2), SOUNDS)).toBe('0-60 72-102');
    // One that is heard elsewhere too stays.
    const old = voiceOf(two, 'n3')!.media.id;
    const twice = add(two, SOUNDS, { media: old });
    expect(say(twice, 'n3', 1).media.map(({ id }) => id)).toContain(old);
    // One that was cut in two is all of it replaced.
    const cut = split(two, voiceOf(two, 'n3')!.items[0]!.id, 10);
    expect(voiceOf(cut, 'n3')!.items).toHaveLength(2);
    expect(line(say(cut, 'n3', 1), SOUNDS)).toBe('0-30 42-72');
  });
  it('begins no sooner than what is shown of its shot', () => {
    const { project: some, image } = files();
    let project = addShot(add(some, PICTURES, { media: image }, 100), { says: 'a' });
    const shot = idOf(project);
    project = { ...project, layers: project.layers.map((layer) => ({ ...layer, items: layer.items.map((one): Item => ({ ...one, shot })) })) }; // prettier-ignore
    expect(line(say(project, shot, 1), SOUNDS)).toBe('100-130');
  });
  it('keeps off a layer with music, by one of its own, and is refused where there is none to be had', () => {
    const { project: some, song } = files();
    let project = addShot(add(some, SOUNDS, { media: song }), { says: 'a' });
    const shot = idOf(project);
    const next = say(project, shot, 1);
    expect(next.layers).toHaveLength(3);
    expect(line(next, SOUNDS)).toBe('0-1800');
    expect(line(next, voiceOf(next, shot)!.layer.id)).toBe('0-30');
    project = addLayer(project, 'sound');
    project = add(project, idOf(project), { media: song });
    expect(say(project, shot, 1)).toBe(project);
  });
  it('is refused of a shot that is gone, past five minutes, and of a file that is not a sound', () => {
    const project = three();
    expect(say(project, 'n9', 1)).toBe(project);
    expect(say(project, 'n3', 301)).toBe(project);
    const full = say(project, 'n3', 299);
    expect(say(full, 'n4', 1)).toBe(full);
    // What comes after would be pushed past the end.
    const last = say(say(project, 'n3', 1), 'n4', 298);
    expect(say(last, 'n3', 3)).toBe(last);
    const { project: some, image } = files();
    const shot = addShot(some, { says: 'a' });
    expect(voiced(shot, idOf(shot), image, by('a'))).toBe(shot);
  });
  it('goes on being of its shot as the script is changed, and of none once that is gone', () => {
    const project = say(say(three(), 'n3', 1, by('One.')), 'n4', 1, by('Two.'));
    expect(voiceOf(moveShot(project, 'n3', 2), 'n3')?.items).toHaveLength(1);
    expect(voiceOf(joinShot(project, 'n4'), 'n3')?.items).toHaveLength(2);
    expect(voiceOf(splitShot(project, 'n3', 2), 'n3')?.items).toHaveLength(1);
    expect(line(removeShot(project, 'n3'), SOUNDS)).toBe('0-30 42-72');
    // One that is gone is in the way as anything is.
    expect(line(say(removeShot(project, 'n3'), 'n5', 1), SOUNDS)).toBe('0-30 42-72 84-114');
  });
  it('is still to be read where there is none or the words changed, but never where it was recorded', () => {
    let project = say(say(three(), 'n3', 1, by('One.')), 'n4', 1, by('Two.', 3000, 'me'));
    const left = () => unread(project).map(({ id }) => id);
    expect(left()).toEqual(['n5']);
    project = changeShot(changeShot(changeShot(project, 'n3', { says: ' One.\n' }), 'n4', { says: 'Else' }), 'n5', {
      says: '…',
    });
    expect(left()).toEqual([]);
    project = changeShot(project, 'n3', { says: 'One!' });
    expect(left()).toEqual(['n3']);
    project = remove(project, [voiceOf(project, 'n4')!.items[0]!.id]);
    expect(left()).toEqual(['n3', 'n4']);
    expect(isSaid({ id: '', says: 'a b\nc', sees: '' }, { by: 'x', parts: [{ says: 'a  b', ends: 1 }, { says: 'c', ends: 2 }] })).toBe(true); // prettier-ignore
  });
  it('is read as it was written, or not at all', () => {
    const project = say(three(), 'n3', 1, { by: 'heart', parts: [{ says: 'One', ends: 1000 }, { says: 'two', ends: 3000 }] }); // prettier-ignore
    expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
    const as = (voice: unknown, kind = 'sound') => {
      const media = [{ id: 'n3', kind, name: 'a', lasts: 3000, heard: true, voice }];
      const read = readProject({ version: 1, frame: 'wide', media });
      return 'project' in read ? read.project.media[0] : undefined;
    };
    const part = { says: 'a', ends: 3000 };
    expect(as({ by: 'me', parts: [part] })?.voice).toEqual({ by: 'me', parts: [part] });
    for (const wrong of [
      ...[1, {}, { by: 'me' }, { by: 'me', parts: [] }, { by: '__proto__ x', parts: [part] }],
      ...[[1], [{ says: 'a' }], [{ says: 1, ends: 1 }], [{ says: 'a', ends: 3001 }], [part, { says: 'b', ends: 1 }], [{ says: 'a'.repeat(2001), ends: 1 }]].map((parts) => ({ by: 'me', parts })), // prettier-ignore
    ])
      expect(as(wrong)).toEqual({ id: 'n3', kind: 'sound', name: 'a', lasts: 3000, width: 0, height: 0, heard: true });
    expect(as({ by: 'me', parts: [part] }, 'video')).not.toHaveProperty('voice');
  });
  it('keeps what was set of the others', () => {
    const one = say(three(), 'n4', 1);
    const id = voiceOf(one, 'n4')!.items[0]!.id;
    const quiet = change(one, id, { volume: 0.5 });
    expect(findItem(say(quiet, 'n3', 1), id)!.item).toMatchObject({ at: 42, volume: 0.5 });
  });
});

it('cuts words into sentences, and not after what is short for something', () => {
  expect(sentencesOf('Hello there. How are you?  Fine!')).toEqual(['Hello there.', 'How are you?', 'Fine!']);
  expect(sentencesOf('Dr. Smith met Mr. J. Doe at 3.5 km. Then left.')).toEqual(['Dr. Smith met Mr. J. Doe at 3.5 km.', 'Then left.']); // prettier-ignore
  expect(sentencesOf('He said “stop.” She did… and\nleft')).toEqual(['He said “stop.”', 'She did…', 'and', 'left']);
  expect(sentencesOf('Wait. - ... Go')).toEqual(['Wait. - ...', 'Go']);
  expect(sentencesOf('— Hello. Bye')).toEqual(['— Hello.', 'Bye']);
  expect(sentencesOf('…\nHello.')).toEqual(['… Hello.']);
  expect(sentencesOf(' \n ')).toEqual([]);
});

it('writes a sound as a WAV, byte for byte', () => {
  const bytes = writeWav(Float32Array.of(0, 1, -1, 2, 0.5, NaN), 24000);
  const view = new DataView(bytes.buffer);
  expect(new TextDecoder().decode(bytes.subarray(0, 4)) + new TextDecoder().decode(bytes.subarray(8, 16))).toBe('RIFFWAVEfmt '); // prettier-ignore
  expect([4, 16, 24, 28, 40].map((at) => view.getUint32(at, true))).toEqual([48, 16, 24000, 48000, 12]);
  expect([20, 22, 32, 34].map((at) => view.getUint16(at, true))).toEqual([1, 1, 2, 16]);
  expect(Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true))).toEqual([
    0, 32767, -32767, 32767, 16384, 0,
  ]);
});
