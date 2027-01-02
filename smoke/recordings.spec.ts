/** One clip that suits every format: another recording of it, seen where it fits, and the part that is shown, by its box on the picture. */
import type { Page } from '@playwright/test';
import type { FrameId } from '../src/core/project';
import { readFileSync } from 'node:fs';
import { apart, expect, go, item, lay, open, preview, project, svg, test, video } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const ground = (size: string, fill: string, more = '') => svg(`<rect width="2000" height="2000" fill="${fill}"/>${more}`, size); // prettier-ignore
/** Green and wide, with one thing at its right. */
const WIDE = ground('width="320" height="180"', '#00aa00', '<rect x="240" y="60" width="60" height="60" fill="#f0f"/>');
const SQUARE = { name: 'square.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#0000cc"/></svg>') }; // prettier-ignore
/** Opens a file that was exported beside those it was made of. */
async function reopen(page: Page, bytes: Buffer): Promise<string> {
  const [id] = await page.evaluate((text) => {
    const file = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return window.cutup.open([new File([file], 'saved.mp4', { type: 'video/mp4' })]);
  }, bytes.toString('base64'));
  return id!;
}
const its = (page: Page) => page.locator('#timeline .item');
const choose = (page: Page) =>
  its(page)
    .first()
    .click({ position: { x: 12, y: 10 } });
const shape = (page: Page, frame: FrameId) => page.locator('#frame').selectOption(frame);
const more = (page: Page, name = 'Another picture') => page.getByRole('combobox', { name });
const part = (page: Page) => page.getByRole('button', { name: /^Choose the part to show/ });
const layer = (page: Page) => page.locator('#drawing');
const first = async (page: Page) => (await project(page)).layers[0]!.items[0]!;
const said = (page: Page) => page.locator('#details-panel');

/** How much of the picture is of each of the three colours. */
async function colours(page: Page) {
  const { data } = await preview(page, 60);
  const all = { green: 0, blue: 0, pink: 0 };
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    if (r > 200 && b > 200) all.pink++;
    else if (g > 120 && b < 60) all.green++;
    else if (b > 150 && g < 60 && r < 60) all.blue++;
  }
  const many = data.length / 4;
  return { green: all.green / many, blue: all.blue / many, pink: all.pink / many };
}
async function begin(page: Page) {
  const [media] = (await open(page, WIDE)) as [string];
  await lay(page, [item('n101', 30, 120, { kind: 'image', media })]);
  await go(page, 60);
  await choose(page);
}

test('a picture from the computer is shown in square, and the first in wide', async ({ page }) => {
  await begin(page);
  const chooses = page.waitForEvent('filechooser');
  await more(page).selectOption('new');
  await (await chooses).setFiles(SQUARE);
  await expect(said(page)).toContainText('square.svg is shown in Tall, Square, Portrait.');
  await shape(page, 'square');
  await expect.poll(async () => (await colours(page)).blue).toBeGreaterThan(0.98);
  await shape(page, 'wide');
  await expect.poll(async () => (await colours(page)).blue).toBe(0);
  expect((await colours(page)).green).toBeGreaterThan(0.8);
  // It is one step, before which the format was changed twice.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await first(page)).recordings).toBeUndefined();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Remove square.svg from this clip' }).click();
  expect((await first(page)).recordings).toBeUndefined();
  await expect(part(page)).toBeFocused();
  // It is still there to be put back.
  expect((await project(page)).media).toHaveLength(2);
  await more(page).selectOption({ label: 'square.svg' });
  expect((await first(page)).recordings).toHaveLength(1);
});

/** What the preview shows once it is drawn as large as it lies on the page, which it is told of only after the format has changed. */
async function settled(page: Page, frame: number) {
  const shown = () =>
    page.locator('#stage').evaluate((one: HTMLElement) => Math.round(one.clientWidth * devicePixelRatio));
  await expect.poll(async () => (await preview(page, frame)).width - (await shown())).toBe(0);
  return preview(page, frame);
}

test('a video is put in step with the first, which is the one that is heard', async ({ page }) => {
  const [wide, tall] = (await open(page, 'day.mp4', 'tall.mp4')) as [string, string];
  await lay(page, [item('n101', 0, 20, video(wide))]);
  await go(page, 10);
  await choose(page);
  await more(page, 'Another recording').selectOption(tall);
  const by = page.getByRole('spinbutton', { name: 'Comes later by' });
  await by.fill('0.2');
  await by.press('Enter');
  expect((await first(page)).recordings).toEqual([{ media: tall, by: 600 }]);
  await shape(page, 'tall');
  // It is heard by the first all the same.
  expect((await first(page)).what).toMatchObject({ media: wide, from: 0 });
  // What is seen is the frame of the other that is so much further in.
  const made = await project(page);
  await lay(page, [item('n101', 0, 20, video(tall, 600))]);
  await shape(page, 'tall');
  const then = await settled(page, 10);
  await page.evaluate((its) => window.cutup.load(its), made);
  expect(apart(await settled(page, 10), then).most).toBeLessThan(3);
});

