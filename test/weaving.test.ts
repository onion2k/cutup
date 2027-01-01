/** Which captions are under which sentence. What is expected was worked out by hand. */
import { describe, expect, it } from 'vitest';
import { strandsOf, woven } from '../src/core/weaving';
import { newProject, type Caption, type Item, type Media, type Project } from '../src/core/project';

const cut = (says: string, ...captions: string[]) => strandsOf(says, captions).map(({ from, to, captions }) => [says.slice(from, to), captions.join()]); // prettier-ignore

describe('what is said in a shot', () => {
  it('is one where there is nothing to weave in', () => {
    expect(cut('One. Two.')).toEqual([['One. Two.', '']]);
    expect(cut('', 'A word')).toEqual([['', '0']]);
  });
  it('is cut where a sentence has captions of its own', () => {
    expect(cut('Write it down. One person, one week.', 'Write it', 'down.', 'One person,', 'one week.')).toEqual([
      ['Write it down.', '0,1'],
      ['One person, one week.', '2,3'],
    ]);
  });
  it('is not cut in the middle of a caption', () => {
    expect(cut('No. Yes. Maybe it is.', 'No. Yes.', 'Maybe it is.')).toEqual([
      ['No. Yes.', '0'],
      ['Maybe it is.', '1'],
    ]);
    expect(cut('No. Yes.', 'No. Yes.')).toEqual([['No. Yes.', '0']]);
  });
  it('keeps captions that say something else, with what comes before them', () => {
    expect(cut('First this. Then that.', 'First this', 'um, hello', 'then that', 'bye')).toEqual([
      ['First this.', '0,1'],
      ['Then that.', '2,3'],
    ]);
    expect(cut('First this. Then that.', 'other', 'words')).toEqual([['First this. Then that.', '0,1']]);
  });
  it('has all that was typed in it, but for the space between', () => {
    expect(cut('  One here.   Two here.  ', 'One here.', 'Two here.')).toEqual([
      ['  One here.', '0'],
      ['Two here.  ', '1'],
    ]);
  });
});

const clip = (id: string, captions: Caption[]): Media => ({ id, kind: 'video', name: id, lasts: 90000, width: 16, height: 9, heard: true, captions }); // prettier-ignore
const at = (id: string, media: string, from: number, lasts: number, shot?: string): Item => ({ id, at: from, lasts, what: { kind: 'video', media, from: 0, speed: 100 }, volume: 1, opacity: 1, effects: [], ...(shot ? { shot } : {}) }) as unknown as Item; // prettier-ignore
const says = (words: string, from: number, to: number): Caption => ({ says: words, from: from * 100, to: to * 100 });
const made = (items: Item[], media: Media[], script: Project['script']): Project => {
  const from = newProject();
  return { ...from, media, ...(script ? { script } : {}), layers: from.layers.map((one) => (one.kind === 'picture' ? { ...one, items } : one)) }; // prettier-ignore
};

