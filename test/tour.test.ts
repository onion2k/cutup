/** The project that comes with Cutup to show how it is used, as `build/tour/make.mjs` wrote it. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { checksOf } from '../src/core/checks';
import { filesOf, lengthOf, RATE, type Project, type Shot } from '../src/core/project';
import { planOf } from '../src/core/plan';
import { unread } from '../src/core/voice';
import { readBundle, type Bundle } from '../src/page/bundle';
import { broken } from './rules';

interface Written extends Pick<Shot, 'says' | 'sees' | 'part' | 'chapter'> {
  readonly film: string;
}
let tour: Bundle;
let project: Project;
let written: readonly Written[];
beforeAll(async () => {
  tour = await readBundle(new File([readFileSync('src/tour/tour.cutup')], 'tour.cutup'));
  project = tour.project;
  // By a name, as it is a script of its own that says nothing of its types.
  const from = '../build/tour/script.mjs';
  ({ SHOTS: written } = (await import(from)) as { SHOTS: readonly Written[] });
});

describe('the tour', () => {
  it('is read with nothing left out, and has every file it needs', () => {
    expect(tour.problems).toEqual([]);
    expect(broken(project)).toEqual([]);
    expect(project.media.filter(({ id }) => !tour.files.has(id))).toEqual([]);
    const items = project.layers.flatMap(({ items }) => items);
    expect(items.flatMap((one) => filesOf(one)).filter((id) => !tour.files.has(id))).toEqual([]);
  });

  it('says what is written for it, all of which is read aloud and filmed', () => {
    const script = (project.script ?? []).map(({ says, sees, part, chapter }) => ({ says, sees, part, chapter }));
    expect(script).toEqual(written.map(({ says, sees, part, chapter }) => ({ says, sees, part, chapter })));
    expect(unread(project)).toEqual([]);
    const shown = project.layers.filter(({ kind }) => kind === 'picture').flatMap(({ items }) => items);
    expect(project.script!.filter(({ id }) => !shown.some(({ shot }) => shot === id))).toEqual([]);
  });

  it('is over in little more than a minute, and is as it ought to be before it is exported', () => {
    expect(lengthOf(project) / RATE).toBeGreaterThan(50);
    expect(lengthOf(project) / RATE).toBeLessThan(80);
    expect(checksOf(project, (id) => tour.files.has(id))).toEqual([]);
  });

  it('has no moment with nothing to see, and goes from each shot into the next', () => {
    const main = project.layers.find(({ items }) => items.some(({ what }) => what.kind === 'title'))!.items;
    // Two that only touch would be a cut, and one later than that is black in between.
    expect(main.slice(1).filter((one, i) => one.at >= main[i]!.at + main[i]!.lasts)).toEqual([]);
  });

  it('goes by a plan of its own, in which each part begins where it does in the video', () => {
    const parts = planOf(project);
    expect(parts.map(({ name }) => name)).toEqual(['Hook', 'Title', 'The words', 'The pictures', 'The look', 'The finish', 'Close', 'Credits']); // prettier-ignore
    const late = parts.map(({ due, spans }) => Math.abs((due?.from ?? Infinity) - spans[0]!.from));
    expect(Math.max(...late)).toBeLessThan(RATE);
    expect(parts.filter(({ long }) => long)).toEqual([]);
  });

  it('uses what it speaks of: a zoom, a mark, an effect, a layout, points, captions and a look', () => {
    const items = project.layers.flatMap(({ items }) => items);
    expect(items.some(({ zooms }) => zooms?.length)).toBe(true);
    expect(items.some(({ marks }) => marks?.length)).toBe(true);
    expect(items.some(({ effects }) => effects.length)).toBe(true);
    expect(items.filter(({ panes }) => panes).length + items.filter(({ effects }) => effects.some(({ id }) => id === 'Reveal')).length).toBeGreaterThan(0); // prettier-ignore
    expect(items.some(({ place }) => Object.values(place).some((one) => typeof one === 'object'))).toBe(true); // prettier-ignore
    expect(project.media.some(({ captions }) => captions?.length)).toBe(true);
    expect(project.pack?.from?.name).toBe('Keynote');
  });
});
