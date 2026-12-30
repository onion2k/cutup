/** Projects: kept by themselves, listed, and out and in as one file. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { BRICKS, expect, go, item, lay, LEAVES, open, project, test, video } from './app';

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const list = (page: Page) => page.getByRole('dialog', { name: 'Projects' });
const rows = (page: Page) => list(page).getByRole('listitem');
const told = (page: Page) => page.locator('#told');
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
/** Once all of it is kept. */
const keeps = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        await window.cutup.keeper.now();
        const { id, behind, words } = window.cutup.keeper;
        return !!id && !behind && words === 'Kept in this browser as you go.';
      }),
    )
    .toBe(true);
/** A small picture of each is made a moment later. */
const pictured = (page: Page) =>
  expect.poll(() => page.evaluate(() => new Promise((resolve) => {
    const asked = indexedDB.open('cutup');
    asked.onsuccess = () => {
      const all = asked.result.transaction('projects').objectStore('projects').getAll();
      all.onsuccess = () => resolve(all.result.every(({ picture }: { picture?: Blob }) => picture));
    };
  }))).toBe(true); // prettier-ignore
const another = async (context: BrowserContext, url: string) => {
  const page = await context.newPage();
  await page.goto(url);
  await ready(page);
  return page;
};
/** What is drawn at these frames, all of it. */
const drawn = async (page: Page, ...frames: number[]) => {
  const all: string[] = [];
  await page.evaluate(() => window.cutup.stage.resize(420));
  for (const frame of frames) {
    await go(page, frame);
    all.push(await page.evaluate(async () => {
      const { data } = await window.cutup.pixels();
      const sum = await crypto.subtle.digest('SHA-256', new Uint8Array(data));
      return [...new Uint8Array(sum)].join();
    })); // prettier-ignore
  }
  return all;
};
/** A video and a picture, with a transition between them and an effect on each. */
async function rich(page: Page) {
  const [thirty, leaves] = (await open(page, 'thirty.mp4', LEAVES)) as [string, string];
  const on = (id: string) => ({ effects: [{ id, settings: {}, strength: 0.8 }] });
  const swirl = { transition: { id: 'Swirl', settings: {} } };
  await lay(page, [item('n101', 0, 40, video(thirty, 500), on('Grain')), item('n102', 25, 40, { kind: 'image', media: leaves }, { ...on('Bend'), ...swirl })]); // prettier-ignore
}

test('a tab that is closed loses nothing older than a second, and it is there again just as it was', async ({
  page,
  context,
}) => {
  await rich(page);
  const frames = await drawn(page, 3, 30, 60);
  await page.getByLabel('Name of the project').fill('Two days');
  await page.waitForTimeout(1000);
  // By then it is there already, and does not wait for the page to be closed, which a browser that crashes never does.
  const named = page.evaluate(() => new Promise((resolve) => {
    const asked = indexedDB.open('cutup');
    asked.onsuccess = () => {
      const all = asked.result.transaction('projects').objectStore('projects').getAll();
      all.onsuccess = () => resolve((all.result as { name: string }[]).map(({ name }) => name));
    };
  })); // prettier-ignore
  expect(await named).toEqual(['Two days']);
  const [was, url] = [await project(page), page.url()];
  expect(url).toContain('?project=');
  await page.close({ runBeforeUnload: false });

  const next = await another(context, url);
  await expect.poll(async () => (await project(next)).media.length).toBe(2);
  expect(await project(next)).toEqual(was);
  expect(await drawn(next, 3, 30, 60)).toEqual(frames);
  await expect(next).toHaveTitle('Two days, Cutup');
  await expect(next.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await expect(next.locator('#status')).toBeEmpty();
});

test('the last change is kept even as the page goes', async ({ page, context }) => {
  await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES)]);
  await keeps(page);
  await pictured(page);
  const url = page.url();
  await page.evaluate(() => {
    window.cutup.editor.edit((from) => ({ ...from, frame: 'square' }));
    location.assign('/licences.txt');
  });
  await page.waitForURL(/licences/);
  await page.close();
  const next = await another(context, url);
  await expect.poll(async () => (await project(next)).frame).toBe('square');
});

