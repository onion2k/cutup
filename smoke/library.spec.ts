/** The library: clips kept for any video, found with those of all packs, played, and put in a project. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Packed } from '../src/core/pack';
import type { Media } from '../src/core/project';
import { writePackFile } from '../src/page/bundle';
import { BRICKS, expect, LEAVES, project, svg, test } from './app';

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const film = (name: string) => ({ name, mimeType: 'video/mp4', buffer: readFileSync(`smoke/clips/${name}`) });
const TALL = svg('<rect width="320" height="180" fill="#639"/>', 'width="180" height="320"');
const media = (id: string, kind: Media['kind'], name: string, lasts = 0): Media => ({ id, kind, name, lasts, width: 160, height: 96, heard: false }); // prettier-ignore
const pack = async (id: string, name: string, text: string) => {
  const files: Record<string, Blob> = { n2: new Blob([text], { type: 'image/svg+xml' }), n4: new Blob([readFileSync('smoke/clips/thirty.mp4')], { type: 'video/mp4' }) }; // prettier-ignore
  const its: Packed = {
    ...{ from: { id, name, made: 1, files: {} }, fonts: {}, always: {} },
    colours: { paper: '#f3f3f2', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
    media: [media('n2', 'image', `${id}.svg`), media('n4', 'video', 'sting.mp4', 9000)],
  };
  const file = await writePackFile(its, (one) => files[one]);
  return { name: `${id}.cutuppack`, mimeType: '', buffer: Buffer.from(await file.arrayBuffer()) };
};
type Files = Parameters<ReturnType<Page['getByLabel']>['setInputFiles']>[0];
const add = (page: Page, files: Files) => page.getByLabel('Add files').setInputFiles(files);
const view = (page: Page) => page.locator('#library');
const said = (page: Page) => view(page).getByRole('status');
const status = (page: Page) => page.locator('#status');
const rows = (page: Page) => view(page).getByRole('listitem');
const names = (page: Page) => rows(page).locator('.name');
const box = (page: Page) => view(page).getByRole('textbox', { name: /^Search/ });
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const library = async (page: Page) => {
  await press(page, 'Library');
  await expect(view(page)).toBeVisible();
};
const put = (page: Page, files: Files) => view(page).getByLabel('Put files in the library').setInputFiles(files);
const kept = (page: Page) => page.evaluate(() => window.cutup.keeping.flush());
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
const again = async (page: Page) => {
  await kept(page);
  await page.reload();
  await ready(page);
};
/** Takes away the project that is open, and goes on with a new one. */
const leave = async (page: Page) => {
  await kept(page);
  await press(page, 'Projects');
  const all = page.getByRole('dialog', { name: 'Projects' });
  await all.getByRole('button', { name: /^Delete/ }).click();
  await Promise.all([page.waitForEvent('load'), all.getByRole('button', { name: /for good$/ }).click()]);
  await ready(page);
};
/** How many files the browser has of ours. */
const files = (page: Page) =>
  page.evaluate(async () => {
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
    let count = 0;
    for await (const key of (all as unknown as { keys(): AsyncIterable<string> }).keys()) count += Number(key !== '');
    return count;
  });
const items = async (page: Page) => (await project(page)).layers.flatMap(({ items }) => items);

test('a file of a video is kept, and is there for another once that video is gone', async ({ page }) => {
  await add(page, 'smoke/clips/thirty.mp4');
  await press(page, 'Keep thirty.mp4 in the library');
  await expect(status(page)).toHaveText('thirty.mp4 is in the library.');
  await press(page, 'Keep thirty.mp4 in the library');
  await expect(status(page)).toHaveText('thirty.mp4 is in the library already.');
  // It is no copy.
  expect(await files(page)).toBe(1);
  await leave(page);
  // Twice, as files that nothing names are let go of as the page comes back.
  await again(page);
  await library(page);
  await expect(names(page)).toHaveText(['thirty.mp4']);
  await press(page, 'Add thirty.mp4 to the timeline');
  await expect(said(page)).toHaveText('thirty.mp4 is at the end of the timeline.');
  const { media } = await project(page);
  expect(media.map(({ name, kind, lasts }) => [name, kind, lasts])).toEqual([['thirty.mp4', 'video', 9000]]);
  const { data } = await page.evaluate(() => window.cutup.go(0).then(() => window.cutup.pixels()).then(({ data }) => ({ data: data.some((one, i) => i % 4 !== 3 && one > 40) }))); // prettier-ignore
  expect(data).toBe(true);

  // The same once more is the same file, and each is one step back.
  await press(page, 'Add thirty.mp4 to the timeline');
  await expect.poll(async () => (await items(page)).length).toBe(2);
  expect((await project(page)).media).toHaveLength(1);
  await press(page, 'Undo');
  await press(page, 'Undo');
  expect([(await project(page)).media, await items(page)]).toEqual([[], []]);
  await press(page, 'Add thirty.mp4 to the timeline');
  await expect.poll(async () => (await items(page)).length).toBe(1);
  // It is there with its file as the project is opened again.
  await again(page);
  await expect(status(page)).toHaveText('');
  expect(await files(page)).toBe(1);
});

