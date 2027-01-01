/** How a script could fill the plan, worked out by hand from how long its shots take to say. */
import { describe, expect, it } from 'vitest';
import { begun, fitOf, fitted, isOffered, type Fit } from '../src/core/fitting';
import { letBe } from '../src/core/letting';
import { outlineOf, setPlan } from '../src/core/outline';
import { planOf, setChapter, setPart, spare } from '../src/core/plan';
import { newProject, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot, runs } from '../src/core/script';
import { broken } from './rules';

/** A shot of so many words, which are all alike. */
const words = (many: number) => `${'word '.repeat(many).trim()}.`;
const written = (...says: string[]) => says.reduce((so, one) => addShot(so, { says: one }), newProject());
const told = (fit: Fit | undefined) => fit?.map(({ name, from, to }) => `${name} ${to > from ? `${from + 1}-${to}` : 'none'}`).join(', '); // prettier-ignore
const shots = (project: Project) => {
  expect(broken(project)).toEqual([]);
  return project.script!.map(({ part, chapter }) => part?.[0] ?? (chapter === undefined ? '-' : `[${chapter}]`)).join(' '); // prettier-ignore
};
const eight = written(...[18, 30, 20, 25, 25, 20, 25, 14].map(words));

describe('a script with no parts', () => {
  it('has the first for its hook, the last for its close, and the rest shared out by how long it takes', () => {
    expect(told(fitOf(eight))).toBe('Hook 1-1, Chapter 1 2-3, Chapter 2 4-5, Chapter 3 6-7, Close 8-8');
    expect(isOffered(eight)).toBe(true);
    const long = written(...[18, 90, 20, 20, 20, 20, 14].map(words));
    expect(told(fitOf(long))).toBe('Hook 1-1, Chapter 1 2-2, Chapter 2 3-4, Chapter 3 5-6, Close 7-7');
  });
  it('has more than one where the first is over at once, and only as many as there is time for', () => {
    expect(told(fitOf(written(...[2, 10, 30, 30, 30, 10, 3].map(words))))).toBe('Hook 1-2, Chapter 1 3-3, Chapter 2 4-4, Chapter 3 5-5, Close 6-7'); // prettier-ignore
    expect(told(fitOf(written(...[2, 60, 30, 14].map(words))))).toMatch(/^Hook 1-1, /);
    // There would be time for the second as well, but the first is long enough by itself.
    expect(told(fitOf(written(...[12, 4, 30, 14].map(words))))).toMatch(/^Hook 1-1, /);
  });
  it('always has something between the two, and fewer chapters than the plan where there is too little', () => {
    expect(fitOf(written(words(30), words(30)))).toBeUndefined();
    expect(told(fitOf(written('a', 'b', 'c')))).toBe('Hook 1-1, Chapter 1 2-2, Chapter 2 none, Chapter 3 none, Close 3-3'); // prettier-ignore
    expect(isOffered(written('a', 'b', 'c'))).toBe(false);
  });
  it('goes by the plan that is there, and by what somebody has said already', () => {
    const plan = outlineOf(eight).filter(({ kind }) => kind !== 'close');
    expect(told(fitOf(setPlan(eight, plan)))).toMatch(/^Hook 1-1, .*Chapter 3 \d-8$/);
    expect(told(fitOf(spare(eight, 'hook', true)))).toMatch(/^Chapter 1 1-/);
    const hooked = setPart(setPart(eight, eight.script![0]!.id, 'hook'), eight.script![1]!.id, 'hook');
    expect(told(fitOf(hooked))).toMatch(/^Hook 1-2, Chapter 1 3-/);
    expect(isOffered(hooked)).toBe(true);
    // Whoever has begun a chapter somewhere does it by hand.
    expect(isOffered(setChapter(eight, eight.script![3]!.id, 'Mine'))).toBe(false);
    expect(isOffered(letBe(eight, 'plan'))).toBe(false);
    expect(isOffered(addShot(eight, {}))).toBe(false);
  });
});

