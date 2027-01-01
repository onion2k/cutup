/** The words of the post: what is set out from the script for each place, when the chapters are, and what somebody writes instead. */
import { describe, expect, it } from 'vitest';
import { doAll } from '../src/core/doing';
import { add, addCard, setTitle } from '../src/core/edits';
import { addPart, setChapter } from '../src/core/plan';
import { newProject, type Project } from '../src/core/project';
import {
  chapterTimes,
  countOf,
  isBehind,
  isCut,
  LONGEST_POST,
  partsOf,
  postFor,
  postOf,
  SEEN_FIRST,
  putPost,
} from '../src/core/post';
import { readProject, writeProject } from '../src/core/reading';
import { addShot } from '../src/core/script';
import { differs, telling } from '../src/core/telling';
import { KNOWN } from './asked';
import { broken } from './rules';
import { files, PICTURES } from './scene';

const writtenIn = (from: Project, ...says: string[]) => says.reduce((so, one) => addShot(so, { says: one }), from);
const written = (...says: string[]) => writtenIn(newProject(), ...says);
const idAt = ({ script = [] }: Project, i: number) => script[i]!.id;
/** A hook, a chapter of two shots, one by a name, and a close. */
function scripted(from = newProject()) {
  let project = writtenIn(from, 'First one.', 'And more of it.', 'Then another.');
  project = setChapter(project, idAt(project, 2), 'The other');
  return addPart(addPart(project, 'close', 'What would you do?'), 'hook', 'Nobody reads the title.');
}
/**
 * The same with its title and its shots on the timeline, each from a second up to another, by which nothing is worked out:
 * the hook, the title, both shots of the first chapter, the second chapter, and the close.
 */
function filmed(...ends: number[]): Project {
  const { project: base, image } = files();
  const from: Project = { ...scripted(base), made: 50 };
  const card = { kind: 'title', text: 'Why  nobody\nreads it', style: 'title' } as const;
  const shots = [idAt(from, 0), undefined, idAt(from, 1), idAt(from, 2), idAt(from, 3), idAt(from, 4)];
  const some = add(from, PICTURES, { media: image });
  const [one] = some.layers[1]!.items;
  const items = ends.map((end, i) => {
    const at = (ends[i - 1] ?? 0) * 30;
    return { ...one!, id: `n${60 + i}`, at, lasts: end * 30 - at, what: i === 1 ? card : one!.what, ...(shots[i] ? { shot: shots[i] } : {}) }; // prettier-ignore
  });
  const project = {
    ...from,
    made: 70,
    layers: some.layers.map((one) => (one.id === PICTURES ? { ...one, items } : one)),
  };
  expect(broken(project)).toEqual([]);
  return project;
}

