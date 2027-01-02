/** Keeping: what was done is there again, in this browser and out of a file in another. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import {
  save,
  apart,
  BRICKS,
  expect,
  item,
  lay,
  LEAVES,
  mediaOf,
  numbers,
  open,
  project,
  svg,
  test,
  video,
  WHOLE,
  type Drawn,
} from './app';

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Projects' });
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
const again = async (page: Page) => {
  await page.reload();
  await ready(page);
};
const kept = (page: Page) => page.evaluate(() => window.cutup.keeping.flush());
const add = (page: Page, ...files: (string | { name: string; mimeType: string; buffer: Buffer })[]) =>
  page.getByLabel('Add files').setInputFiles(
    files.map((one) => {
      if (typeof one !== 'string') return one;
      const name = one.split('/').at(-1)!;
      return { name, mimeType: `video/${name.split('.').at(-1)}`, buffer: readFileSync(one) };
    }),
  );
const length = (page: Page) => page.locator('#time');
/** Names the project that is open, by the list. */
async function call(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Projects' }).click();
  await dialog(page).getByLabel('Name').fill(name);
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await kept(page);
}
async function drawnAt(page: Page, ...frames: number[]): Promise<Drawn[]> {
  const all = await page.evaluate(async (frames) => {
    const out = [];
    for (const frame of frames) {
      await window.cutup.go(frame);
      const { width, height, data } = await window.cutup.pixels();
      let text = '';
      for (let i = 0; i < data.length; i += 30_000) text += String.fromCharCode(...data.subarray(i, i + 30_000));
      out.push({ width, height, data: btoa(text) });
    }
    return out;
  }, frames);
  return all.map((one) => ({ ...one, data: Buffer.from(one.data, 'base64') }));
}
async function exported(page: Page, name: string): Promise<{ name: string; path: string }> {
  const coming = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: `Back up ${name}` }).click(); // prettier-ignore
  const down = await coming;
  return { name: down.suggestedFilename(), path: await down.path() };
}
/** How loud all there is to hear is, on the whole. */
const loudness = (page: Page) =>
  page.evaluate(async () => {
    while (!window.cutup.playing.heard) await new Promise((resolve) => setTimeout(resolve, 10));
    const all = window.cutup.playing.mix?.left ?? new Float32Array(1);
    return Math.sqrt(all.reduce((sum, one) => sum + one * one, 0) / all.length);
  });
/** A browser that has never seen any of it. */
async function elsewhere(browser: Browser, baseURL: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL })).newPage();
  await page.goto('/');
  await ready(page);
  return page;
}

test('after a reload all of it is there, and goes on', async ({ page }) => {
  await add(page, 'smoke/clips/thirty.mp4', picture('a.svg', LEAVES), 'smoke/clips/heard.webm');
  await expect(length(page)).toHaveText('0:00.0 of 0:06.5');
  await page.locator('.join').first().click();
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('button', { name: 'Pick another' }).click();
  await page.getByRole('button', { name: 'Ink' }).click();
  await kept(page);
  const before = await project(page);
  const drawn = await drawnAt(page, 20, 70, 100, 190);
  const loud = await loudness(page);
  expect(loud).toBeGreaterThan(0.005);
  await again(page);
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('#status')).toHaveText('');
  expect(await project(page)).toEqual(before);
  for (const [i, one] of (await drawnAt(page, 20, 70, 100, 190)).entries())
    expect(apart(one, drawn[i]!).most, `${i}`).toBeLessThanOrEqual(1);
  expect(await loudness(page)).toBeCloseTo(loud, 5);
  // Nothing that is added now is taken for what was there.
  await add(page, picture('b.svg', BRICKS));
  await expect(page.locator('#bin li')).toHaveCount(4);
  await kept(page);
  await again(page);
  expect((await mediaOf(page)).map(({ name }) => name)).toEqual(['thirty.mp4', 'a.svg', 'heard.webm', 'b.svg']);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('no more than a second is lost where the page just goes, in the middle of a drag as well', async ({ page }) => {
  await add(page, picture('a.svg', LEAVES), picture('b.svg', BRICKS));
  await expect(length(page)).toHaveText('0:00.0 of 0:07.0');
  await kept(page);
  // One change after another, never a moment's rest, and no word that the page is going.
  await page.evaluate(async () => {
    const drag = window.cutup.editor.drag();
    const start = performance.now();
    for (let i = 1; performance.now() - start < 1500; i++) {
      drag.to((from) => ({ ...from, frame: i % 2 ? 'tall' : 'square', made: 5000 + i }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  });
  const made = await page.evaluate(async () => {
    const asked = indexedDB.open('cutup');
    const database = await new Promise<IDBDatabase>((resolve) => (asked.onsuccess = () => resolve(asked.result)));
    const all = database.transaction('projects').objectStore('projects').getAll();
    await new Promise((resolve) => (all.onsuccess = resolve));
    return [(all.result as { project: { made: number } }[])[0]!.project.made, window.cutup.project().made];
  });
  expect(made[0]).toBeGreaterThan(5010);
  expect(made[1]! - made[0]!).toBeLessThan(50);
  // And what was changed right before the page is closed in the usual way is not lost at all.
  await page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, frame: 'wide', made: 9000 })));
  await again(page);
  expect((await project(page)).made).toBe(9000);
});

