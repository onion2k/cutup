/** Saving: what is in the file is what the preview shows, frame by frame and moment by moment. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Seen } from '../src/core/at';
import { apart, BRICKS, expect, go, item, lay, LEAVES, mediaOf, numbers, open, PLACE, project, save, see, shown, svg, test, video, WHOLE, type Drawn } from './app'; // prettier-ignore

const line = (page: Page) => page.locator('#doing');
const button = (page: Page) => page.getByRole('button', { name: 'Save video' });
/** Saves by the button, and gives the file. */
async function saved(page: Page, meanwhile: () => Promise<unknown> = async () => {}): Promise<Buffer> {
  const coming = page.waitForEvent('download');
  await save(page);
  await meanwhile();
  const down = await coming;
  // As the project is called at the top.
  expect(down.suggestedFilename()).toBe(`${await page.locator('#called').getAttribute('placeholder')}.mp4`);
  return readFileSync(await down.path());
}
/** Opens a file that was saved beside those it was made of, and gives its id. */
async function reopen(page: Page, bytes: Buffer): Promise<string> {
  const [id] = await page.evaluate((text) => {
    const file = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return window.cutup.open([new File([file], 'saved.mp4', { type: 'video/mp4' })]);
  }, bytes.toString('base64'));
  return id!;
}
/** Just this frame of it, over the whole of the picture. */
const frameOf = (media: string, frame: number): readonly Seen[] => [
  { layer: 'n1', one: shown('n50', video(media), { seconds: (frame + 0.5) / 30 + 0.001, place: PLACE }) },
];

test('each frame of the file is the one the preview shows', async ({ page }) => {
  const [thirty, leaves] = (await open(page, 'thirty.mp4', LEAVES)) as [string, string];
  const ink = { transition: { id: 'InkBleed', settings: {} } };
  const corner = { place: { x: 0.85, y: 0.8, size: 0.2, turn: 20 }, opacity: 0.7, effects: [{ id: 'Glitch', settings: {}, strength: 1 }, { id: 'Duotone', settings: {}, strength: 0.7 }] }; // prettier-ignore
  await lay(
    page,
    // A cut to another place, another speed, and a video still going through a transition.
    [item('n101', 0, 12, video(thirty, 2000)), item('n102', 12, 14, video(thirty, 4000, 50)), item('n103', 18, 20, { kind: 'image', media: leaves }, ink)], // prettier-ignore
    [item('n104', 5, 30, { kind: 'image', media: leaves }, corner)],
  );
  const { layers, media } = await project(page);
  const previewed: Drawn[] = [];
  for (let frame = 0; frame < 38; frame++) {
    await go(page, frame);
    const { width, height, data } = await page.evaluate(() => window.cutup.pixels().then(({ width, height, data }) => ({ width, height, data: btoa(Array.from(data, (one) => String.fromCharCode(one)).join('')) }))); // prettier-ignore
    previewed.push({ width, height, data: Buffer.from(data, 'base64') });
  }
  const id = await reopen(page, await saved(page));
  const its = (await mediaOf(page)).find((one) => one.id === id)!;
  expect([its.width, its.height, its.lasts]).toEqual([1920, 1080, 3800]);
  const got = await see(page, ...previewed.map((_, frame) => frameOf(id, frame)));
  const means = got.map((one, frame) => apart(one, previewed[frame]!).mean);
  // Coded and decoded, it is off by a little everywhere and by far less than one frame is from the next.
  expect(Math.max(...means), JSON.stringify(means)).toBeLessThan(1.5);
  for (const frame of [1, 11, 20, 22]) {
    const next = apart(got[frame]!, previewed[frame + 1]!).mean;
    expect(next, `${frame} beside the next`).toBeGreaterThan(means[frame]! * 5);
  }
  expect((await project(page)).layers).toEqual(layers);
  expect((await project(page)).media.slice(0, 2)).toEqual(media);
});