test('they are listed as the app opens, the newest first, and each is opened, begun and deleted from there', async ({
  page,
}) => {
  // Nothing was ever made here, so there is nothing to show.
  await expect(list(page)).toBeHidden();
  await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES)]);
  await page.getByLabel('Name of the project').fill('First');
  await keeps(page);
  await pictured(page);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('open now');
  await list(page).getByRole('button', { name: 'New project' }).click();
  await page.waitForURL(/\?new$/);
  await ready(page);
  await expect(list(page)).toBeHidden();
  expect((await project(page)).media).toEqual([]);
  await page.getByLabel('Add files').setInputFiles([picture('b.svg', BRICKS)]);
  await expect.poll(() => page.evaluate(() => window.cutup.keeper.id)).toBeTruthy();
  await keeps(page);
  await pictured(page);

  await page.goto('/');
  await expect(rows(page).getByRole('heading')).toHaveText(['Untitled', 'First']);
  await expect(rows(page).nth(1)).toContainText('4.0 s');
  // A small picture of each, that is really there.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('#kept img')].map(({ naturalHeight }) => naturalHeight))).toEqual([108, 108]); // prettier-ignore
  await page.getByRole('button', { name: 'Open First' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(/project=/);
  await ready(page);
  await expect.poll(async () => (await project(page)).name).toBe('First');
  // To open one is not to change it, so it is no newer.
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(rows(page).getByRole('heading')).toHaveText(['Untitled', 'First']);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Delete Untitled' }).click();
  await expect(told(page)).toContainText('cannot be undone');
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete Untitled' }).click();
  await page.getByRole('button', { name: 'Delete Untitled for good' }).click();
  await expect(rows(page).getByRole('heading')).toHaveText(['First']);
  // Its file has gone with it.
  const files = () => page.evaluate(() => new Promise((resolve) => {
    const asked = indexedDB.open('cutup');
    asked.onsuccess = () => {
      const all = asked.result.transaction('files').objectStore('files').getAllKeys();
      all.onsuccess = () => resolve(all.result.length);
    };
  })); // prettier-ignore
  expect(await files()).toBe(1);
  // The one that is open can go as well, and does not come back.
  await page.getByRole('button', { name: 'Delete First' }).click();
  await page.getByRole('button', { name: 'Delete First for good' }).click();
  await page.waitForURL((url) => !url.search);
  await ready(page);
  await page.waitForTimeout(600);
  await expect(list(page)).toBeHidden();
  expect(await files()).toBe(0);
});

test('one file has all of it, and gives the same frames in a browser that never saw it', async ({ page, browser }) => {
  await rich(page);
  await page.getByLabel('Name of the project').fill('Two/days');
  const frames = await drawn(page, 3, 30, 60);
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const down = await coming;
  expect(down.suggestedFilename()).toBe('Two days.cutup');
  await expect(page.locator('#status')).toHaveText('Exported as Two days.cutup.');
  const buffer = readFileSync(await down.path());

  const fresh = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const next = await another(fresh, '/');
  // As a file among others is dropped, or here.
  await next.getByRole('button', { name: 'Projects' }).click();
  await next.getByLabel('Open a project file').setInputFiles({ name: 'a.cutup', mimeType: '', buffer });
  await next.waitForURL(/project=/);
  await ready(next);
  await expect.poll(async () => (await project(next)).media.length).toBe(2);
  expect(await project(next)).toEqual(await project(page));
  expect(await drawn(next, 3, 30, 60)).toEqual(frames);
  // It is one more in the list there, and can be sent on from it.
  await next.goto('/');
  const again = next.waitForEvent('download');
  await next.getByRole('button', { name: 'Export Two/days' }).click();
  expect(readFileSync(await (await again).path()).equals(buffer)).toBe(true);
  await fresh.close();
});

