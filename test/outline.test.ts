/** The plan that belongs to a pack: what it can say, and that nothing done to a video changes it. */
import { describe, expect, it } from 'vitest';
import { readAnswer } from '../src/core/brief';
import { kept, takeOff, wear } from '../src/core/dress';
import { addPlanned, changePlanned, dropPlanned, lengthOfPlan, outlineOf, planFrom, setPlan, shiftPlanned, STANDARD } from '../src/core/outline'; // prettier-ignore
import type { Planned } from '../src/core/pack';
import { newPack, setPlan as setPackPlan } from '../src/core/packing';
import { addPart, planOf, setChapter } from '../src/core/plan';
import { newProject, type Project } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { addShot } from '../src/core/script';
import { broken } from './rules';

/** Four chapters, no title, and no credits. 5 and four of 10 and 6 are 51 s. */
const FOUR: readonly Planned[] = [
  { kind: 'hook', says: 'A number nobody believes', seconds: 5 },
  { kind: 'chapter', name: 'The problem', seconds: 10 },
  { kind: 'chapter', name: 'What we tried', seconds: 10 },
  { kind: 'chapter', seconds: 10 },
  { kind: 'chapter', name: 'What it means', says: 'For whoever watches', seconds: 10 },
  { kind: 'close', seconds: 6 },
];
const pack = setPackPlan(newPack('series', 'The series'), FOUR);
const said = (project: Project) => planOf(project).map(({ name, due }) => `${name}${due ? ` ${due.from}-${due.to}` : ''}`).join(', '); // prettier-ignore
const WHOLE = 'Hook 0-150, The problem 150-450, What we tried 450-750, Chapter 3 750-1050, What it means 1050-1350, Close 1350-1530'; // prettier-ignore

describe('the plan of a pack', () => {
  it('is gone by in every video that has the pack on, and is as usual in one that has none', () => {
    expect(said(newProject())).toBe('Hook 0-240, Title 240-300, Chapter 1 300-900, Chapter 2 900-1500, Chapter 3 1500-2100, Close 2100-2340, Credits 2340-2430'); // prettier-ignore
    expect(said(wear(newProject(), newPack('bare', 'Bare'), {}))).toBe(said(newProject()));
    const worn = wear(newProject(), pack, {});
    expect(said(worn)).toBe(WHOLE);
    expect(planOf(worn)[0]).toMatchObject({ hint: 'A number nobody believes', best: 'about 5 seconds' });
    expect(said(takeOff(worn))).toBe(said(newProject()));
  });
  it('is not changed by what is written, and a chapter more than it has is beside it', () => {
    let project = wear(newProject(), pack, {});
    for (const says of ['a', 'b', 'c', 'd', 'e']) project = addPart(project, 'chapter', says);
    const all = planOf(project);
    expect(all.flatMap(({ due }) => (due ? [`${due.from}-${due.to}`] : [])).join()).toBe('0-150,150-450,450-750,750-1050,1050-1350,1350-1530'); // prettier-ignore
    expect(all.map(({ name }) => name)).toEqual(['Hook', 'The problem', 'What we tried', 'Chapter 3', 'What it means', 'Chapter 5', 'Close']); // prettier-ignore
    expect(all[5]).toMatchObject({ best: '', long: false });
    expect(all[5]).not.toHaveProperty('due');
    expect(outlineOf(project)).toEqual(FOUR);
    // What a chapter was called by hand goes before what the plan calls it.
    const named = setChapter(project, project.script![1]!.id, 'My own');
    expect(planOf(named)[2]!.name).toBe('My own');
  });
  it('has a chapter that is written out of turn be the one that was pressed', () => {
    const project = addPart(wear(newProject(), pack, {}), 'chapter', 'Third.', 3);
    expect(broken(project)).toEqual([]);
    expect(planOf(project).map(({ name, shots }) => `${name}: ${shots.map(({ says }) => says || '-').join()}`).slice(1, 5)).toEqual(['The problem: -', 'What we tried: -', 'Chapter 3: Third.', 'What it means: ']); // prettier-ignore
    expect(addPart(project, 'chapter', 'Fourth.', 4).script!.map(({ says }) => says)).toEqual(['', '', 'Third.', 'Fourth.']); // prettier-ignore
  });
  it('can be nothing at all, and a video is still told of what it has', () => {
    const none = setPlan(newProject(), []);
    expect(planOf(none)).toEqual([]);
    expect(planOf(addShot(none, { says: 'a' })).map(({ name }) => name)).toEqual(['Chapter 1']);
  });
  it('goes along with the pack as that is written, read, kept and answered for', () => {
    const read = readPack(JSON.parse(writePack(pack)));
    expect('pack' in read && read.pack).toEqual(pack);
    const worn = wear(newProject(), pack, {});
    const again = readProject(JSON.parse(writeProject(worn)));
    expect('project' in again && outlineOf(again.project)).toEqual(FOUR);
    const changed = setPlan(worn, dropPlanned(FOUR, 0));
    expect(kept(changed, pack).pack.plan).toEqual(FOUR.slice(1));
    expect(kept(setPlan(worn, undefined), pack).pack).not.toHaveProperty('plan');
    const answer = readAnswer('{"name":"Other"}', pack, { transitions: [], effects: [] });
    expect('pack' in answer && answer.pack.plan).toEqual(FOUR);
  });
  it('that was made with no pack on goes by until a pack has one', () => {
    const mine = setPlan(newProject(), FOUR.slice(0, 2));
    expect(outlineOf(wear(mine, newPack('bare', 'Bare'), {}))).toEqual(FOUR.slice(0, 2));
    expect(outlineOf(wear(mine, pack, {}))).toEqual(FOUR);
    // That of another pack does not go along to the next.
    expect(outlineOf(wear(wear(newProject(), pack, {}), newPack('bare', 'Bare'), {}))).toBe(STANDARD);
  });
});

