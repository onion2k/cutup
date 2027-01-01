/** The plan of a video: what each shot is for, where that is on the timeline, and what stays so whatever is done to the script. */
import { describe, expect, it } from 'vitest';
import { add, idOf, setTitle } from '../src/core/edits';
import { addPart, joinChapter, planOf, setChapter, setPart, spare } from '../src/core/plan';
import { newProject, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot, joinShot, moveShot, pasteShots, removeShot, splitShot } from '../src/core/script';
import { film, lineUp } from '../src/core/shots';
import { broken } from './rules';
import { files, line, PICTURES } from './scene';

const written = (from: Project, ...says: string[]) => says.reduce((so, one) => addShot(so, { says: one }), from);
const idAt = ({ script = [] }: Project, i: number) => script[i]!.id;
/** The script in a line: a hook is `h`, a close `c`, and where a chapter is said to begin there is its name before it. */
const told = (project: Project) => {
  expect(broken(project)).toEqual([]);
  return (project.script ?? []).map(({ says, part, chapter }) => `${chapter === undefined ? '' : `[${chapter}]`}${says}${part ? `(${part[0]})` : ''}`).join(' '); // prettier-ignore
};
const plan = (project: Project) => planOf(project).map(({ name, spans }) => `${name}${spans.map(({ from, to }) => ` ${from}-${to}`).join()}`).join(', '); // prettier-ignore

/** A hook, two chapters of two shots and one, and a close. */
function planned() {
  let project = written(newProject(), 'a', 'b', 'c');
  project = setChapter(project, idAt(project, 2), 'Two');
  project = addPart(addPart(project, 'close', 'z'), 'hook', 'x');
  expect(told(project)).toBe('x(h) a b [Two]c z(c)');
  return project;
}

describe('a plan', () => {
  it('shows all of a video before there is any', () => {
    expect(plan(newProject())).toBe('Hook, Title, Chapter 1, Chapter 2, Chapter 3, Close, Credits');
    // What was written is one of them, and the rest of the plan is as it was.
    const one = written(newProject(), 'a');
    expect(planOf(one).map(({ id }) => id)).toEqual(['hook', 'title', 'n3', 'chapter 2', 'chapter 3', 'close', 'credits']); // prettier-ignore
    expect(plan(planned())).toBe('Hook, Title, Chapter 1, Two, Chapter 3, Close, Credits');
  });
  it('has the clips of no shot be the first chapter', () => {
    const { project, image } = files();
    const one = add(project, PICTURES, { media: image });
    expect(plan(one)).toBe('Hook, Title, Chapter 1 0-120, Chapter 2, Chapter 3, Close, Credits');
  });
  it('says how long each is, and which is long', () => {
    // 65 words are 26 s by 150 a minute, of 20, and 24 are 9.6 s, of 8. It is long by more than a quarter.
    const long = addPart(written(newProject(), 'word '.repeat(65)), 'hook', 'word '.repeat(24));
    expect(planOf(long).slice(0, 3).map(({ seconds, long }) => [Math.round(seconds * 10) / 10, long])).toEqual([[9.6, false], [0, false], [26, true]]); // prettier-ignore
  });
  it('is asked for no hook where it is to do without one, until there is one', () => {
    const none = spare(newProject(), 'hook', true);
    expect(broken(none)).toEqual([]);
    expect(plan(none)).toMatch(/^Title/);
    expect(spare(none, 'hook', true)).toBe(none);
    expect(spare(none, 'hook', false)).not.toHaveProperty('without');
    const one = addPart(none, 'hook', 'x');
    expect(one).not.toHaveProperty('without');
    expect(spare(one, 'hook', true)).toBe(one);
    expect(spare(spare(newProject(), 'close', true), 'hook', true).without).toEqual(['hook', 'close']);
  });
});