test('one that is damaged, newer or no project is named, and what can be opened is', async ({ page }) => {
  const bring = async (name: string, buffer: Buffer) => {
    await page.getByLabel('Add files').setInputFiles({ name, mimeType: '', buffer });
    await expect(told(page)).not.toContainText('Opening');
    const words = await told(page).textContent();
    await page.keyboard.press('Escape');
    return words;
  };
  const whole = readFileSync('test/bundles/1.cutup');
  expect(await bring('a.cutup', whole.subarray(0, 900))).toBe('a.cutup could not be opened. It is damaged or cut short, or is not a project.'); // prettier-ignore
  const made = (project: unknown) => page.evaluate(async (text) => {
    // By the app's own writer there is no such thing, so one is made of a single entry.
    const [name, body] = [new TextEncoder().encode('project.json'), new TextEncoder().encode(text)];
    let sum = -1;
    for (const byte of body) for (let i = 0, one = byte; i < 8; i++, one >>= 1) sum = ((sum ^ one) & 1 ? (sum >>> 1) ^ 0xedb88320 : sum >>> 1); // prettier-ignore
    const four = (...all: number[]) => new Uint8Array(new Uint32Array(all).buffer);
    const two = (...all: number[]) => new Uint8Array(new Uint16Array(all).buffer);
    const about = [two(20, 0, 0, 0, 0), four(~sum, body.length, body.length), two(name.length, 0)];
    const local = new Blob([four(0x04034b50), ...about, name, body]);
    const central = new Blob([four(0x02014b50), two(20), ...about, two(0, 0, 0), four(0, 0), name]);
    const end = new Blob([four(0x06054b50), two(0, 0, 1, 1), four(central.size, local.size), two(0)]);
    return [...new Uint8Array(await new Blob([local, central, end]).arrayBuffer())];
  }, JSON.stringify({ project, files: [] })); // prettier-ignore
  expect(await bring('b.cutup', Buffer.from(await made({ version: 2 })))).toBe('b.cutup could not be opened. It was made by a newer version of this.'); // prettier-ignore
  expect(await bring('c.cutup', Buffer.from(await made('no')))).toBe('c.cutup could not be opened. It is not a project.'); // prettier-ignore

  // One byte of a picture is wrong, and a shader is not known here.
  const damaged = Buffer.from(whole);
  damaged[damaged.indexOf('<svg') + 9]! ^= 1;
  await page.getByLabel('Add files').setInputFiles({ name: 'd.cutup', mimeType: '', buffer: damaged });
  await page.waitForURL(/project=/);
  await ready(page);
  await expect(page.locator('#status')).toHaveText('leaves.svg is not here, and is left out. Add it again to have it back.'); // prettier-ignore
  await go(page, 150);
  const middle = () =>
    page.evaluate(async () => {
      const { data, width, height } = await window.cutup.pixels();
      return [...data.slice((Math.floor(height * 0.3) * width + Math.floor(width / 2)) * 4)].slice(0, 3);
    });
  expect((await middle())[0]).toBeGreaterThan(150);
  await go(page, 10);
  expect(await middle()).toEqual([0, 0, 0]);
  // Given another by that name it says so, and the right one is put back in its place.
  await page.getByLabel('Add files').setInputFiles([picture('leaves.svg', BRICKS.replace('width="320"', 'width="300"'))]); // prettier-ignore
  await expect(page.locator('#status')).toContainText('is not the one that is missing');
  await page.getByLabel('Add files').setInputFiles([picture('leaves.svg', LEAVES)]);
  await expect.poll(async () => (await middle())[1]).toBeGreaterThan(100);
  expect((await project(page)).media).toHaveLength(2);
  await keeps(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await project(page)).media.length).toBe(2);
  await expect(page.locator('#status')).toBeEmpty();
});

test('a sound that was cleared away is heard once it is added again', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/heard.mp4');
  await expect.poll(async () => (await project(page)).media.length).toBe(1);
  const loud = () =>
    page.evaluate(async () => {
      while (!window.cutup.playing.heard) await new Promise((resolve) => setTimeout(resolve, 10));
      return Math.max(0, ...(window.cutup.playing.mix?.left ?? []).filter((_, i) => i % 7 === 0));
    });
  await page.evaluate(() => {
    const { media, layers } = window.cutup.project();
    const plain = { place: {}, opacity: 1, volume: 1, effects: [] };
    const what = { kind: 'sound', media: media[0]!.id, from: 0, speed: 100 };
    const heard = { ...plain, id: 'n500', at: 0, lasts: 20, what };
    return window.cutup.load({ version: 1, frame: 'wide', made: 999, media, layers: layers.map((one) => ({ ...one, items: one.kind === 'sound' ? [heard] : [] })) }); // prettier-ignore
  });
  expect(await loud()).toBeGreaterThan(0.02);
  await keeps(page);
  await page.evaluate(() => new Promise((resolve) => {
    const asked = indexedDB.open('cutup');
    asked.onsuccess = () => {
      const at = asked.result.transaction('files', 'readwrite');
      at.objectStore('files').clear();
      at.oncomplete = resolve;
    };
  })); // prettier-ignore
  await page.reload();
  await ready(page);
  await expect(page.locator('#status')).toHaveText('heard.mp4 is not here, and is left out. Add it again to have it back.'); // prettier-ignore
  expect(await loud()).toBe(0);
  await page.getByLabel('Add files').setInputFiles('smoke/clips/heard.mp4');
  await expect(page.locator('#status')).toBeEmpty();
  await expect.poll(loud).toBeGreaterThan(0.02);
});