describe('the post of a script', () => {
  it('is the hook, each chapter and the close, with an empty line between, for LinkedIn', () => {
    expect(postOf(scripted(), 'linkedin')).toBe(
      'Nobody reads the title.\n\nFirst one. And more of it.\n\nThen another.\n\nWhat would you do?',
    );
  });
  it('has a title first and the times of the chapters last, for YouTube', () => {
    expect(postOf(filmed(8, 10, 20, 30, 45, 50), 'youtube')).toBe(
      'Why nobody reads it\n\nNobody reads the title.\n\nFirst one. And more of it.\n\nThen another.\n\nWhat would you do?\n\n00:00 Why nobody reads it\n00:10 First one\n00:30 The other',
    );
  });
  it('goes by how the script goes on after its hook where there is no title', () => {
    expect(partsOf(postOf(scripted(), 'youtube')).title).toBe('First one');
    expect(partsOf(postOf(addPart(newProject(), 'hook', 'Only this. No more.'), 'youtube')).title).toBe('Only this');
  });
  it('is nothing where nothing is said, and only what there is where some of it is missing', () => {
    for (const place of ['linkedin', 'youtube'] as const) {
      expect(postOf(newProject(), place)).toBe('');
      expect(postOf(written('', ' \n '), place)).toBe('');
    }
    expect(postOf(addPart(newProject(), 'hook', 'Only this.'), 'linkedin')).toBe('Only this.');
    const named = setTitle(addCard(newProject(), 'title', 0), 'n3', { text: 'A name' });
    expect([postOf(named, 'linkedin'), postOf(named, 'youtube')]).toEqual(['', 'A name']);
  });
  it('keeps the lines of a shot, but has no empty one in the middle of a part', () => {
    expect(postOf(written('One\n\n\n  two ', 'three'), 'linkedin')).toBe('One\ntwo three');
  });
  it('keeps the letters of every language', () => {
    expect(postOf(written('שלום לכולם. 😀'), 'linkedin')).toBe('שלום לכולם. 😀');
  });
  it('is no longer than can be kept, with its times still in it, and no half of a letter', () => {
    const long = filmed(8, 10, 20, 30, 45, 50);
    const project = { ...long, script: long.script!.map((one) => ({ ...one, says: `a${'😀'.repeat(999)}` })) };
    for (const place of ['linkedin', 'youtube'] as const) {
      const text = postOf(project, place);
      expect(text.length).toBeGreaterThan(LONGEST_POST - 3);
      expect(text.length).toBeLessThanOrEqual(LONGEST_POST);
      expect([isCut(project, place), isCut(long, place)]).toEqual([true, false]);
      expect(text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    }
    expect(postOf(project, 'youtube')).toMatch(/\n\n00:00 [^\n]+\n00:10 [^\n]+\n00:30 The other$/);
  });
});

describe('when the chapters are', () => {
  it('is from the first moment, in whole seconds', () => {
    const { lines } = chapterTimes(filmed(8, 10, 20, 30, 75, 80));
    expect(lines).toEqual(['00:00 Why nobody reads it', '00:10 First one', '00:30 The other']);
    expect(chapterTimes(filmed(40, 62, 70, 90, 120, 140)).lines.map((one) => one.slice(0, 5))).toEqual(['00:00', '01:02', '01:30']); // prettier-ignore
  });
  it('is not said where YouTube would not take it, and why', () => {
    expect(chapterTimes(filmed(5, 8, 20, 30, 45, 50))).toEqual({
      lines: [],
      why: 'There are no chapter times: YouTube wants 10 seconds or more for each, and “Why nobody reads it” has 8.',
    });
    // The close is of the last chapter.
    expect(chapterTimes(filmed(8, 10, 20, 30, 35, 39)).why).toMatch('“The other” has 9');
    expect(chapterTimes(filmed(8, 10, 20, 30, 35, 40)).lines).toHaveLength(3);
    expect(chapterTimes(filmed(8, 10, 20, 30)).why).toBe('There are no chapter times: YouTube wants three chapters or more, and there are 2.'); // prettier-ignore
    expect(chapterTimes(scripted()).why).toBe('There are no chapter times yet, as nothing is on the timeline.');
  });
  it('has no more than one where the script has none', () => {
    const { project, long } = files();
    expect(chapterTimes(add(project, PICTURES, { media: long })).why).toMatch('and there is 1.');
  });
  it('goes by where they are in the video, and not in the script', () => {
    const project = filmed(8, 10, 20, 30, 45, 50);
    const [x, , a, b, c, z] = project.layers[1]!.items.map(({ shot }) => shot);
    const items = project.layers[1]!.items.map((one, i) => ({ ...one, ...([x, undefined, c, z, a, b][i] ? { shot: [x, undefined, c, z, a, b][i]! } : {}) })); // prettier-ignore
    const moved = { ...project, layers: project.layers.map((one) => (one.id === PICTURES ? { ...one, items } : one)) };
    expect(chapterTimes(moved).lines).toEqual(['00:00 Why nobody reads it', '00:10 The other', '00:30 First one']);
  });
});

describe('a post that somebody changed', () => {
  it('goes by the script until then, and again once that is asked for', () => {
    const project = scripted();
    expect(postFor(project, 'linkedin')).toEqual({ text: postOf(project, 'linkedin'), own: false });
    const mine = putPost(project, 'linkedin', 'Mine.');
    expect(broken(mine)).toEqual([]);
    expect(mine.post).toEqual({ linkedin: 'Mine.' });
    const more = addShot(mine, { says: 'One more.' });
    expect(postFor(more, 'linkedin')).toEqual({ text: 'Mine.', own: true });
    // The other place has words of its own.
    expect(postFor(more, 'youtube').own).toBe(false);
    expect(postFor(more, 'youtube').text).toContain('One more.');
    const again = putPost(more, 'linkedin', undefined);
    expect(again).not.toHaveProperty('post');
    expect(postFor(again, 'linkedin').text).toContain('One more.');
  });
  it('is no change where it says what the script does, or what it did', () => {
    const project = scripted();
    expect(putPost(project, 'linkedin', postOf(project, 'linkedin'))).toBe(project);
    expect(putPost(project, 'youtube', undefined)).toBe(project);
    const mine = putPost(project, 'linkedin', 'Mine.');
    expect(putPost(mine, 'linkedin', 'Mine.')).toBe(mine);
    expect(putPost(mine, 'linkedin', postOf(project, 'linkedin'))).not.toHaveProperty('post');
    // Nothing at all is something else than the script.
    expect(putPost(project, 'linkedin', '').post).toEqual({ linkedin: '' });
  });
  it('is known to say other times than the video has by now', () => {
    const [was, is] = [filmed(8, 10, 20, 30, 45, 50), filmed(8, 12, 20, 30, 45, 50)];
    const text = postOf(was, 'youtube').replace('First one.', 'Mine.').replace('00:10 First one', '00:10 My own');
    expect([isBehind(was, text), isBehind(is, text)]).toEqual([false, true]);
    expect(isBehind(is, 'At 00:10 it begins.\n\nNo times.')).toBe(false);
    expect(isBehind(scripted(), text)).toBe(true);
  });
  it('is cut where it is too long, and never in the middle of a letter', () => {
    const { post } = putPost(newProject(), 'youtube', `a${'😀'.repeat(3000)}`);
    expect(post!.youtube!.length).toBe(LONGEST_POST - 1);
  });
  it('is read as it was written, without what is none', () => {
    const both = putPost(putPost(scripted(), 'youtube', ''), 'linkedin', 'Mine.\n=1');
    expect(both.post).toEqual({ linkedin: 'Mine.\n=1', youtube: '' });
    const read = (value: unknown) => {
      const got = readProject(value);
      if (!('project' in got)) throw new Error(got.refused);
      expect(broken(got.project)).toEqual([]);
      return got.project;
    };
    expect(read(JSON.parse(writeProject(both)))).toEqual(both);
    for (const post of [7, null, [], {}, { linkedin: 7 }, { myspace: 'x' }, '__proto__'])
      expect(read({ ...both, post })).not.toHaveProperty('post');
    expect(read({ ...both, post: { linkedin: 'x\r\ny', youtube: {} } }).post).toEqual({ linkedin: 'x\ny' });
    expect(read({ ...both, post: { linkedin: '😀'.repeat(2501) } }).post!.linkedin).toBe('😀'.repeat(2500));
  });
});

describe('what is said of its length', () => {
  it('is how many letters there are, and that there are too many', () => {
    expect(countOf('linkedin', 'x'.repeat(3000))).toEqual({ words: '3,000 of 3,000 letters.', over: false });
    expect(countOf('linkedin', 'x'.repeat(3001))).toEqual({ words: '3,001 of 3,000 letters, which is 1 too many for LinkedIn.', over: true }); // prettier-ignore
    expect(countOf('youtube', 'Name\n\nAll of it')).toEqual({ words: 'Title: 4 of 100 letters. Description: 9 of 5,000.', over: false }); // prettier-ignore
    expect(countOf('youtube', 'x'.repeat(101))).toEqual({ words: 'Title: 101 of 100 letters, which is 1 too many for YouTube. Description: 0 of 5,000.', over: true }); // prettier-ignore
  });
  it('knows the title from the rest by the first line', () => {
    expect(partsOf('\n Name \n\n\nAll\n\nof it\n')).toEqual({ title: 'Name', rest: 'All\n\nof it' });
    expect(partsOf('')).toEqual({ title: '', rest: '' });
  });
  it('is about a line or two that is seen first', () => expect(SEEN_FIRST).toBe(140));
});

describe('an assistant', () => {
  const done = (project: Project, one: object) => {
    const got = doAll(project, [one], KNOWN);
    if ('refused' in got) throw new Error(got.refused);
    return got;
  };
  it('writes one, is told of it, and has it go by the script again', () => {
    const project = scripted();
    expect(telling(project).post).toMatchObject({ linkedin: 'as the script has it', youtube: 'as the script has it' });
    const mine = done(project, { do: 'post', place: 'linkedin', says: 'Better.' });
    expect(mine.said).toEqual(['The post for LinkedIn has 7 of 3,000 letters.']);
    expect(telling(mine.project).post).toMatchObject({ linkedin: 'Better.' });
    expect(differs(project, mine.project)).toEqual(['The words of a post were changed.']);
    const again = done(mine.project, { do: 'post', place: 'linkedin' });
    expect([again.said[0], again.project]).toEqual(['The post for LinkedIn is as the script has it.', project]);
    expect(done(project, { do: 'post', place: 'linkedin' }).said[0]).toContain('nothing was changed');
  });
  it('is told when the chapters are, or why not, and of nothing where there is nothing', () => {
    expect(telling(filmed(8, 10, 20, 30, 45, 50)).post).toMatchObject({ chapter_times: ['00:00 Why nobody reads it', '00:10 First one', '00:30 The other'] }); // prettier-ignore
    expect(telling(scripted()).post).toMatchObject({ chapter_times: expect.stringMatching(/^There are no chapter/) as string }); // prettier-ignore
    expect(telling(newProject())).not.toHaveProperty('post');
  });
});
