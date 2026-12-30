/** Finding one's way: which pack a project goes by, the picture it is known by, and the address it has. */
import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Packed } from '../src/core/pack';
import { writePackFile } from '../src/page/bundle';
import { BRICKS, expect, item, lay, LEAVES, mediaOf, open, test } from './app';

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const guide = async (name = 'Field guide') => {
  const pack: Packed = {
    from: { id: 'guide', name, made: 1, files: {} },
    colours: { paper: '#ff0000', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
    ...{ fonts: {}, always: {}, media: [] },
  };
  const file = await writePackFile(pack, () => undefined);
  return { name: 'guide.cutuppack', mimeType: '', buffer: Buffer.from(await file.arrayBuffer()) };
};
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Projects' });
const said = (page: Page) => dialog(page).getByRole('status');
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
const kept = (page: Page) => page.evaluate(() => window.cutup.keeping.flush());
const add = (page: Page, one: { name: string; mimeType: string; buffer: Buffer }) => page.getByLabel('Add files').setInputFiles(one); // prettier-ignore
const bin = (page: Page) => page.locator('#bin li');
const list = (page: Page) => page.getByRole('button', { name: 'Projects' }).click();
const shut = (page: Page) => dialog(page).getByRole('button', { name: 'Close' }).click();
const row = (page: Page, i: number) => dialog(page).getByRole('listitem').nth(i);
const wearing = (page: Page) => page.locator('#wearing');
/** Begins another by the list, and waits until it is there. */
const another = async (page: Page) => {
  await list(page);
  await Promise.all([page.waitForEvent('load'), dialog(page).getByRole('button', { name: 'New project' }).click()]);
  await ready(page);
};
/** How large the picture of a row is, and the colour in its middle. */
const pictured = (page: Page, i: number) =>
  row(page, i).locator('.face').evaluate(async (box) => {
    const image = box.querySelector('img');
    if (!image) return undefined;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const context = new OffscreenCanvas(width, height).getContext('2d')!;
    context.drawImage(image, 0, 0);
    const main = [...context.getImageData(width * 0.5, height * 0.1, 1, 1).data].slice(0, 3);
    return { width, height, most: ['red', 'green', 'blue'][main.indexOf(Math.max(...main))] };
  }); // prettier-ignore
/** What is kept of all of them, as far as pictures go, and how many files there are. */
const inside = (page: Page) =>
  page.evaluate(async () => {
    const asked = indexedDB.open('cutup');
    await new Promise((done) => (asked.onsuccess = done));
    const all = asked.result.transaction('projects').objectStore('projects').getAll();
    await new Promise((done) => (all.onsuccess = done));
    asked.result.close();
    const files = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
    const names: string[] = [];
    for await (const name of (files as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
    const its = all.result as { changed: number; picture?: { key: string } }[];
    return its.map(({ changed, picture }) => ({ changed, key: picture?.key, there: names.includes(picture?.key ?? ''), files: names.length })); // prettier-ignore
  });

test('the pack of a project is said at the top and in the list, and is changed from there', async ({ page }) => {
  await expect(wearing(page)).toHaveAccessibleName('No pack');
  await wearing(page).press('Enter');
  const packs = page.getByRole('dialog', { name: 'Packs' });
  await packs.getByLabel('Open a pack file').setInputFiles(await guide());
  await expect(packs).toBeHidden();
  await expect(wearing(page)).toHaveAccessibleName('Pack: Field guide');
  await expect(wearing(page).locator('i').first()).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  await expect(wearing(page).locator('i')).toHaveCount(5);
  await add(page, picture('leaves.svg', LEAVES));
  await expect(page.locator('#called')).toHaveAttribute('placeholder', 'leaves');
  await kept(page);
  // The next begins with the same one, which is no step to go back on, and is taken off as ever.
  await another(page);
  await expect(wearing(page)).toHaveAccessibleName('Pack: Field guide');
  await expect(page.locator('#called')).toHaveAttribute('placeholder', 'Untitled');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await wearing(page).click();
  await packs.getByRole('button', { name: 'Take off Field guide' }).click();
  await packs.getByRole('button', { name: 'Close' }).click();
  await expect(wearing(page)).toHaveAccessibleName('No pack');
  await add(page, picture('bricks.svg', BRICKS));
  await expect(bin(page)).toHaveCount(1);
  await list(page);
  await dialog(page).getByLabel('Name').fill('Walls');
  await expect(page.locator('#called')).toHaveAttribute('placeholder', 'Walls');
  await expect(row(page, 0).locator('.worn')).toHaveText('No pack');
  await expect(row(page, 1).locator('.worn')).toHaveText('Pack: Field guide');
  await shut(page);
  // As it is taken off and put back, too.
  await wearing(page).click();
  await packs.getByRole('button', { name: 'Use Field guide' }).click();
  await expect(wearing(page)).toHaveAccessibleName('Pack: Field guide');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(wearing(page)).toHaveAccessibleName('No pack');
});

test('a project is known by a picture of its first shot, which changes with that and with nothing else', async ({
  page,
}) => {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  const card = { kind: 'title', text: 'A title', style: 'title' } as const;
  const shot = (media: string) => item('n102', 30, 30, { kind: 'image', media });
  await lay(page, [item('n101', 0, 30, card), shot(leaves)]);
  await list(page);
  await expect.poll(() => pictured(page, 0)).toEqual({ width: 160, height: 90, most: 'green' });
  await shut(page);
  await kept(page);
  const [first] = await inside(page);
  expect(first!.there).toBe(true);

  // To open it again is no change, and there is nothing to make.
  await page.reload();
  await ready(page);
  await page.waitForTimeout(2500);
  expect(await inside(page)).toEqual([first]);

  // By itself, a moment after it was changed.
  await lay(page, [item('n101', 0, 30, card), shot(bricks)]);
  await page.getByLabel('Shape of the video').selectOption('tall');
  await expect.poll(async () => (await inside(page))[0]!.key, { timeout: 10_000 }).not.toBe(first!.key);
  await list(page);
  await expect.poll(() => pictured(page, 0)).toMatchObject({ width: 160, height: 284 });
  // A copy has the same one, and the first can go without it.
  await dialog(page).getByRole('button', { name: /^Copy/ }).click();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(2);
  await dialog(page).getByRole('button', { name: /^Delete/ }).first().click(); // prettier-ignore
  await dialog(page).getByRole('button', { name: /for good$/ }).click(); // prettier-ignore
  await expect(page).toHaveURL(/\/$/);
  await ready(page);
  await list(page);
  await expect(dialog(page).getByRole('listitem')).toHaveCount(1);
  await expect.poll(() => pictured(page, 0)).toMatchObject({ height: 284 });
  // The picture before it is let go of as the first tab opens, and the two files and this one stay.
  await page.goto('about:blank');
  await page.goto('/');
  await ready(page);
  expect(await inside(page)).toMatchObject([{ there: true, files: 3 }]);
});

test('no picture is made as it plays, nor without a file that is in it', async ({ page }) => {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  const shot = (media: string) => [item('n101', 0, 300, { kind: 'image', media })];
  await lay(page, shot(leaves));
  await expect.poll(async () => (await inside(page))[0]?.key, { timeout: 10_000 }).toBeTruthy();
  const [first] = await inside(page);
  // It is changed while it plays, and for longer than would be waited for otherwise.
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.evaluate((to) => window.cutup.editor.edit((from) => ({ ...from, layers: from.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, what: { kind: 'image' as const, media: to } })) })) })), bricks); // prettier-ignore
  await page.waitForTimeout(3000);
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  expect((await inside(page))[0]!.key).toBe(first!.key);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect.poll(async () => (await inside(page))[0]!.key, { timeout: 10_000 }).not.toBe(first!.key);
  const [second] = await inside(page);

  // All of its files go but the picture. What it is known by is not to go with them.
  await page.evaluate(async (key) => {
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
    for await (const name of (all as unknown as { keys(): AsyncIterable<string> }).keys()) if (name !== key) await all.removeEntry(name); // prettier-ignore
  }, second!.key);
  await page.reload();
  await ready(page);
  await expect(page.locator('#status')).toContainText('is not here');
  await page.getByLabel('Shape of the video').selectOption('tall');
  await page.waitForTimeout(3000);
  expect((await inside(page))[0]).toMatchObject({ key: second!.key, there: true });
});