describe('a change to a plan', () => {
  it('has one of each but the chapters, in their order', () => {
    expect(addPlanned(FOUR, 'hook')).toBe(FOUR);
    expect(addPlanned(FOUR, 'title').map(({ kind }) => kind).join()).toBe('hook,title,chapter,chapter,chapter,chapter,close'); // prettier-ignore
    expect(addPlanned(FOUR, 'chapter')[5]).toEqual({ kind: 'chapter', seconds: 20 });
    let many = FOUR;
    for (let i = 0; i < 20; i++) many = addPlanned(many, 'chapter');
    expect(many.filter(({ kind }) => kind === 'chapter')).toHaveLength(12);
  });
  it('moves chapters among themselves alone', () => {
    expect(shiftPlanned(FOUR, 1, 1)[2]!.name).toBe('The problem');
    for (const [i, by] of [[1, -1], [4, 1], [0, 1], [5, -1], [9, 1]] as const) expect(shiftPlanned(FOUR, i, by)).toBe(FOUR); // prettier-ignore
  });
  it('keeps to its limits, and is none where nothing is another', () => {
    expect(changePlanned(FOUR, 1, { seconds: 10 })).toBe(FOUR);
    expect(changePlanned(FOUR, 99, { seconds: 10 })).toBe(FOUR);
    expect([0, 500, 7.4].map((seconds) => changePlanned(FOUR, 1, { seconds })[1]!.seconds)).toEqual([1, 120, 7]);
    expect(changePlanned(FOUR, 1, { name: '' })[1]).toEqual({ kind: 'chapter', seconds: 10 });
    expect(changePlanned(FOUR, 1, { name: 'x'.repeat(90) })[1]!.name).toHaveLength(60);
    const project = setPlan(newProject(), FOUR);
    expect(setPlan(project, FOUR)).toBe(project);
    expect(lengthOfPlan(FOUR)).toBe(51);
  });
  it('is read from anything', () => {
    expect(planFrom('x')).toBeUndefined();
    expect(planFrom([null, 3, { kind: 'x' }, { kind: 'close', seconds: 'x' }, { kind: 'hook', name: 7, seconds: -4 }, { kind: 'hook' }, { kind: '__proto__' }])).toEqual([{ kind: 'hook', seconds: 1 }, { kind: 'close', seconds: 8 }]); // prettier-ignore
  });
});
