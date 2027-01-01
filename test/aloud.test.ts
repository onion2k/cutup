/** How the script is read aloud: what is kept of it, what it leaves to be read again, and that it is read from anything. */
import { describe, expect, it } from 'vitest';
import { aloudOf, isReadSo, setAloud, toReadAgain } from '../src/core/aloud';
import { addMedia, idOf } from '../src/core/edits';
import { newProject, type Project, type Voice } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot, changeShot } from '../src/core/script';
import { telling } from '../src/core/telling';
import { ME, unread, voiced } from '../src/core/voice';
import { OFFERED, voiceBy, VOICES } from '../src/page/voices';
import { broken } from './rules';

const usual = { by: 'heart', speed: 100, pause: 30 };
const two = (by: Partial<Voice> = {}): Voice => ({ by: 'heart', parts: [{ says: 'One.', ends: 1500 }, { says: 'Two.', ends: 3000 }], ...by }); // prettier-ignore
/** Shots n3, n4 and so on, each of two sentences and said by one of these, or by nobody. */
function read(...voices: (Voice | undefined)[]): Project {
  let project = voices.reduce((so) => addShot(so, { says: 'One. Two.' }), newProject());
  const ids = project.script!.map(({ id }) => id);
  voices.forEach((voice, i) => {
    if (!voice) return;
    const file = addMedia(project, { kind: 'sound', name: `v${i}`, lasts: 3000, width: 0, height: 0, heard: true });
    project = voiced(file, ids[i]!, idOf(file), voice);
  });
  expect(broken(project)).toEqual([]);
  return project;
}
const ids = (shots: readonly { id: string }[]) => shots.map(({ id }) => id);

describe('how a project is read', () => {
  it('is by Heart as she is, and says nothing of it, until something else is chosen', () => {
    const project = newProject();
    expect(aloudOf(project)).toEqual(usual);
    for (const same of [{}, usual, { by: '' }, { by: ' ' }, { speed: NaN }, { pause: undefined }]) expect(setAloud(project, same)).toBe(project); // prettier-ignore
    const miles = setAloud(project, { by: 'miles' });
    expect(miles.aloud).toEqual({ by: 'miles' });
    expect(setAloud(miles, { speed: 90 }).aloud).toEqual({ by: 'miles', speed: 90 });
    expect(setAloud(project, { pause: 60 }).aloud).toEqual({ by: 'heart', pause: 60 });
    expect('aloud' in setAloud(miles, { by: 'heart' })).toBe(false);
  });
  it('is no faster, slower or more halting than goes, and in whole hundredths', () => {
    const of = (changes: object) => aloudOf(setAloud(newProject(), changes));
    expect([of({ speed: 1 }).speed, of({ speed: 900 }).speed, of({ speed: 85.4 }).speed]).toEqual([70, 140, 85]);
    expect([of({ pause: 0 }).pause, of({ pause: 900 }).pause]).toEqual([10, 150]);
  });
  it('is the same once it is written and read, and as usual where it cannot be read', () => {
    const project = setAloud(read(two({ by: 'miles', speed: 90, pause: 50 })), { by: 'miles', speed: 90, pause: 50 });
    expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
    const odd = (aloud: unknown) => {
      const its = readProject({ ...JSON.parse(writeProject(newProject())), aloud }) as { project: Project };
      expect(broken(its.project)).toEqual([]);
      return its.project.aloud;
    };
    expect(odd({ by: 'miles', speed: 900, pause: 'x' })).toEqual({ by: 'miles' });
    expect(odd({ by: 'new', speed: 80 })).toEqual({ by: 'new', speed: 80 });
    for (const none of [null, 3, 'miles', [], {}, { by: 7, speed: 90 }, { by: 'heart', speed: 100 }]) expect(odd(none)).toBeUndefined(); // prettier-ignore
  });
});

describe('what is to be read again', () => {
  it('is what is left, and what a voice read otherwise, but not what somebody recorded', () => {
    const project = read(two(), two({ by: ME }), undefined, two({ by: 'miles' }));
    expect([ids(unread(project)), ids(toReadAgain(project))]).toEqual([['n5'], ['n5', 'n6']]);
    const miles = setAloud(project, { by: 'miles' });
    expect([ids(unread(miles)), ids(toReadAgain(miles))]).toEqual([['n5'], ['n3', 'n5']]);
    // Whose words are gone since.
    expect(ids(toReadAgain(changeShot(miles, 'n3', { says: '…' })))).toEqual(['n5']);
  });
  it('goes by the speed, and by the pause where there was one', () => {
    const one = two({ parts: [{ says: 'One.', ends: 3000 }] });
    expect([isReadSo(two(), usual), isReadSo(two(), { ...usual, speed: 90 })]).toEqual([true, false]);
    expect([isReadSo(two(), { ...usual, pause: 50 }), isReadSo(one, { ...usual, pause: 50 })]).toEqual([false, true]);
    expect(isReadSo(two({ speed: 90 }), { ...usual, speed: 90 })).toBe(true);
  });
  it('is told to an assistant', () => {
    const told = telling(setAloud(read(two(), undefined), { speed: 90 }));
    expect(told.read_aloud).toEqual({ voice: 'heart', speed: 0.9, pause: 0.3 });
    expect((told.script as { heard: string }[]).map(({ heard }) => heard)).toEqual(['read by heart, not as read_aloud has it now', 'nothing']); // prettier-ignore
  });
});

describe('the voices there are', () => {
  it('have one name each, and those that are past are known but not offered', () => {
    expect(new Set(VOICES.map(({ name }) => name)).size).toBe(VOICES.length);
    const past = VOICES.filter((one) => !OFFERED.includes(one)).map(({ id }) => id);
    expect(past).toEqual(['bryony', 'maeve', 'edwin', 'hugh']);
    for (const id of past) expect([voiceBy(id)?.id, voiceBy(`${id}-full`)?.past]).toEqual([id, undefined]);
  });
});