test('files are put in it by themselves, and are searched, called something and taken out', async ({ page }) => {
  await library(page);
  await expect(said(page)).toHaveText(/^Nothing is in the library yet/);
  await put(page, [picture('leaves.svg', LEAVES), picture('phone.svg', TALL), film('sound.mp4'), { name: 'odd.mp4', mimeType: 'video/mp4', buffer: Buffer.from('no') }]); // prettier-ignore
  await expect(said(page)).toHaveText('3 are in the library. odd.mp4 cannot be used. This browser cannot play it.');
  await expect(names(page)).toHaveText(['sound.mp4', 'phone.svg', 'leaves.svg']);
  expect((await project(page)).media).toEqual([]);
  await put(page, picture('leaves.svg', LEAVES));
  await expect(said(page)).toHaveText('leaves.svg is in the library already.');
  expect(await files(page)).toBe(3);

  await box(page).fill('tall');
  await expect(names(page)).toHaveText(['phone.svg']);
  await box(page).fill('nowhere');
  await expect(said(page)).toHaveText('Nothing in the library is like that.');
  await box(page).fill('');
  await press(page, 'Sound');
  await expect(names(page)).toHaveText(['sound.mp4']);
  await press(page, 'All');

  // By the keyboard alone.
  await page.getByRole('button', { name: 'Edit phone.svg' }).focus();
  await page.keyboard.press('Enter');
  await expect(view(page).getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Café');
  await page.keyboard.press('Tab');
  await page.keyboard.type('office b-roll');
  await page.keyboard.press('Enter');
  await expect(said(page)).toHaveText('Café was changed.');
  await expect(page.getByRole('button', { name: 'Edit Café' })).toBeFocused();
  // What was typed is let go of by Escape.
  await page.keyboard.press('Enter');
  await page.keyboard.type('other');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Edit Café' })).toBeFocused();

  await again(page);
  await library(page);
  await box(page).fill('roll cafe');
  await expect(names(page)).toHaveText(['Café']);
  await expect(rows(page).locator('.soft')).toHaveText('Picture, tall. office b-roll');
  await press(page, 'Edit Café');
  await press(page, 'Take Café out of the library');
  await press(page, 'Take Café out of the library for good');
  await expect(said(page)).toHaveText('Café is out of the library. Videos that have it keep it.');
  await expect(box(page)).toBeFocused();
  await box(page).fill('');
  await expect(names(page)).toHaveText(['sound.mp4', 'leaves.svg']);
  // Its file goes as the page comes back, and no other.
  await again(page);
  expect(await files(page)).toBe(2);
});

test('a video that has it keeps it, once it is out of the library', async ({ page }) => {
  await library(page);
  await put(page, picture('leaves.svg', LEAVES));
  await press(page, 'Add leaves.svg to the timeline');
  await expect.poll(async () => (await items(page)).length).toBe(1);
  await press(page, 'Edit leaves.svg');
  await press(page, 'Take leaves.svg out of the library');
  await press(page, 'Take leaves.svg out of the library for good');
  await expect(rows(page)).toHaveCount(0);
  await again(page);
  await again(page);
  expect(await files(page)).toBe(1);
  await expect(status(page)).toHaveText('');
  await expect(page.locator('#bin .name')).toHaveText(['leaves.svg']);
});

test('the clips of all packs are found, whichever is on', async ({ page }) => {
  await add(page, await pack('one', 'Field guide', LEAVES));
  await expect(status(page)).toHaveText('Field guide is on.');
  await add(page, await pack('two', 'Launch', BRICKS));
  await expect(status(page)).toHaveText('Launch is on.');
  await expect(page.locator('#clips button')).toHaveText(['two', 'sting.mp4, 3.0 s']);
  await library(page);
  await expect(names(page)).toHaveText(['one.svg', 'sting.mp4', 'two.svg']);
  await expect(rows(page).nth(1).locator('.soft')).toHaveText('3.0 s, wide. In Field guide and Launch');
  await box(page).fill('guide picture');
  await expect(names(page)).toHaveText(['one.svg']);
  await press(page, 'Add one.svg to the timeline');
  await expect.poll(async () => (await items(page)).length).toBe(1);
  await box(page).fill('');
  // One of the pack that is on is known as its own, and is not among the files of the video.
  await press(page, 'Add two.svg to the timeline');
  await expect.poll(async () => (await items(page)).length).toBe(2);
  const { pack: on, media } = await project(page);
  expect(on!.from!.files).toEqual({ n2: media.find(({ name }) => name === 'two.svg')!.id });
  await press(page, 'This video');
  await expect(page.locator('#bin .name')).toHaveText(['one.svg']);
  await expect(page.locator('#clips button')).toHaveText(['two', 'sting.mp4, 3.0 s']);

  // Kept by itself, it stays once its pack is gone.
  await library(page);
  await press(page, 'Keep one.svg in the library');
  await expect(said(page)).toHaveText('one.svg is in the library.');
  await expect(page.getByRole('button', { name: 'Edit one.svg' })).toBeFocused();
});

test('a pack that is deleted takes along only what was not kept', async ({ page }) => {
  await add(page, await pack('one', 'Field guide', LEAVES));
  await expect(status(page)).toHaveText('Field guide is on.');
  await library(page);
  await press(page, 'Keep one.svg in the library');
  await expect(said(page)).toHaveText('one.svg is in the library.');
  await page.locator('#wearing').click();
  await press(page, 'Delete Field guide');
  await press(page, 'Delete Field guide for good');
  await expect(page.locator('#library-clips .name')).toHaveText(['one.svg']);
  await expect(page.locator('#library-clips .soft')).toHaveText('Picture, wide');
});

test('music out of it goes under what there is, as a file of it would', async ({ page }) => {
  await add(page, picture('leaves.svg', LEAVES));
  await expect(page.locator('#bin')).toContainText('leaves.svg');
  await page.locator('.item').first().click();
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.locator('#details-panel').getByRole('spinbutton', { name: 'Length' }).fill('0.5');
  await page.keyboard.press('Enter');
  await page.getByRole('tab', { name: 'Files' }).click();
  await library(page);
  await put(page, film('sound.mp4'));
  await press(page, 'Add sound.mp4 to the timeline');
  await expect(said(page)).toHaveText('sound.mp4 is at the start of the timeline.');
  const [sounds] = (await project(page)).layers;
  expect(sounds).toMatchObject({ under: 0.25, items: [{ at: 0, lasts: 15, fades: { out: 7 } }] });
});

test('one is played where it is found, and one at a time', async ({ page }) => {
  await add(page, 'smoke/clips/thirty.mp4');
  await library(page);
  await put(page, ['smoke/clips/heard.mp4', 'smoke/clips/sound.mp4']);
  await expect(names(page)).toHaveText(['sound.mp4', 'heard.mp4']);
  await press(page, 'Play');
  await press(page, 'Play heard.mp4');
  const player = view(page).locator('video, audio');
  await expect(player).toHaveCount(1);
  await expect.poll(() => player.evaluate((one: HTMLMediaElement) => one.currentTime)).toBeGreaterThan(0);
  // The video is not heard over it, nor it over the video.
  expect(await page.evaluate(() => window.cutup.playing.on)).toBe(false);
  await press(page, 'Play sound.mp4');
  await expect(view(page).locator('audio')).toHaveCount(1);
  await expect(view(page).locator('video')).toHaveCount(0);
  await press(page, 'Play');
  await expect(player).toHaveCount(0);
  await press(page, 'Play heard.mp4');
  await expect(player).toHaveCount(1);
  await press(page, 'Stop heard.mp4');
  await expect(player).toHaveCount(0);
});

test('what is gone, or cannot be added, is said', async ({ page }) => {
  await library(page);
  await put(page, [picture('leaves.svg', LEAVES), picture('bricks.svg', BRICKS)]);
  await expect(rows(page)).toHaveCount(2);
  // No room: nothing comes of it, not even the file.
  await page.evaluate(() => {
    const media = [{ id: 'n3', kind: 'image', name: 'x', lasts: 0, width: 9, height: 9, heard: false }] as const;
    const one = { id: 'n4', at: 0, lasts: 9000, what: { kind: 'image', media: 'n3' }, place: { x: 0.5, y: 0.5, size: 1, turn: 0 }, opacity: 1, volume: 1, effects: [] } as const; // prettier-ignore
    return window.cutup.load({ version: 1, frame: 'wide', made: 9, media, layers: [{ id: 'n1', kind: 'picture', items: [one] }] }); // prettier-ignore
  });
  await press(page, 'Add leaves.svg to the timeline');
  await expect(said(page)).toHaveText('There is no room for leaves.svg.');
  expect((await project(page)).media).toHaveLength(1);
  await page.evaluate(async () => {
    const all = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
    for await (const key of (all as unknown as { keys(): AsyncIterable<string> }).keys()) await all.removeEntry(key);
  });
  await press(page, 'Add bricks.svg to the timeline');
  await expect(said(page)).toHaveText('The file of bricks.svg is gone.');
});

test('one from a newer version is left alone, and many are listed a part at a time', async ({ page }) => {
  await page.evaluate(async () => {
    const asked = indexedDB.open('cutup clips');
    await new Promise((done) => (asked.onsuccess = done));
    const work = asked.result.transaction('clips', 'readwrite');
    const media = { kind: 'image', name: 'x', lasts: 0, width: 9, height: 9, heard: false };
    for (let i = 0; i < 130; i++) work.objectStore('clips').put({ id: `c${i}`, clip: { version: 1, id: `c${i}`, added: i, name: `one ${i}`, words: '', media }, files: { file: { key: `k${i}`, type: '', size: i } } }); // prettier-ignore
    work.objectStore('clips').put({ id: 'new', clip: { version: 2, id: 'new' }, files: {} });
    await new Promise((done) => (work.oncomplete = done));
  });
  await library(page);
  await expect(rows(page)).toHaveCount(60);
  await press(page, 'Show more');
  await expect(rows(page)).toHaveCount(120);
  await expect(rows(page).nth(60).getByRole('button').first()).toBeFocused();
  await press(page, 'Show more');
  await expect(rows(page)).toHaveCount(130);
  await expect(view(page).getByRole('button', { name: 'Show more' })).toBeHidden();
  const there = await page.evaluate(async () => {
    const asked = indexedDB.open('cutup clips');
    await new Promise((done) => (asked.onsuccess = done));
    const one = asked.result.transaction('clips').objectStore('clips').get('new');
    await new Promise((done) => (one.onsuccess = done));
    return one.result as unknown;
  });
  expect(there).toEqual({ id: 'new', clip: { version: 2, id: 'new' }, files: {} });
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`it fits at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await add(page, 'smoke/clips/heard.mp4');
    await add(page, await pack('one', 'Field guide', LEAVES));
    await expect(status(page)).toHaveText('Field guide is on.');
    await library(page);
    await put(page, [picture('A long name of a picture that was filmed at the office.svg', BRICKS), picture('phone.svg', TALL), film('sound.mp4')]); // prettier-ignore
    await expect(rows(page)).toHaveCount(5);
    const check = async (shot: string) => {
      const least = width < 900 ? 44 : 24;
      const small = await page.evaluate((least) =>
        [...document.querySelectorAll<HTMLElement>('#files-panel :is(button, .button, input:not([type="file"]))')]
          .filter((one) => one.checkVisibility() && (one.offsetHeight < least || one.offsetWidth < least || one.scrollWidth > one.clientWidth + 1 || one.getBoundingClientRect().right > innerWidth))
          .map((one) => `${one.outerHTML.slice(0, 90)} ${one.offsetWidth} by ${one.offsetHeight}`), least); // prettier-ignore
      expect(small).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      // At a desk the page itself is never scrolled, but by the one dot of what is only said.
      if (width >= 900) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1); // prettier-ignore
      const panel = page.locator('#files-panel');
      expect(await panel.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
      if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/library-${width}-${shot}.png`, await page.screenshot({ fullPage: true })); // prettier-ignore
    };
    await expect(rows(page).last().locator('canvas')).toBeAttached();
    await check('all');
    await press(page, 'Edit sound.mp4');
    await press(page, 'Play sting.mp4');
    await expect(view(page).locator('video')).toHaveCount(1);
    await check('open');
    await press(page, 'This video');
    await check('video');
  });
