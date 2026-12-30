/** What the version before kept and exported goes on being read, with its name, and what is wrong in one harms nothing. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readProject } from '../src/core/reading';
import { asideOf, isBefore, keysOf, withName } from '../src/page/before';
import { readBundle, Unopened, writeBundle } from '../src/page/bundle';

const kept = JSON.parse(readFileSync('test/kept/1.json', 'utf8')) as { name: string; project: { media: object[] } };

it('one that was kept has its name in it, and says where its files are', () => {
  expect(isBefore(kept)).toBe(true);
  expect(asideOf(kept)).toEqual([{ media: 'n3', name: 'video', key: 'k', type: 'video/mp4', size: 22 }]);
  expect(keysOf(kept)).toEqual(['k']);
  const read = readProject(withName(kept.project, kept.name));
  // All of it, and nothing more but the name.
  expect(read).toEqual({ project: { ...kept.project, name: 'A walk' }, problems: [] });
});

it('one that had no name is called what it was listed as', () => {
  const media = [{ kind: 'font', name: 'a.ttf' }, { kind: 'video', name: 'my.day.mp4' }]; // prettier-ignore
  expect(withName({ media }, '')).toMatchObject({ name: 'my.day' });
  expect(withName({ media: [] }, 7)).toMatchObject({ name: '' });
  // One of ours has a name already, even where that is empty.
  expect(withName({ name: '', media }, 'Another')).toMatchObject({ name: '' });
});

it('what is kept now is not taken for it, and what is no project is let be', () => {
  expect(isBefore({ id: 'a', project: kept.project })).toBe(false);
  for (const odd of [
    undefined,
    null,
    7,
    'a',
    { files: 3 },
    { files: { n3: 1 }, project: { media: [null, 4, { id: 'n3' }] } },
  ]) {
    expect(asideOf(odd)).toEqual([]);
    expect(keysOf(odd)).toEqual([]);
  }
  expect(withName(null, 'a')).toBe(null);
});

it('one that was exported opens, with its name and its files', async () => {
  const { project, files } = await readBundle(new Blob([readFileSync('test/kept/1.cutup')]));
  expect(readProject(project)).toMatchObject({ project: { name: 'A walk', made: 8 }, problems: [] });
  expect([...files].map(([id, { size, type }]) => [id, size, type])).toEqual([['n3', 22, 'video/mp4'], ['n5', 0, 'image/svg+xml'], ['n6', 3000, 'audio/mpeg']]); // prettier-ignore
});

it('one that says it is newer is refused for that', async () => {
  const its = await writeBundle({ media: [], format: 9 } as never, new Map());
  const text = await its.text();
  expect(text).toContain('"format":9');
  // In the project it says nothing. Beside it, it does.
  await expect(readBundle(its)).resolves.toBeDefined();
  const list = readFileSync('test/kept/1.cutup').toString('latin1').replace('"format":1', '"format":9');
  await expect(readBundle(new Blob([Buffer.from(list, 'latin1')]))).rejects.toThrow(Unopened);
});