test('one that is open in another tab is not opened in a second, nor deleted there', async ({ page, context }) => {
  await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES)]);
  await page.getByLabel('Name of the project').fill('Mine');
  await keeps(page);
  const next = await another(context, page.url());
  await expect(told(next)).toHaveText('Mine is open in another tab.');
  await next.getByRole('button', { name: 'Delete Mine' }).click();
  await next.getByRole('button', { name: 'Delete Mine for good' }).click();
  await expect(told(next)).toHaveText('Mine is open in another tab. Close that first.');
  await page.close();
  await next.getByRole('button', { name: 'Open Mine' }).click();
  await expect.poll(async () => (await project(next)).name).toBe('Mine');
});

test('what was undone or is still wanted is not lost by being kept, and what nobody wants is let go of', async ({
  page,
}) => {
  await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES), picture('b.svg', BRICKS)]);
  await expect.poll(async () => (await project(page)).media.length).toBe(2);
  await page.getByRole('button', { name: 'Remove a.svg' }).click();
  await keeps(page);
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await project(page)).media.length).toBe(2);
  await expect(page.locator('#status')).toBeEmpty();
  await page.getByRole('button', { name: 'Remove a.svg' }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await project(page)).media.length).toBe(1);
  const keys = () => page.evaluate(() => new Promise((resolve) => {
    const asked = indexedDB.open('cutup');
    asked.onsuccess = () => {
      const all = asked.result.transaction('files').objectStore('files').getAllKeys();
      all.onsuccess = () => resolve(all.result.length);
    };
  })); // prettier-ignore
  await expect.poll(keys).toBe(1);
});

for (const [what, script, words] of [
  [
    'has no room',
    () => {
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...its: Parameters<typeof put>) {
        if ((window as { full?: boolean }).full !== false) this.transaction.abort();
        return put.apply(this, its);
      };
    },
    'There is no room in this browser',
  ],
  [
    'has room for files alone',
    () => {
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...its: Parameters<typeof put>) {
        if ((window as { full?: boolean }).full !== false && this.name === 'projects') this.transaction.abort();
        return put.apply(this, its);
      };
    },
    'There is no room in this browser to keep the project',
  ],
  [
    'keeps nothing',
    () => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('no', 'SecurityError');
      };
    },
    'This browser keeps nothing',
  ],
] as const)
  // prettier-ignore
  test(`a browser that ${what} is told so, and is not closed by mistake`, async ({ page }) => {
    await page.addInitScript(script);
    await page.goto('/');
    await ready(page);
    await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES)]);
    await expect(page.locator('#keeping')).toContainText(words);
    expect(await page.evaluate(() => window.cutup.keeper.behind)).toBe(true);
    const asks = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const dialog = await asks;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
    // It is all still there, and can be had as a file.
    const coming = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    expect((await coming).suggestedFilename()).toBe('Untitled.cutup');
    if (what === 'keeps nothing') return;
    await page.evaluate(() => {
      (window as { full?: boolean }).full = false;
      window.cutup.keeper.again();
    });
    await keeps(page);
  });

test('one that is kept is read from every shape it was ever kept in, and a newer one is left as it is', async ({
  page,
}) => {
  const kept = JSON.parse(readFileSync('test/shapes/kept/1.json', 'utf8')) as { id: string };
  const put = (all: unknown[]) => page.evaluate((all) => new Promise((resolve) => {
    const asked = indexedDB.open('cutup');
    asked.onsuccess = () => {
      const at = asked.result.transaction('projects', 'readwrite');
      for (const one of all) at.objectStore('projects').put(one);
      at.oncomplete = resolve;
    };
  }), all); // prettier-ignore
  const newer = { id: 'newer001', name: 'Later', length: 1, changed: 5, project: { version: 9, layers: 'odd' } };
  await put([kept, newer, { id: 'odd00001' }, { id: 'bare0001', project: {} }]);
  await page.goto('/');
  await expect(rows(page).getByRole('heading')).toHaveText(['From version 1', 'Later', 'Untitled']);
  await page.getByRole('button', { name: 'Open From version 1' }).click();
  await expect.poll(async () => (await project(page)).layers[1]?.items.length).toBe(3);
  await expect(page.locator('#status')).toContainText('is not here');
  await page.goto('/?project=newer001');
  await expect(told(page)).toHaveText('Later was made by a newer version of this.');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES)]);
  await keeps(page);
  expect(await page.evaluate(() => window.cutup.keeper.id)).not.toBe('newer001');
  await page.goto('/?project=bare0001');
  await expect(told(page)).toHaveText('Untitled is damaged, and cannot be read.');
  await page.goto('/?project=nothing');
  await expect(told(page)).toHaveText('That project is not kept in this browser.');
  if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/kept.png`, await page.screenshot());
});
