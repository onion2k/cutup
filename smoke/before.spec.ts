/** Projects that the version before kept, with their files in the browser's own file system, and copies of any. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, go, numbers, project, test, WHOLE } from './app';

const rows = (page: Page) => page.getByRole('dialog', { name: 'Projects' }).getByRole('listitem');
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
/** It goes to a frame of its clip and has it, once all of the project is open. */
const shows = async (page: Page, frame: number) => {
  await go(page, frame);
  await expect.poll(async () => (await numbers(page, WHOLE)).numbers).toEqual([frame]);
};
/** Under which names files are still there from before. */
const aside = (page: Page) =>
  page.evaluate(async () => {
    const all: string[] = [];
    const its = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
    for await (const key of (its as unknown as { keys(): AsyncIterable<string> }).keys()) all.push(key);
    return all.sort();
  });

/** As that version left them: `One` and a copy of it with the same file, and one that is newer than either. */
async function leave(page: Page) {
  const text = readFileSync('smoke/clips/thirty.mp4').toString('base64');
  // A page of the same place that has nothing of ours open.
  await page.goto('/licences.txt');
  await page.evaluate(async (text) => {
    const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    await new Promise((done) => (indexedDB.deleteDatabase('cutup').onsuccess = done));
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('files', { create: true });
    for (const key of ['shared', 'nobodys']) {
      const into = await (await folder.getFileHandle(key, { create: true })).createWritable();
      await into.write(bytes);
      await into.close();
    }
    const asked = indexedDB.open('cutup', 1);
    asked.onupgradeneeded = () => asked.result.createObjectStore('projects', { keyPath: 'id' });
    await new Promise((done) => (asked.onsuccess = done));
    const item = { id: 'n3', at: 0, lasts: 30, what: { kind: 'video', media: 'n1', from: 0, speed: 100 } };
    const its = {
      version: 1,
      frame: 'wide',
      made: 3,
      media: [{ id: 'n1', kind: 'video', name: 'thirty.mp4', lasts: 6000, width: 320, height: 180, heard: false }],
      layers: [{ id: 'n2', kind: 'picture', items: [item] }],
    };
    const files = { n1: { key: 'shared', type: 'video/mp4', size: bytes.length } };
    const work = asked.result.transaction('projects', 'readwrite');
    const all = work.objectStore('projects');
    all.put({ id: 'one', name: 'One', changed: 3, project: its, files });
    all.put({ id: 'two', name: '', changed: 2, project: its, files });
    all.put({ id: 'new', name: 'Newer', changed: 1, project: { ...its, version: 99 }, files });
    await new Promise((done) => (work.oncomplete = done));
    asked.result.close();
  }, text);
}

test('one that the version before kept is listed, opens with its files, and is then kept as all others are', async ({
  page,
}) => {
  await leave(page);
  await page.goto('/');
  await expect(rows(page).getByRole('heading')).toHaveText(['One', 'thirty', 'Newer']);
  await expect(rows(page).first()).toContainText('1.0 s');
  // What no project names is gone, and what one does is not.
  await expect.poll(() => aside(page)).toEqual(['shared']);

  await page.getByRole('button', { name: 'Open One' }).click();
  await page.waitForURL(/project=one/);
  await ready(page);
  await expect.poll(async () => (await project(page)).name).toBe('One');
  await expect(page.locator('#status')).toBeEmpty();
  await shows(page, 12);
  // The others still have it there.
  expect(await aside(page)).toEqual(['shared']);
  await page.getByLabel('Name of the project').fill('One again');
  await expect.poll(() => page.evaluate(() => window.cutup.keeper.behind)).toBe(false);

  await page.reload();
  await ready(page);
  await expect.poll(async () => (await project(page)).name).toBe('One again');
  await shows(page, 7);

  // One that cannot be read is not opened, and neither it nor its file is touched.
  await page.goto('/?project=new');
  await expect(page.locator('#told')).toContainText('newer version');
  expect(await aside(page)).toEqual(['shared']);
  await page.getByRole('button', { name: 'Delete Newer' }).click();
  await page.getByRole('button', { name: 'Delete Newer for good' }).click();
  await expect(rows(page)).toHaveCount(2);
  expect(await aside(page)).toEqual(['shared']);
  await page.getByRole('button', { name: 'Open thirty' }).click();
  await page.waitForURL(/project=two/);
  await ready(page);
  await expect.poll(async () => (await project(page)).name).toBe('thirty');
  await expect.poll(() => aside(page)).toEqual([]);
  await shows(page, 21);
});

test('a copy has files of its own, whichever version kept the first, and can be opened and deleted', async ({
  page,
}) => {
  await leave(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copy One' }).click();
  await expect(page.locator('#told')).toHaveText('One is copied.');
  await expect(rows(page).getByRole('heading')).toHaveText(['One copy', 'One', 'thirty', 'Newer']);
  await page.getByRole('button', { name: 'Delete One', exact: true }).click();
  await page.getByRole('button', { name: 'Delete One for good' }).click();
  await expect(rows(page)).toHaveCount(3);
  // With all that had the same file gone, it has its own.
  for (const name of ['thirty', 'Newer']) {
    await page.getByRole('button', { name: `Delete ${name}` }).click();
    await page.getByRole('button', { name: `Delete ${name} for good` }).click();
    await expect(page.locator('#told')).toHaveText(`${name} is deleted.`);
  }
  expect(await aside(page)).toEqual([]);
  await page.getByRole('button', { name: 'Open One copy' }).click();
  await page.waitForURL(/project=/);
  await ready(page);
  await expect.poll(async () => (await project(page)).name).toBe('One copy');
  await shows(page, 12);
  // One that is open is copied as it is now.
  await page.getByLabel('Name of the project').fill('Mine');
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Copy Mine' }).click();
  await expect(rows(page).getByRole('heading').first()).toHaveText('Mine copy');
  // It is nobody's own once it is made.
  await page.getByRole('button', { name: 'Delete Mine copy' }).click();
  await page.getByRole('button', { name: 'Delete Mine copy for good' }).click();
  await expect(page.locator('#told')).toHaveText('Mine copy is deleted.');
});