describe('the parts of a script', () => {
  it('stay in their order, whichever shot is moved', () => {
    const project = planned();
    const [x, a, b, c, z] = [0, 1, 2, 3, 4].map((i) => idAt(project, i)) as [string, string, string, string, string];
    // The hook among the others is one of them, and one that goes before the hook is one too.
    expect(told(moveShot(project, x, 2))).toBe('a b x [Two]c z(c)'.replace('b x', 'b x'));
    expect(told(moveShot(project, b, 0))).toBe('b(h) x(h) a [Two]c z(c)');
    expect(told(moveShot(project, a, 4))).toBe('x(h) b [Two]c z(c) a(c)');
    expect(told(moveShot(project, z, 1))).toBe('x(h) z a b [Two]c');
    // A chapter of one shot goes along with it, and is the first where it comes first.
    expect(told(moveShot(project, c, 1))).toBe('x(h) [Two]c a b z(c)');
  });
  it('keep a chapter where its first shot goes away', () => {
    let project = written(newProject(), 'a', 'b', 'c');
    project = setChapter(project, idAt(project, 1), 'Two');
    const b = idAt(project, 1);
    expect(told(moveShot(project, b, 2))).toBe('a [Two]c b');
    expect(told(removeShot(project, b))).toBe('a [Two]c');
    expect(told(joinShot(project, b))).toBe('a b [Two]c');
    expect(told(joinChapter(project, b))).toBe('a b c');
    // What comes before a first chapter that has a name is of that chapter, and no other one.
    const named = setChapter(project, idAt(project, 0), 'One');
    expect(told(moveShot(named, idAt(named, 2), 0))).toBe('[One]c a [Two]b');
  });
  it('go on in a shot that is cut, and after a hook comes a chapter', () => {
    const project = planned();
    const [x, a, z] = [idAt(project, 0), idAt(project, 1), idAt(project, 4)];
    expect(told(splitShot(project, x, 1))).toBe('x(h)  a b [Two]c z(c)');
    const hook = pasteShots(project, x, 0, 1, 'one\n\ntwo\n\nthree');
    expect(told(hook)).toBe('one(h) two three a b [Two]c z(c)');
    expect(told(splitShot(pasteShots(project, x, 0, 1, 'one two'), x, 3))).toBe('one(h) two(h) a b [Two]c z(c)');
    expect(told(splitShot(project, z, 1))).toBe('x(h) a b [Two]c z(c) (c)');
    expect(told(splitShot(setChapter(project, a, 'One'), a, 0))).toBe('x(h) [One] a b [Two]c z(c)');
    expect(told(addShot(project, { says: 'y' }))).toBe('x(h) a b [Two]c z(c) y(c)');
    expect(told(addShot(addPart(newProject(), 'hook', 'x'), { says: 'y' }))).toBe('x(h) y');
  });
  it('are taken on by a shot that is said to be for something else', () => {
    const project = planned();
    const [x, a, b, , z] = project.script!.map(({ id }) => id);
    expect(told(setPart(project, b!, 'hook'))).toBe('x(h) b(h) a [Two]c z(c)');
    expect(told(setPart(project, x!, 'chapter'))).toBe('x a b [Two]c z(c)');
    expect(told(setPart(project, z!, 'chapter'))).toBe('x(h) a b [Two]c z');
    expect(told(setPart(project, a!, 'close'))).toBe('x(h) b [Two]c z(c) a(c)');
    expect(setPart(project, a!, 'chapter')).toBe(project);
    expect(setChapter(project, x!, 'No')).toBe(project);
  });
  it('are written down and read again, and what cannot be is left out', () => {
    const project = spare(removeShot(planned(), 'n7'), 'hook', true);
    expect(readProject(JSON.parse(writeProject(planned())))).toEqual({ project: planned(), problems: [] });
    expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
    const odd = { ...newProject(), made: 9, without: ['close', 7, 'title', 'close'], script: [
      { id: 'n3', says: 'a', sees: '', part: 'close' },
      { id: 'n4', says: 'b', sees: '', part: 'hook', chapter: 'x' },
      { id: 'n5', says: 'c', sees: '', part: 'end', chapter: `${'y'.repeat(80)}` },
      { id: 'n6', says: 'd', sees: '', part: 'close' },
    ] }; // prettier-ignore
    const read = readProject(odd);
    if ('refused' in read) throw new Error(read.refused);
    expect(told({ ...read.project, without: undefined }).replace(/y+/, 'y')).toBe('a b [y]c d(c)');
    expect(read.project.without).toBeUndefined();
  });
});