test('projects are listed, opened, named, copied and deleted, by the keyboard as well', async ({ page, context }) => {
  await add(page, picture('leaves.svg', LEAVES));
  await expect(length(page)).toHaveText('0:00.0 of 0:04.0');
  await call(page, 'One');
  await expect(page).toHaveTitle('One - Cutup');
  // Its video goes by its name too.
  const video = page.waitForEvent('download');
  await save(page);
  expect((await video).suggestedFilename()).toBe('One.mp4');
  await page.getByRole('button', { name: 'Projects' }).click();
  await dialog(page).getByRole('button', { name: 'New project' }).click();
  await expect(page.getByRole('heading', { name: 'Make a video' })).toBeVisible();
  await ready(page);
  await expect(dialog(page)).toBeHidden();
  // The same ids, and other files.
  await add(page, picture('bricks.svg', BRICKS), picture('leaves.svg', LEAVES));
  await expect(length(page)).toHaveText('0:00.0 of 0:07.0');
  await kept(page);

  await page.getByRole('button', { name: 'Projects' }).focus();
  await page.keyboard.press('Enter');
  const rows = dialog(page).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Open now, 0:07.0');
  await expect(rows.first().getByLabel('Name')).toHaveAttribute('placeholder', 'bricks');
  await expect(dialog(page)).toContainText(/take \d+ MB\. There is room for/);
  await dialog(page).getByRole('button', { name: 'Copy One' }).press('Enter');
  await expect(rows).toHaveCount(3);
  await dialog(page).getByRole('button', { name: 'Delete One', exact: true }).press('Enter');
  await expect(dialog(page).getByRole('button', { name: 'Keep One' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(3);
  await dialog(page).getByRole('button', { name: 'Delete One', exact: true }).press('Enter');
  await dialog(page).getByRole('button', { name: 'Delete One for good' }).press('Enter');
  await expect(rows).toHaveCount(2);

  // The copy has its files still, though the one they came with is gone.
  await dialog(page).getByRole('button', { name: 'Open One copy' }).press('Enter');
  await expect(page).toHaveTitle('One copy - Cutup');
  await ready(page);
  await expect(length(page)).toHaveText('0:00.0 of 0:04.0');
  await expect(page.locator('#status')).toHaveText('');
  const [got] = await drawnAt(page, 5);
  expect(got!.data[(got!.width * 5 + 5) * 4 + 1]).toBeGreaterThan(100);

  // Another tab is asked which, and cannot have the one that is open here.
  const other = await context.newPage();
  await other.goto('/');
  await expect(dialog(other)).toBeVisible();
  await dialog(other).getByRole('button', { name: 'Open One copy' }).click();
  await expect(dialog(other).getByRole('status')).toHaveText('One copy is open in another tab.');
  await dialog(other).getByRole('button', { name: 'Open bricks' }).click();
  await expect(length(other)).toHaveText('0:00.0 of 0:07.0');
  await other.close();

  // The one that is open is deleted, and there is a new one in its place.
  await page.getByRole('button', { name: 'Projects' }).click();
  await dialog(page).getByRole('button', { name: 'Delete One copy' }).click();
  await dialog(page).getByRole('button', { name: 'Delete One copy for good' }).click();
  await expect(page).toHaveTitle('Cutup');
  await ready(page);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(rows).toHaveCount(1);
});

test('files that nobody names are let go of, and no other', async ({ page }) => {
  const there = () =>
    page.evaluate(async () => {
      const all = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
      let count = 0;
      for await (const one of (all as unknown as { values(): AsyncIterable<FileSystemFileHandle> }).values()) {
        // But for the pictures of projects, which come in their own time and are JPEGs, as none of these is.
        const [first] = new Uint8Array(await (await one.getFile()).slice(0, 1).arrayBuffer());
        if (first !== 0xff) count++;
      }
      return count;
    });
  await add(page, picture('a.svg', LEAVES), picture('b.svg', BRICKS));
  await expect(page.locator('#bin li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove a.svg' }).click();
  await kept(page);
  // It can still come back.
  expect(await there()).toBe(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await kept(page);
  await again(page);
  await expect(page.locator('#status')).toHaveText('');
  expect(await there()).toBe(2);
  await page.getByRole('button', { name: 'Remove a.svg' }).click();
  await kept(page);
  await page.goto('about:blank');
  await page.goto('/');
  await ready(page);
  expect(await there()).toBe(1);
});

test('exported and opened in a fresh browser, it gives the same frames', async ({ page, browser, baseURL }) => {
  const [thirty, leaves] = (await open(page, 'thirty.mp4', LEAVES)) as [string, string];
  const ink = { transition: { id: 'InkBleed', settings: {} } };
  await lay(page, [item('n101', 0, 30, video(thirty, 1000, 150)), item('n102', 20, 30, { kind: 'image', media: leaves }, ink)]); // prettier-ignore
  await call(page, 'Garden: the "first"');
  const before = await project(page);
  const drawn = await drawnAt(page, 3, 25, 40);
  await page.getByRole('button', { name: 'Projects' }).click();
  const file = await exported(page, 'Garden: the "first"');
  expect(file.name).toBe('Garden- the -first-.cutup');
  await expect(dialog(page).getByRole('status')).toHaveText('Backed up as Garden- the -first-.cutup.');

  const other = await elsewhere(browser, baseURL!);
  await other.getByRole('button', { name: 'Projects' }).click();
  await other.getByLabel('Open a file').setInputFiles({ name: 'any.cutup', mimeType: '', buffer: readFileSync(file.path) }); // prettier-ignore
  await expect(other).toHaveTitle('Garden: the "first" - Cutup');
  await ready(other);
  expect(await project(other)).toEqual(before);
  for (const [i, one] of (await drawnAt(other, 3, 25, 40)).entries())
    expect(apart(one, drawn[i]!).most, `${i}`).toBeLessThanOrEqual(1);
  await other.context().close();
});

test('a file with a damaged part names it, and the rest opens; one that is no project is refused', async ({
  page,
  browser,
  baseURL,
}) => {
  await open(page, svg('<rect width="320" height="180" fill="#123456"/>'), BRICKS);
  await call(page, 'Two');
  await page.getByRole('button', { name: 'Projects' }).click();
  const bytes = readFileSync((await exported(page, 'Two')).path);
  bytes[bytes.indexOf('#123456') + 3]! ^= 1;

  const other = await elsewhere(browser, baseURL!);
  const status = dialog(other).getByRole('status');
  // By adding it as any other file is.
  const bring = (buffer: Buffer) => other.getByLabel('Add files').setInputFiles({ name: 'two.cutup', mimeType: '', buffer }); // prettier-ignore
  await bring(bytes.subarray(0, 300));
  await expect(status).toHaveText('It is not a Cutup project, or part of it is missing.');
  await dialog(other).getByRole('button', { name: 'Close' }).click();
  await bring(bytes);
  await expect(other).toHaveTitle('Two - Cutup');
  await ready(other);
  await expect(other.locator('#status')).toHaveText(
    'picture.svg is not here, and is left out. Add it again to have it back.',
  );
  await expect(other.locator('#bin li')).toHaveCount(2);
  await other.context().close();
});

test('where there is no room it is said, and nothing that was kept is lost', async ({ page, context }) => {
  await add(page, picture('a.svg', LEAVES));
  await kept(page);
  await expect(page.locator('#trouble')).toHaveText('');
  const devtools = await context.newCDPSession(page);
  const origin = new URL(page.url()).origin;
  const { usage } = await devtools.send('Storage.getUsageAndQuota', { origin });
  await devtools.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: usage + 2000 });
  await add(page, 'smoke/clips/thirty.mp4');
  await expect(page.locator('#trouble')).toContainText('thirty.mp4 could not be kept');
  await expect(length(page)).toHaveText('0:00.0 of 0:06.0');
  // It is asked about before it goes.
  const asked = page.waitForEvent('dialog');
  void page.reload().catch(() => {});
  await (await asked).dismiss();
  await page.getByRole('button', { name: 'Projects' }).click();
  await dialog(page).getByRole('button', { name: 'New project' }).click();
  await expect(dialog(page).getByRole('status')).toContainText('could not all be kept');
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Remove thirty.mp4' }).click();
  await expect(page.locator('#trouble')).toHaveText('');
});

test('a browser that keeps nothing says so, and still edits, exports and opens', async ({ page, browser, baseURL }) => {
  await open(page, LEAVES);
  await call(page, 'Three');
  await page.getByRole('button', { name: 'Projects' }).click();
  const { path } = await exported(page, 'Three');
  const other = await (await browser.newContext({ baseURL: baseURL! })).newPage();
  await other.addInitScript(() => {
    StorageManager.prototype.getDirectory = () => Promise.reject(new DOMException('No.', 'SecurityError'));
  });
  await other.goto('/');
  await ready(other);
  await expect(other.locator('#trouble')).toHaveText('');
  await add(other, { name: 'three.cutup', mimeType: '', buffer: readFileSync(path) });
  await expect(other).toHaveTitle('Three - Cutup');
  await expect(other.locator('#bin li')).toHaveCount(1);
  await expect(other.locator('#trouble')).toContainText('This browser keeps nothing for this page');
  await other.getByRole('button', { name: 'Projects' }).click();
  expect((await exported(other, 'Three')).name).toBe('Three.cutup');
  await other.context().close();
});

test('one from a newer version is listed, and is neither opened nor written over', async ({ page }) => {
  await add(page, picture('a.svg', LEAVES));
  await call(page, 'Later');
  const change = (version: number) =>
    page.evaluate(async (version) => {
      const asked = indexedDB.open('cutup');
      const database = await new Promise<IDBDatabase>((resolve) => (asked.onsuccess = () => resolve(asked.result)));
      const all = database.transaction('projects', 'readwrite').objectStore('projects');
      const got = all.getAll();
      await new Promise((resolve) => (got.onsuccess = resolve));
      const [one] = got.result as { project: object }[];
      const put = all.put({ ...one, project: { ...one!.project, version } });
      await new Promise((resolve) => (put.onsuccess = resolve));
    }, version);
  await change(2);
  await again(page);
  await expect(dialog(page).getByRole('listitem')).toContainText('Made by a newer version of Cutup');
  await expect(dialog(page).getByRole('button', { name: 'Open Later' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await add(page, picture('b.svg', BRICKS));
  await kept(page);
  await change(2);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(2);
  // Nobody has it open, this tab least of all, so it can be deleted.
  await dialog(page).getByRole('button', { name: 'Delete Later' }).click();
  await dialog(page).getByRole('button', { name: 'Delete Later for good' }).click();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(1);
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`the list fits, and is reached by a finger, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await add(page, picture('A walk by the river in the last week of the year.svg', LEAVES));
    await expect(page.locator('#bin li')).toHaveCount(1);
    await call(page, 'The river');
    await page.getByRole('button', { name: 'Projects' }).click();
    for (const name of ['Copy The river', 'Copy The river copy'])
      await dialog(page).getByRole('button', { name, exact: true }).click();
    await expect(dialog(page).getByRole('listitem')).toHaveCount(3);
    await dialog(page).getByRole('button', { name: 'Delete The river copy', exact: true }).click();
    const least = width < 900 ? 44 : 24;
    const small = await page.evaluate((least) => {
      const dialog = document.getElementById('kept')!;
      const wide = [document.documentElement, dialog, document.getElementById('all')!].filter((one) => one.scrollWidth > one.clientWidth); // prettier-ignore
      const all = [...dialog.querySelectorAll<HTMLElement>('button, .button, input:not([type="file"])')];
      return [...wide, ...all.filter((one) => one.offsetHeight < least || one.offsetWidth < least)].map((one) => one.outerHTML.slice(0, 90)); // prettier-ignore
    }, least);
    expect(small).toEqual([]);
    if (process.env.SHOTS) {
      writeFileSync(`${process.env.SHOTS}/kept-${width}.png`, await page.screenshot());
      await dialog(page).getByRole('button', { name: 'Close' }).click();
      writeFileSync(`${process.env.SHOTS}/page-kept-${width}.png`, await page.screenshot());
    }
  });

test('a file that is gone comes back to its place when it is added again, and only that one', async ({ page }) => {
  await add(page, 'smoke/clips/heard.mp4');
  await expect.poll(async () => (await mediaOf(page)).length).toBe(1);
  await page.evaluate(() => {
    const { media, layers } = window.cutup.project();
    const what = { kind: 'sound', media: media[0]!.id, from: 0, speed: 100 };
    const heard = { id: 'n500', at: 0, lasts: 20, what, place: {}, opacity: 1, volume: 1, effects: [] };
    return window.cutup.load({ version: 1, frame: 'wide', made: 999, media, layers: layers.map((one) => ({ ...one, items: one.kind === 'sound' ? [heard] : [] })) }); // prettier-ignore
  });
  expect(await loudness(page)).toBeGreaterThan(0.005);
  const before = await project(page);
  await kept(page);
  await page.evaluate(async () => {
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
    for await (const key of (all as unknown as { keys(): AsyncIterable<string> }).keys()) await all.removeEntry(key);
  });
  await again(page);
  const status = page.locator('#status');
  await expect(status).toHaveText('heard.mp4 is not here, and is left out. Add it again to have it back.');
  expect(await loudness(page)).toBe(0);
  const other = { name: 'heard.mp4', mimeType: 'video/mp4', buffer: readFileSync('smoke/clips/larger.mp4') };
  await add(page, other);
  await expect(status).toHaveText('heard.mp4 is not the one that is missing. Give it another name to add it.');
  await add(page, 'smoke/clips/heard.mp4');
  await expect(status).toBeEmpty();
  await expect.poll(() => loudness(page)).toBeGreaterThan(0.005);
  expect(await project(page)).toEqual(before);
  // And it is kept again.
  await kept(page);
  await again(page);
  await expect(status).toBeEmpty();
  expect(await loudness(page)).toBeGreaterThan(0.005);
});

/** As another version of this left them: two projects, each with its files in the database beside it. */
async function leaveBeside(page: Page, version: number): Promise<void> {
  const text = readFileSync('smoke/clips/thirty.mp4').toString('base64');
  // A page of the same place that has nothing of ours open.
  await page.goto('/licences.txt');
  await page.evaluate(
    async ([text, version]) => {
      // Or this tab would go on with what it had open.
      sessionStorage.clear();
      const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
      await new Promise((done) => (indexedDB.deleteDatabase('cutup').onsuccess = done));
      const asked = indexedDB.open('cutup', version);
      asked.onupgradeneeded = () => {
        asked.result.createObjectStore('projects', { keyPath: 'id' });
        asked.result.createObjectStore('files');
      };
      await new Promise((done) => (asked.onsuccess = done));
      const work = asked.result.transaction(['projects', 'files'], 'readwrite');
      ['One', 'Two'].forEach((name, i) => {
        const items = [{ id: 'n3', at: 0, lasts: 30, what: { kind: 'video', media: 'n1', from: 0, speed: 100 } }];
        const media = [{ id: 'n1', kind: 'video', name: 'thirty.mp4', lasts: 6000, width: 160, height: 96, heard: false }]; // prettier-ignore
        const project = { version: 1, name, frame: 'wide', made: 3, media, layers: [{ id: 'n2', kind: 'picture', items }] }; // prettier-ignore
        work.objectStore('projects').put({ id: name, name, length: 30, changed: 9 - i, project });
        work.objectStore('files').put(new File([bytes], 'thirty.mp4', { type: 'video/mp4' }), [name, 'n1']);
      });
      await new Promise((done) => (work.oncomplete = done));
      asked.result.close();
    },
    [text, version] as const,
  );
}
/** Whose files are still in the database. */
const beside = (page: Page) =>
  page.evaluate(async () => {
    const asked = indexedDB.open('cutup');
    await new Promise((done) => (asked.onsuccess = done));
    const keys = asked.result.transaction('files').objectStore('files').getAllKeys();
    await new Promise((done) => (keys.onsuccess = done));
    asked.result.close();
    return keys.result.map((key) => (key as string[])[0]);
  });
/** Presses this, and waits for the page to be loaded again with what it opens. */
const opened = async (page: Page, name: string) => {
  await Promise.all([page.waitForEvent('load'), dialog(page).getByRole('button', { name }).click()]);
  await page.waitForFunction(() => 'cutup' in window && window.cutup.project().media.length > 0);
};
const shows = async (page: Page, frame: number) => {
  await page.evaluate((frame) => window.cutup.go(frame), frame);
  await expect.poll(async () => (await numbers(page, WHOLE)).numbers).toEqual([frame]);
};

for (const version of [1, 2])
  test(`what another version kept is listed, copied, opened and deleted, from a database of version ${version}`, async ({
    page,
  }) => {
    await leaveBeside(page, version);
    await page.goto('/');
    await ready(page);
    await expect(dialog(page).locator('#all .name')).toHaveText(['One', 'Two']);
    expect(await beside(page)).toEqual(['One', 'Two']);

    await opened(page, 'Open One');
    await shows(page, 12);
    await expect(page.locator('#status')).toBeEmpty();
    expect(await beside(page)).toEqual(['Two']);
    // It goes on being kept, with its file.
    await call(page, 'One again');
    await again(page);
    await shows(page, 7);

    await page.getByRole('button', { name: 'Projects' }).click();
    await dialog(page).getByRole('button', { name: 'Copy Two' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Open Two copy' })).toBeVisible();
    expect(await beside(page)).toEqual([]);
    await dialog(page).getByRole('button', { name: 'Delete Two', exact: true }).click();
    await dialog(page).getByRole('button', { name: 'Delete Two for good' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Open Two', exact: true })).toHaveCount(0);
    await opened(page, 'Open Two copy');
    await shows(page, 21);
  });

test('one that another version kept stays as it was where there is no room for it, and goes whole if it is deleted', async ({
  page,
}) => {
  await leaveBeside(page, 1);
  await page.goto('/');
  await ready(page);
  await page.evaluate(() => sessionStorage.setItem('full', 'yes'));
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const usual = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = function (...all) {
      if (sessionStorage.getItem('full')) throw new DOMException('Full.', 'QuotaExceededError');
      return usual.apply(this, all);
    };
  });
  await dialog(page).getByRole('button', { name: 'Open One' }).click();
  await expect(page.locator('#kept-said')).toContainText('could not be opened');
  // It is said on the page that was loaded again, before all of that is there to be asked.
  await ready(page);
  expect((await project(page)).media).toEqual([]);
  expect(await beside(page)).toEqual(['One', 'Two']);
  await dialog(page).getByRole('button', { name: 'Delete Two' }).click();
  await dialog(page).getByRole('button', { name: 'Delete Two for good' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Open Two' })).toHaveCount(0);
  await expect.poll(() => beside(page)).toEqual(['One']);
  // Once there is room, it is all there.
  await page.evaluate(() => sessionStorage.removeItem('full'));
  await opened(page, 'Open One');
  await shows(page, 12);
});

test('it is said at the top that it is kept, and a backup of it is made there', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const sign = page.locator('#is-saved');
  await page.goto('./');
  await page.waitForFunction(() => 'cutup' in window);
  // There is nothing yet that could be lost.
  await expect(sign).toBeHidden();
  await add(page, picture('a.svg', LEAVES));
  await expect(sign).toHaveText('Saved on this device');
  await page.reload();
  await expect(sign).toHaveText('Saved on this device');
  await sign.click();
  const box = page.getByRole('dialog', { name: 'Your project' });
  await expect(box).toContainText(/The last change was at \d/);
  const made = page.waitForEvent('download');
  await box.getByRole('button', { name: 'Download a backup' }).click();
  expect((await made).suggestedFilename()).toBe('a.cutup');
  await expect(box.getByRole('status')).toHaveText('Backed up as a.cutup.');
  await box.getByRole('button', { name: 'All projects' }).click();
  await expect(dialog(page)).toBeVisible();
});

test('it is said at the top that it could not be kept', async ({ page }) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('No room', 'QuotaExceededError');
    };
  });
  await page.goto('./');
  await page.waitForFunction(() => 'cutup' in window);
  await add(page, picture('a.svg', LEAVES));
  await expect(page.locator('#is-saved')).toHaveText('Not saved');
  await page.locator('#is-saved').click();
  await expect(page.locator('#saved-about')).toContainText('Download a backup.');
});