test('it is as sharp as the file is large, however small the preview', async ({ page }) => {
  // Stripes of three pixels each, which are all one grey where it was drawn any smaller and made larger.
  const stripes = Array.from({ length: 320 }, (_, i) => `<path d="M${i} 0h.5v180h-.5z"/>`).join('');
  const [media] = (await open(page, svg(`<rect width="320" height="180" fill="#fff"/>${stripes}`))) as [string];
  await lay(page, [item('n101', 0, 2, { kind: 'image', media })]);
  const id = await reopen(page, await saved(page));
  await page.evaluate(() => window.cutup.stage.resize(1920));
  const [got] = await see(page, frameOf(id, 1));
  expect(got!.width).toBe(1920);
  const row = [...Array(60).keys()].map((x) => got!.data[(540 * 1920 + 900 + x) * 4]!);
  expect(Math.max(...row) - Math.min(...row)).toBeGreaterThan(200);
});

test('a file that only a player can read has every frame in its place too', async ({ page }) => {
  const [webm] = (await open(page, 'thirty.webm')) as [string];
  await lay(page, [item('n101', 0, 8, video(webm, 3000)), item('n102', 8, 8, video(webm, 500))]);
  const id = await reopen(page, await saved(page));
  await lay(page, [item('n201', 0, 16, video(id))]);
  const all: number[] = [];
  for (let frame = 0; frame < 16; frame++) {
    await go(page, frame);
    all.push((await numbers(page, WHOLE)).numbers[0]!);
  }
  expect(all).toEqual([30, 31, 32, 33, 34, 35, 36, 37, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('its sound is what is heard, within a hundredth of a second', async ({ page }) => {
  const [heard, leaves] = (await open(page, 'heard.mp4', LEAVES)) as [string, string];
  /** All there is to hear of the project once it is mixed. */
  const mix = () =>
    page.evaluate(async () => {
      while (!window.cutup.playing.heard) await new Promise((resolve) => setTimeout(resolve, 10));
      return Array.from(window.cutup.playing.mix!.left);
    });
  const sound = (media: string, lasts: number) =>
    page.evaluate(([media, leaves, lasts]) => {
      const all = window.cutup.project().media;
      const place = { x: 0.5, y: 0.5, size: 1, turn: 0 };
      const plain = { place, opacity: 1, volume: 1, effects: [] };
      return window.cutup.load({ version: 1, frame: 'square', made: 999, media: all, layers: [
        { id: 'n901', kind: 'sound', items: [{ ...plain, id: 'n101', at: 0, lasts, what: { kind: 'sound', media, from: 0, speed: 100 } }] },
        { id: 'n902', kind: 'picture', items: [{ ...plain, id: 'n102', at: 0, lasts, what: { kind: 'image', media: leaves } }] },
      ] }); }, [media, leaves, lasts] as const); // prettier-ignore
  await sound(heard, 20);
  const before = await mix();
  const id = await reopen(page, await saved(page));
  expect((await mediaOf(page)).find((one) => one.id === id)).toMatchObject({ width: 1080, height: 1080, heard: true });
  await sound(id, 20);
  const after = await mix();
  expect(after.length).toBe(before.length);
  // How far one has to be moved to lie on the other best, away from the ends.
  let [best, lag] = [-Infinity, 0];
  for (let by = -600; by <= 600; by += 2) {
    let sum = 0;
    for (let i = 4000; i < before.length - 4000; i += 3) sum += before[i]! * after[i + by]!;
    if (sum > best) [best, lag] = [sum, by];
  }
  expect(Math.abs(lag)).toBeLessThan(480);
  const loud = (all: number[]) => Math.sqrt(all.reduce((sum, one) => sum + one * one, 0) / all.length);
  expect(loud(before)).toBeGreaterThan(0.02);
  expect(loud(after) / loud(before)).toBeCloseTo(1, 1);
});

test('it is called off at once, by the keyboard, and can be begun again', async ({ page }) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await expect(button(page)).toBeDisabled();
  await lay(page, [item('n101', 0, 600, { kind: 'image', media: leaves })]);
  let downloads = 0;
  page.on('download', () => downloads++);
  await button(page).focus();
  await page.keyboard.press('Enter');
  // One more is all it takes, where it is to be as it is on show.
  await expect(page.getByRole('button', { name: 'Save 1 video' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(button(page)).toBeDisabled();
  await expect(page.locator('#said')).toHaveText('Saving the video. You can go on with it meanwhile.');
  await expect(line(page)).toHaveText(/^Saving, [1-9]\d*%/);
  await expect(page.getByRole('progressbar', { name: /^Saving/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#saving')).toBeHidden({ timeout: 200 });
  await expect(button(page)).toBeFocused();
  await expect(page.locator('#said')).toHaveText('Saving was cancelled.');
  expect(downloads).toBe(0);

  await lay(page, [item('n101', 0, 3, { kind: 'image', media: leaves })]);
  await saved(page);
  await expect(line(page)).toHaveText(/^Saved as picture\.mp4, \d+ KB\.$/);
  // For whoever's browser asked, and was told no.
  const again = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download again' }).click();
  expect((await again).suggestedFilename()).toBe('picture.mp4');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('#saving')).toBeHidden();
  await expect(button(page)).toBeFocused();
});

test('it is saved as it was when that was asked for, whatever is done meanwhile', async ({ page }) => {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  await lay(page, [item('n101', 0, 15, { kind: 'image', media: leaves }), item('n102', 15, 15, { kind: 'image', media: bricks })]); // prettier-ignore
  const bytes = await saved(page, async () => {
    await page.locator('.item').nth(1).focus();
    await page.keyboard.press('Delete');
    await page.getByLabel('Shape of the video').selectOption('tall');
  });
  await expect(page.locator('.item')).toHaveCount(1);
  const id = await reopen(page, bytes);
  expect((await mediaOf(page)).find((one) => one.id === id)).toMatchObject({ width: 1920, height: 1080, lasts: 3000 });
});

const names = (page: Page) => {
  const all: string[] = [];
  page.on('download', (down) => all.push(down.suggestedFilename()));
  return all;
};

test('it is saved in several shapes, each a file of its own, and the project stays as it is', async ({ page }) => {
  await expect(button(page)).toBeDisabled();
  const [leaves] = (await open(page, LEAVES)) as [string];
  await lay(page, [item('n101', 0, 6, { kind: 'image', media: leaves }, { fit: 'fill' })]);
  const before = await project(page);
  const got = names(page);
  await button(page).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Save your video' });
  await expect(dialog.getByRole('checkbox', { name: 'Wide' })).toBeChecked();
  await dialog.getByRole('checkbox', { name: 'Wide' }).uncheck();
  await expect(dialog.getByRole('button', { name: /^Save/ })).toBeDisabled();
  for (const shape of ['Tall', 'Portrait']) await dialog.getByRole('checkbox', { name: shape }).check();
  await dialog.getByRole('button', { name: 'Save 2 videos' }).click();
  await expect(dialog).toBeHidden();
  await expect(line(page)).toHaveText(
    /^Saved as picture portrait\.mp4, \d+ KB\. Saved as picture tall\.mp4, \d+ KB\.$/,
  );
  await expect.poll(() => got).toEqual(['picture portrait.mp4', 'picture tall.mp4']);
  expect(await project(page)).toEqual(before);
  for (const [shape, width, height] of [
    ['portrait', 1080, 1350],
    ['tall', 1080, 1920],
  ] as const) {
    const again = page.waitForEvent('download');
    await page.getByRole('link', { name: `Download ${shape} again` }).click();
    const id = await reopen(page, readFileSync(await (await again).path()));
    expect((await mediaOf(page)).find((one) => one.id === id)).toMatchObject({ width, height, lasts: 600 });
    // Filled to its corners, and no black above it or below.
    const [drawn] = await see(page, [{ layer: 'n1', one: shown('n50', video(id), { seconds: 0.05, fit: 'fill' }) }]);
    const at = (y: number) => drawn!.data[(Math.floor(y * drawn!.height) * drawn!.width + drawn!.width / 2) * 4 + 1]!;
    expect([at(0.02) > 60, at(0.98) > 60]).toEqual([true, true]);
  }
});

test('a clip is on its own frames in a file of each shape', async ({ page }) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  await lay(page, [item('n101', 0, 5, video(thirty, 2000))]);
  const files: Promise<Buffer>[] = [];
  page.on('download', (down) => files.push(down.path().then((path) => readFileSync(path))));
  await button(page).click();
  const dialog = page.getByRole('dialog', { name: 'Save your video' });
  for (const box of await dialog.getByRole('checkbox').all()) await box.check();
  await dialog.getByRole('button', { name: 'Save 4 videos' }).click();
  await expect(line(page)).toHaveText(/^Saved as thirty wide.*square.*portrait.*tall\.mp4, \d+ KB\./, {
    timeout: 25_000,
  });
  const shapes = [['wide', 16 / 9], ['square', 1], ['portrait', 4 / 5], ['tall', 9 / 16]] as const; // prettier-ignore
  await expect.poll(() => files.length).toBe(shapes.length);
  for (const [i, [shape, ratio]] of shapes.entries()) {
    const id = await reopen(page, await files[i]!);
    await lay(page, [item('n101', 0, 5, video(id))]);
    await page.getByLabel('Shape of the video').selectOption(shape);
    // The clip is as wide as the frame, and in the middle of it.
    const height = ratio / (16 / 9);
    for (const frame of [0, 4]) {
      await go(page, frame);
      const its = await numbers(page, { x: 0, y: (1 - height) / 2, width: 1, height });
      expect(its, shape).toEqual({ frame, numbers: [20 + frame] });
    }
  }
});

test('calling it off in the second of two keeps the first', async ({ page }) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await lay(page, [item('n101', 0, 60, { kind: 'image', media: leaves })]);
  const got = names(page);
  await button(page).click();
  await page.getByRole('checkbox', { name: 'Square' }).check();
  await page.getByRole('button', { name: 'Save 2 videos' }).click();
  await expect(line(page)).toHaveText(/^Saving 2 of 2, [5-9]\d%/, { timeout: 25_000 });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(line(page)).toHaveText(/^Saved as picture wide\.mp4, \d+ KB\. Saving was cancelled\.$/);
  await expect(page.getByRole('link', { name: /^Download/ })).toHaveText(['Download wide again']);
  expect(got).toEqual(['picture wide.mp4']);
  await expect(button(page)).toBeEnabled();
});

test('it goes on after the graphics card was taken away', async ({ page }) => {
  const [thirty, leaves] = (await open(page, 'thirty.mp4', LEAVES)) as [string, string];
  const corner = { place: { x: 0.9, y: 0.9, size: 0.1, turn: 0 } };
  await lay(
    page,
    [item('n101', 0, 24, video(thirty))],
    [item('n102', 0, 24, { kind: 'image', media: leaves }, corner)],
  );
  const bytes = await saved(page, async () => {
    await expect(line(page)).toHaveText(/^Saving, [1-9]\d*%/);
    await page.evaluate(() => window.cutup.saver.stage!.lose(200));
  });
  const id = await reopen(page, bytes);
  await lay(page, [item('n201', 0, 24, video(id))]);
  const all: number[] = [];
  for (let frame = 0; frame < 24; frame++) {
    await go(page, frame);
    all.push((await numbers(page, WHOLE)).numbers[0]!);
  }
  expect(all).toEqual([...Array(24).keys()]);
  const [last] = await see(page, frameOf(id, 23));
  const at = (Math.floor(last!.height * 0.93) * last!.width + Math.floor(last!.width * 0.87)) * 4;
  // The picture was handed over again as well.
  expect(last!.data[at + 1]).toBeGreaterThan(90);
});

for (const [what, file, words] of [
  ['VideoEncoder', 'draw', 'The video could not be saved. This browser cannot make a video of this size.'],
  ['AudioEncoder', 'sound', /^Saved as heard\.mp4, \d+ KB\. This browser cannot write sound, so it has none\.$/],
] as const)
  test(`a browser without ${what} is told so`, async ({ page }) => {
    await page.route(`**/assets/${file}.worker-*.js`, async (route) => {
      const answer = await route.fetch();
      await route.fulfill({ response: answer, body: `delete self.${what};${await answer.text()}` });
    });
    await page.reload();
    await page.waitForFunction(() => 'cutup' in window);
    const [heard] = (await open(page, 'heard.mp4')) as [string];
    await lay(page, [item('n101', 0, 5, video(heard))]);
    await save(page);
    await expect(line(page)).toHaveText(words);
    await expect(page.getByRole('link', { name: 'Download again' })).toBeVisible({ visible: what === 'AudioEncoder' });
  });

for (const width of [375, 320])
  test(`the line that says how far it is fits at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    const [leaves] = (await open(page, LEAVES)) as [string];
    await lay(page, [item('n101', 0, 6, { kind: 'image', media: leaves })]);
    await saved(page);
    await expect(page.getByRole('link', { name: 'Download again' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    for (const one of await page.locator('#saving :is(a, button), header :is(button, .button)').all())
      expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/saved-${width}.png` });
  });