test('a box has what is in it fill a square, and nothing else of it changes', async ({ page }) => {
  await begin(page);
  await shape(page, 'square');
  const before = await colours(page);
  await part(page).click();
  await expect(layer(page)).toBeFocused();
  // All of it is there to choose from meanwhile, and the box has the form of a square.
  const on = (await layer(page).locator('.on').boundingBox())!;
  const box = (await layer(page).locator('.box').boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(1, 1);
  expect(on.width / on.height).toBeCloseTo(16 / 9, 1);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(on.x + on.width, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await expect(layer(page)).toHaveCount(0);
  // The thing at the right is there whole: 60 by 60 of 180 by 180.
  const after = await colours(page);
  expect(after.pink).toBeGreaterThan(before.pink);
  expect(after.pink).toBeCloseTo(1 / 9, 2);
  expect(after.green + after.pink).toBeGreaterThan(0.98);
  expect(Object.keys((await first(page)).shapes!)).toEqual(['square']);
  await shape(page, 'wide');
  expect((await colours(page)).pink).toBeCloseTo(3600 / 57600, 2);
});

test('a corner keeps the form of the box, and so does one that is drawn, and keys do all of it', async ({ page }) => {
  await begin(page);
  await shape(page, 'tall');
  await part(page).click();
  await expect(layer(page)).toBeFocused();
  const where = async () => (await layer(page).locator('.box').boundingBox())!;
  const whole = await where();
  const on = (await layer(page).locator('.on').boundingBox())!;
  await page.mouse.move(whole.x + whole.width, whole.y + whole.height);
  await page.mouse.down();
  await page.mouse.move(whole.x + whole.width / 2, whole.y + whole.height / 2, { steps: 5 });
  await page.mouse.up();
  const half = await where();
  expect(half.height).toBeLessThan(whole.height * 0.6);
  expect(half.width / half.height).toBeCloseTo(9 / 16, 1);
  // One that is drawn from nothing, far past the edge, stays in the clip.
  await page.mouse.move(on.x + on.width * 0.7, on.y + on.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(on.x + on.width * 1.4, on.y + on.height * 1.4, { steps: 5 });
  await page.mouse.up();
  const drawn = await where();
  expect(drawn.width / drawn.height).toBeCloseTo(9 / 16, 1);
  expect(drawn.y + drawn.height).toBeLessThanOrEqual(on.y + on.height + 1.5);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+-');
  const keyed = await where();
  expect(keyed.width).toBeLessThan(drawn.width);
  expect(keyed.width / keyed.height).toBeCloseTo(9 / 16, 1);
  await page.keyboard.press('Escape');
  await expect(part(page)).toBeFocused();
  // Another format puts it away.
  await part(page).click();
  await expect(layer(page)).toBeVisible();
  await page.evaluate(() => window.cutup.load({ ...window.cutup.project(), frame: 'wide' }));
  await expect(layer(page)).toHaveCount(0);
});

test('each file that is exported has the recording that suits it', async ({ page }) => {
  const [wide, tall] = (await open(page, 'day.mp4', 'tall.mp4')) as [string, string];
  await lay(page, [item('n101', 0, 6, video(wide), { recordings: [{ media: tall }] })]);
  await shape(page, 'wide');
  const files: Promise<Buffer>[] = [];
  page.on('download', (down) => files.push(down.path().then((path) => readFileSync(path))));
  await page.locator('#save').click();
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  await dialog.getByRole('checkbox', { name: /^Tall/ }).check();
  await dialog.getByRole('button', { name: 'Export 2 videos' }).click();
  await expect.poll(() => files.length, { timeout: 25_000 }).toBe(2);
  const made = await project(page);
  for (const [i, frame] of (['wide', 'tall'] as const).entries()) {
    const id = await reopen(page, await files[i]!);
    await page.evaluate((its) => window.cutup.load({ ...its, media: window.cutup.project().media }), made);
    await shape(page, frame);
    const was = await settled(page, 4);
    await lay(page, [item('n101', 0, 6, video(id))]);
    await shape(page, frame);
    expect(apart(was, await settled(page, 4)).mean, frame).toBeLessThan(6);
  }
});

for (const width of [375, 320])
  test(`it is all there on a phone ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await begin(page);
    await shape(page, 'square');
    await page.getByRole('tab', { name: 'Details' }).click();
    await part(page).scrollIntoViewIfNeeded();
    const room = (await part(page).boundingBox())!;
    expect(room.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await part(page).click();
    await expect(layer(page).locator('.box')).toBeVisible();
  });