describe('a plan on the timeline', () => {
  /** Two shots that are filmed with a picture each, two seconds of words or less, and lined up. */
  function filmed() {
    const { project, image } = files();
    const two = written(project, 'One.', 'Two.');
    const all = [0, 1].reduce((so, i) => film(so, idAt(two, i), image), two);
    expect(line(all)).toBe('0-75 45-105 75-135 105-225');
    return { project: all, image };
  }
  it('is where its clips are, each up to where the next begins', () => {
    const { project } = filmed();
    expect(plan(project)).toBe('Hook, Title 0-45, Chapter 1 45-105, Chapter 2, Chapter 3, Close, Credits 105-225');
    expect(plan(setChapter(project, idAt(project, 1), 'Two'))).toBe('Hook, Title 0-45, Chapter 1 45-75, Two 75-105, Chapter 3, Close, Credits 105-225'); // prettier-ignore
  });
  it('has the title after the hook, and before it again once it is none', () => {
    const { project, image } = filmed();
    const next = setPart(project, idAt(project, 1), 'hook');
    expect(plan(next)).toBe('Hook 0-30, Title 30-75, Chapter 1 75-105, Chapter 2, Chapter 3, Close, Credits 105-225');
    expect(line(next)).toBe('0-60 30-105 75-135 105-225');
    expect(lineUp(next)).toBe(next);
    // Another hook goes before the title too.
    const more = film(addPart(next, 'hook', 'Three.'), idOf(addPart(next, 'hook', 'Three.')), image);
    expect(plan(more)).toMatch(/^Hook 0-60, Title 60-105, Chapter 1/);
    // The title is by the script, but not by what was said before it.
    const { project: bare } = files();
    const hooked = addPart(written(bare, 'What it is. More.'), 'hook', 'A surprise.');
    const title = film(hooked, idAt(hooked, 1), image).layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title')!; // prettier-ignore
    expect(title.what).toMatchObject({ text: 'What it is' });
  });
  it('has the title say what comes after the hook, and not its words again, where nobody wrote another', () => {
    const { project, image } = files();
    const from = written(project, 'Look here. Now.', 'What it is. Yes.');
    const first = film(from, idAt(from, 0), image);
    const says = (now: Project) => now.layers.flatMap(({ items }) => items).flatMap(({ what }) => (what.kind === 'title' && what.style === 'title' ? [what.text] : [])).join(); // prettier-ignore
    expect(says(first)).toBe('Look here');
    const hooked = setPart(first, idAt(first, 0), 'hook');
    expect(says(hooked)).toBe('What it is');
    expect(says(setPart(hooked, idAt(hooked, 0), 'chapter'))).toBe('Look here');
    const title = first.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title')!.id;
    const mine = setTitle(first, title, { text: 'Mine' });
    expect(says(setPart(mine, idAt(mine, 0), 'hook'))).toBe('Mine');
  });
  it('leaves alone what somebody has laid out otherwise', () => {
    const { project } = filmed();
    const gap = { ...project, layers: project.layers.map((layer) => ({ ...layer, items: layer.items.map((item) => (item.what.kind === 'title' && item.at ? { ...item, at: 200, transition: undefined } : item)) })) } as Project; // prettier-ignore
    expect(setPart(gap, idAt(gap, 1), 'hook').layers).toBe(gap.layers);
  });
});