describe('the whole of a video', () => {
  const two = [{ id: 's1', says: 'Go on. Do it.', sees: '' }, { id: 's2', says: 'Later.', sees: '' }]; // prettier-ignore
  it('has each caption in the shot it is said in, with when', () => {
    const media = [clip('a', [says('Go on.', 2, 20), says('Do it.', 25, 50)]), clip('b', [says('Hi', 0, 9)])];
    const all = woven(made([at('n1', 'b', 0, 10), at('n2', 'a', 10, 60, 's1')], media, two));
    expect(all).toEqual([
      { captions: [], sights: [{ item: 'n1', kind: 'video', at: 0, lasts: 10 }] },
      { captions: [0], sights: [] },
      { shot: two[0], at: 10, ends: 70, strands: [{ from: 0, to: 6, at: 10, captions: [1], sights: [{ item: 'n2', kind: 'video', at: 10, lasts: 60 }] }, { from: 7, to: 13, at: 35, captions: [2], sights: [] }] },
      { shot: two[1], strands: [{ from: 0, to: 6, captions: [], sights: [] }] },
    ]); // prettier-ignore
  });
  it('has those of no shot together, where they are said', () => {
    const media = [clip('a', [says('Go on.', 0, 20)]), clip('b', [says('Hi', 0, 4), says('you', 5, 9)])];
    const all = woven(made([at('n2', 'a', 0, 60, 's1'), at('n1', 'b', 60, 10)], media, two));
    expect(all.map((one) => (one.shot ? one.shot.id : one.captions))).toEqual(['s1', 's2', [], [1, 2]]);
    expect(woven(made([at('n1', 'b', 0, 10)], media, undefined))).toEqual([
      { captions: [], sights: [{ item: 'n1', kind: 'video', at: 0, lasts: 10 }] },
      { captions: [0, 1], sights: [] },
    ]);
  });

  const sights = (project: Project) => woven(project).flatMap((one) => one.shot ? one.strands.flatMap((its, k) => its.sights.map((sight) => ({ in: `${one.shot.id}.${k}`, ...sight }))) : one.sights.map((sight) => ({ in: '', ...sight }))); // prettier-ignore
  it('says what is seen beside the words it is seen with, how it comes, and what lies over another', () => {
    const media = [clip('a', [says('Go on.', 0, 20), says('Do it.', 25, 50)]), { ...clip('p', []), kind: 'image' } as Media]; // prettier-ignore
    const card = { ...at('t', '', 60, 20), what: { kind: 'title', style: 'title', words: {} } } as unknown as Item;
    const later = { ...at('n3', 'p', 80, 30, 's2'), what: { kind: 'image', media: 'p' }, transition: { id: 'Fade', settings: {} }, effects: [{ id: 'Blur', strength: 1, settings: {} }] } as unknown as Item; // prettier-ignore
    const project = made([at('n1', 'a', 0, 60, 's1'), card, later], media, two);
    const main = project.layers.findIndex(({ kind }) => kind === 'picture');
    // It was put over the second sentence, which begins at 25, by nobody who said which shot it is for.
    const over = { ...project.layers[main]!, id: 'over', items: [{ ...at('o', 'p', 30, 10), what: { kind: 'image', media: 'p' } } as unknown as Item] }; // prettier-ignore
    expect(sights({ ...project, layers: [...project.layers, over] })).toEqual([
      { in: 's1.0', item: 'n1', kind: 'video', at: 0, lasts: 60 },
      { in: 's1.1', item: 'o', kind: 'image', at: 30, lasts: 10, over: true },
      { in: '', item: 't', kind: 'card', at: 60, lasts: 20 },
      { in: 's2.0', item: 'n3', kind: 'image', at: 80, lasts: 30, changed: true, by: 'Fade' },
    ]);
  });
  it('says the background of each shot that has only a voice, cut where the next one begins', () => {
    const voice = (id: string): Media => ({ ...clip(id, []), kind: 'sound', voice: { by: 'me', parts: [] } }) as unknown as Media; // prettier-ignore
    const said = (id: string, from: number, lasts: number, shot: string): Item => ({ ...at(id, id, from, lasts, shot), what: { kind: 'sound', media: id, from: 0, speed: 100 } }) as unknown as Item; // prettier-ignore
    const project = made([], [voice('v1'), voice('v2')], two);
    const with2 = (from: number) => ({ ...project, layers: project.layers.map((one, i) => i === project.layers.findIndex(({ kind }) => kind === 'sound') ? { ...one, items: [said('v1', 0, 50, 's1'), said('v2', from, 40, 's2')] } : one) }); // prettier-ignore
    expect(sights(with2(60))).toEqual([
      { in: 's1.0', kind: 'background', at: 0, lasts: 60 },
      { in: 's2.0', kind: 'background', at: 60, lasts: 40 },
    ]);
    // Two that are said at once have one background between them, and not one of no length besides.
    const late = with2(60);
    const both = { ...late, layers: [...late.layers.map((one) => one.items.length ? { ...one, items: [said('v1', 30, 50, 's1')] } : one), { ...late.layers.find(({ items }) => items.length)!, id: 'other', items: [said('v2', 30, 50, 's2')] }] }; // prettier-ignore
    expect(sights(both).map(({ at, lasts }) => [at, lasts])).toEqual([[0, 30], [30, 50]]); // prettier-ignore
    // One whose shot is gone from the script is still seen, by itself.
    expect(sights({ ...with2(60), script: [] })).toEqual([{ in: '', kind: 'background', at: 0, lasts: 100 }]);
  });
});