test('one with a video is pictured, and one with nothing to see is not', async ({ page }) => {
  await open(page, 'sound.mp4');
  await kept(page);
  await list(page);
  await expect(row(page, 0)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await pictured(page, 0)).toBeUndefined();
  await shut(page);
  // One by the decoder, and one that only a player can read.
  for (const name of ['thirty.mp4', 'thirty.webm']) {
    const [media] = await open(page, name);
    await lay(page, [item('n101', 0, 30, { kind: 'video', media: media!, from: 3000, speed: 100 })]);
    await list(page);
    // Its bars are light and dark, and the frame has black beside it.
    await expect
      .poll(() =>
        row(page, 0)
          .locator('.face img')
          .evaluate(async (image: HTMLImageElement) => {
            await image.decode();
            const context = new OffscreenCanvas(160, 90).getContext('2d')!;
            context.drawImage(image, 0, 0);
            const { data } = context.getImageData(0, 15, 160, 1);
            return data.filter((one, i) => i % 4 === 0 && one > 120).length > 10;
          })
          .catch(() => false),
      ) // prettier-ignore
      .toBe(true);
    await shut(page);
    await lay(page, []);
    await list(page);
    await expect.poll(() => pictured(page, 0)).toBeUndefined();
    await shut(page);
  }
});