describe('what comes of it', () => {
  it('has each shot say what it is for, in the same order, and the plan as it was', () => {
    const next = fitted(eight, fitOf(eight)!);
    expect(shots(next)).toBe('h - - [] - [] - c');
    expect(next.script!.map(({ says }) => says)).toEqual(eight.script!.map(({ says }) => says));
    expect(outlineOf(next)).toEqual(outlineOf(eight));
    expect(planOf(next).map(({ name, shots }) => `${name} ${shots.length}`)).toEqual(['Hook 1', 'Title 0', 'Chapter 1 2', 'Chapter 2 2', 'Chapter 3 2', 'Close 1', 'Credits 0']); // prettier-ignore
    expect(isOffered(next)).toBe(false);
    expect(readProject(JSON.parse(writeProject(next)))).toEqual({ project: next, problems: [] });
  });
  it('keeps the names of chapters, takes back what it was to do without, and is nothing for another script', () => {
    const named = setChapter(eight, eight.script![3]!.id, 'Mine');
    expect(shots(fitted(named, fitOf(named)!))).toBe('h - - [Mine] - [] - c');
    const without = spare(eight, 'hook', true);
    expect(fitted(without, fitOf(eight)!).without).toBeUndefined();
    expect(fitted(addShot(eight, { says: 'One more.' }), fitOf(eight)!).letBe).toBeUndefined();
  });
});

describe('a part that begins elsewhere', () => {
  const fit = fitOf(eight)!;
  const [hook, one, two, three, close] = [0, 1, 2, 3, 4];
  it('has the one before it end there, and those after it make way', () => {
    expect(told(begun(fit, two, 2))).toBe('Hook 1-1, Chapter 1 2-2, Chapter 2 3-5, Chapter 3 6-7, Close 8-8');
    expect(told(begun(fit, two, 6))).toBe('Hook 1-1, Chapter 1 2-6, Chapter 2 7-7, Chapter 3 none, Close 8-8');
    expect(told(begun(fit, one, 2))).toBe('Hook 1-2, Chapter 1 3-3, Chapter 2 4-5, Chapter 3 6-7, Close 8-8');
    expect(told(begun(fit, one, 0))).toBe('Hook none, Chapter 1 1-3, Chapter 2 4-5, Chapter 3 6-7, Close 8-8');
  });
  it('or has nothing, where its shots go to the one before it, and the last chapter is the one that is empty', () => {
    expect(told(begun(fit, hook, undefined))).toBe('Hook none, Chapter 1 1-3, Chapter 2 4-5, Chapter 3 6-7, Close 8-8'); // prettier-ignore
    expect(told(begun(begun(fit, hook, undefined), hook, 0))).toMatch(/^Hook 1-1, Chapter 1 2-3/);
    expect(told(begun(fit, close, undefined))).toBe('Hook 1-1, Chapter 1 2-3, Chapter 2 4-5, Chapter 3 6-8, Close none'); // prettier-ignore
    expect(told(begun(fit, one, undefined))).toBe('Hook 1-3, Chapter 1 4-5, Chapter 2 6-7, Chapter 3 none, Close 8-8'); // prettier-ignore
    expect(told(begun(fit, three, undefined))).toBe('Hook 1-1, Chapter 1 2-3, Chapter 2 4-7, Chapter 3 none, Close 8-8'); // prettier-ignore
  });
  it('always has every shot in one part, however it is changed', () => {
    for (let i = 0; i < fit.length; i++)
      for (const at of [undefined, 0, 1, 4, 7, 99]) {
        const next = begun(fit, i, at);
        expect(next.map(({ from, to }) => to - from).reduce((a, b) => a + b)).toBe(8);
        expect(fitted(eight, next)).not.toBe(eight);
        expect(broken(fitted(eight, next))).toEqual([]);
      }
  });
  it('is by what the shots take to say, which is known to be so', () =>
    expect(runs(eight.script!)).toBeGreaterThan(60));
});