test('a project has an address, by which it is opened again, gone back to, and found to be gone', async ({
  page,
  context,
}) => {
  // One with nothing in it has none, as it would lead nowhere.
  expect(new URL(page.url()).hash).toBe('');
  await add(page, picture('leaves.svg', LEAVES));
  await expect(page).toHaveURL(/#project=[\w-]{36}$/);
  const first = page.url();
  await kept(page);

  // A copy of it in a second tab is told that it is open.
  const other = await context.newPage();
  await other.goto(first);
  await expect(said(other)).toHaveText('That project is open in another tab.');
  await ready(other);
  expect(new URL(other.url()).hash).toBe('');
  expect(await mediaOf(other)).toEqual([]);

  await another(page);
  expect(new URL(page.url()).hash).toBe('');
  await add(page, picture('bricks.svg', BRICKS));
  await expect(page).toHaveURL(/#project=/);
  const second = page.url();
  expect(second).not.toBe(first);
  await page.reload();
  await ready(page);
  expect(page.url()).toBe(second);
  await expect(bin(page)).toContainText('bricks.svg');

  // Now that nobody has it, it opens where it was asked for, as in any tab.
  await other.goto('about:blank');
  await other.goto(first);
  await ready(other);
  await expect(dialog(other)).toBeHidden();
  await expect(bin(other)).toContainText('leaves.svg');
  expect(other.url()).toBe(first);

  // Typed into a page that is there already: one that another has, one that is not here, and none at all.
  const type = (hash: string) => page.evaluate((hash) => void (location.hash = hash), hash);
  await type(new URL(first).hash);
  await expect(said(page)).toHaveText('leaves is open in another tab.');
  expect(page.url()).toBe(second);
  await type('#project=nobody');
  await expect(said(page)).toHaveText('That project is not in this browser. It was deleted, or it is in another one.');
  expect(page.url()).toBe(second);
  await shut(page);
  await type('#project=%');
  await expect.poll(() => page.url()).toBe(second);
  await expect(dialog(page)).toBeHidden();
  await expect(bin(page)).toContainText('bricks.svg');

  // Back to the one before, once it is free, and on again.
  await other.close();
  await list(page);
  await Promise.all([page.waitForEvent('load'), dialog(page).getByRole('button', { name: 'Open leaves' }).click()]);
  await ready(page);
  expect(page.url()).toBe(first);
  await page.goBack();
  await expect(bin(page)).toContainText('bricks.svg');
  expect(page.url()).toBe(second);
  await page.goForward();
  await expect(bin(page)).toContainText('leaves.svg');
  expect(page.url()).toBe(first);

  // One that was deleted, by its address in a tab of its own.
  await ready(page);
  await list(page);
  await dialog(page).getByRole('button', { name: 'Delete bricks' }).click();
  await dialog(page).getByRole('button', { name: 'Delete bricks for good' }).click();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(1);
  const late = await context.newPage();
  await late.goto(second);
  await expect(said(late)).toContainText('That project is not in this browser.');
  await expect(dialog(late).getByRole('listitem')).toHaveCount(1);
  expect(new URL(late.url()).hash).toBe('');
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [900, 700, 'dark'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`the longest names fit at the top and in the list, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await add(page, await guide('The field guide to everything that grows beside a wall, and what to do about it'));
    await expect(wearing(page)).toContainText('The field guide');
    await add(page, picture('A walk by the river in the last week of the year, with the dog.svg', LEAVES));
    await expect(bin(page)).toHaveCount(1);
    // Nothing goes out of the page, nor over what is beside it, and there is something to be read of both.
    const wrong = () =>
      page.evaluate(() => {
        const all = [...document.querySelectorAll('header > *, #open-now > :not(.unseen)')].filter((one) => one.id !== 'open-now').map((one) => ({ id: one.id || one.className, box: one.getBoundingClientRect() })).filter(({ box }) => box.height); // prettier-ignore
        const over = all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.box.right > b.box.left + 0.5 && b.box.right > a.box.left + 0.5 && a.box.bottom > b.box.top + 0.5 && b.box.bottom > a.box.top + 0.5).map((b) => `${a.id} over ${b.id}`)); // prettier-ignore
        const narrow = all.filter(({ id, box }) => /called|wearing/.test(id) && box.width < 60).map(({ id, box }) => `${id} ${box.width}`); // prettier-ignore
        const out = all.filter(({ box }) => box.right > innerWidth || box.left < 0).map(({ id }) => `${id} is out`);
        return [...over, ...narrow, ...out, ...(document.documentElement.scrollWidth > innerWidth ? ['wide'] : [])];
      });
    expect(await wrong()).toEqual([]);
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/top-${width}.png`, await page.screenshot());
    await list(page);
    await expect.poll(() => pictured(page, 0)).toMatchObject({ most: 'green' });
    expect(await dialog(page).evaluate((one) => one.scrollWidth - one.clientWidth)).toBe(0);
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/list-${width}.png`, await page.screenshot());
  });
