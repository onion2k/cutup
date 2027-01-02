/** Saving: what is in the file is what the preview shows, frame by frame and moment by moment. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Seen } from '../src/core/at';
import { apart, BRICKS, expect, go, item, lateFirst, lay, LEAVES, mediaOf, numbers, open, PLACE, project, save, see, shown, svg, test, video, WHOLE, type Drawn } from './app'; // prettier-ignore

const line = (page: Page) => page.locator('#doing');
const button = (page: Page) => page.getByRole('button', { name: 'Export video' });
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
    // One that goes in to a part of itself meanwhile, where something is drawn on it.
    [item('n104', 5, 30, { kind: 'image', media: leaves }, { ...corner, zooms: [{ id: 'n60', at: 4, lasts: 22, box: [0.1, 0.1, 0.3, 0.4] }], marks: [{ id: 'n61', at: 6, lasts: 20, kind: 'circle', from: [0.15, 0.15], to: [0.35, 0.45] }] })], // prettier-ignore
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

test('a picture that comes only after its player says that it is there is waited for', async ({ page }) => {
  // Chrome does so for one in some hundred, and here for all: until a new picture is told of, there is the one before.
  await page.evaluate(() => {
    const Real = window.VideoFrame;
    const held = new WeakMap<HTMLVideoElement, VideoFrame>();
    const place = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')!;
    Object.defineProperty(HTMLVideoElement.prototype, 'currentTime', {
      ...place,
      set(this: HTMLVideoElement, seconds: number) {
        if (this.readyState >= 2 && !held.has(this)) {
          held.set(this, new Real(this));
          this.requestVideoFrameCallback(() => {
            held.get(this)!.close();
            held.delete(this);
          });
        }
        place.set!.call(this, seconds);
      },
    });
    window.VideoFrame = new Proxy(Real, {
      construct: (_, [of, more]: [HTMLVideoElement, VideoFrameInit | undefined]) => new Real(held.get(of) ?? of, more),
    });
  });
  const [webm] = (await open(page, 'thirty.webm')) as [string];
  await lay(page, [item('n101', 0, 8, video(webm, 3000)), item('n102', 8, 8, video(webm, 500, 50))]);
  const all: number[] = [];
  for (let frame = 0; frame < 16; frame++) {
    await go(page, frame);
    all.push((await numbers(page, WHOLE)).numbers[0]!);
  }
  // At half the speed each is there twice, and the second has no other to wait for.
  expect(all).toEqual([30, 31, 32, 33, 34, 35, 36, 37, 5, 5, 6, 6, 7, 7, 8, 8]);
});

test('a player that has loaded and has no picture yet is waited for in the preview', async ({ page }) => {
  const [webm] = (await open(page, 'thirty.webm')) as [string];
  await lateFirst(page);
  // Each is an item of its own, and so has a player of its own. The first begins where its player does.
  for (const [i, from] of [0, 1000].entries()) {
    await lay(page, [item(`n10${i}`, 0, 4, video(webm, from))]);
    for (const frame of [0, 2]) {
      await go(page, frame);
      expect((await numbers(page, WHOLE)).numbers).toEqual([from / 100 + frame]);
    }
  }
});

test('a player that has loaded and has no picture yet is waited for in the file', async ({ page }) => {
  const [webm] = (await open(page, 'thirty.webm')) as [string];
  await lay(page, [item('n101', 0, 4, video(webm, 1000))]);
  await lateFirst(page);
  const id = await reopen(page, await saved(page));
  await lay(page, [item('n201', 0, 4, video(id))]);
  await go(page, 0);
  expect((await numbers(page, WHOLE)).numbers).toEqual([10]);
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
  // By itself it is made as loud as others, which the page is not.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Even loudness' }).uncheck();
  await page.getByRole('button', { name: 'Back to editing' }).click();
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
  await expect(page.getByRole('button', { name: 'Export 1 video' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(button(page)).toBeDisabled();
  await expect(page.locator('#said')).toHaveText('Exporting the video. You can go on with it meanwhile.');
  await expect(line(page)).toHaveText(/^Exporting, [1-9]\d*%/);
  await expect(page.getByRole('progressbar', { name: /^Exporting/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#saving')).toBeHidden({ timeout: 200 });
  await expect(button(page)).toBeFocused();
  await expect(page.locator('#said')).toHaveText('The export was cancelled.');
  expect(downloads).toBe(0);

  await lay(page, [item('n101', 0, 3, { kind: 'image', media: leaves })]);
  await saved(page);
  await expect(line(page)).toHaveText(/^Exported as picture\.mp4, \d+ KB\.$/);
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
    await page.getByLabel('Aspect ratio').selectOption('tall');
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
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  await expect(dialog.getByRole('checkbox', { name: 'Wide' })).toBeChecked();
  await dialog.getByRole('checkbox', { name: 'Wide' }).uncheck();
  await expect(dialog.getByRole('button', { name: /^Export/ })).toBeDisabled();
  for (const shape of ['Tall', 'Portrait']) await dialog.getByRole('checkbox', { name: shape }).check();
  await dialog.getByRole('button', { name: 'Export 2 videos' }).click();
  await expect(dialog).toBeHidden();
  await expect(line(page)).toHaveText(
    /^Exported as picture portrait\.mp4, \d+ KB\. Exported as picture tall\.mp4, \d+ KB\.$/,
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
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  for (const box of await dialog.getByRole('checkbox').all()) await box.check();
  await dialog.getByRole('button', { name: 'Export 4 videos' }).click();
  await expect(line(page)).toHaveText(/^Exported as thirty wide.*square.*portrait.*tall\.mp4, \d+ KB\./, {
    timeout: 25_000,
  });
  const shapes = [['wide', 16 / 9], ['square', 1], ['portrait', 4 / 5], ['tall', 9 / 16]] as const; // prettier-ignore
  await expect.poll(() => files.length).toBe(shapes.length);
  for (const [i, [shape, ratio]] of shapes.entries()) {
    const id = await reopen(page, await files[i]!);
    await lay(page, [item('n101', 0, 5, video(id))]);
    await page.getByLabel('Aspect ratio').selectOption(shape);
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
  await page.getByRole('button', { name: 'Export 2 videos' }).click();
  await expect(line(page)).toHaveText(/^Exporting 2 of 2, [5-9]\d%/, { timeout: 25_000 });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(line(page)).toHaveText(/^Exported as picture wide\.mp4, \d+ KB\. The export was cancelled\.$/);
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
    await expect(line(page)).toHaveText(/^Exporting, [1-9]\d*%/);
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

test('it fits under a size, which is remembered, and says what that takes', async ({ page }) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  // Noise all over, of which an encoder may take twice what it is given. Here it is given four times that for the first file,
  // as how well one keeps to it is its own affair, and then it is made again and smaller whichever there is.
  await page.route(/assets\/draw\.worker-.*\.js/, async (route) => {
    const response = await route.fetch();
    const more = `{ const its = VideoEncoder.prototype, { configure } = its; let times = 4;
      its.configure = function (how) { configure.call(this, { ...how, bitrate: how.bitrate * times }); times = 1; }; }`;
    await route.fulfill({ response, body: `${more}\n${await response.text()}` });
  });
  const noisy = { effects: [{ id: 'Grain', settings: {}, strength: 1 }] };
  await lay(page, [item('n101', 0, 90, { kind: 'image', media: leaves }, noisy)]);
  await button(page).click();
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  const [size, under] = [dialog.getByLabel('File size'), dialog.getByLabel('Under', { exact: true })];
  await expect(size.locator('option')).toHaveText([
    'Best, up to 4.6 MB',
    'Smaller, up to 1.9 MB',
    'Under a size I say',
  ]);
  await expect(under).toBeHidden();
  await size.selectOption('under');
  await under.fill('1');
  await under.press('Tab');
  await expect(dialog.getByText('To fit, the picture is made 1280 by 720, and not 1920 by 1080.')).toBeVisible();
  const coming = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export 1 video' }).click();
  const bytes = readFileSync(await (await coming).path());
  expect(bytes.length).toBeLessThanOrEqual(1e6);
  expect(bytes.length).toBeGreaterThan(2e5);
  await expect(line(page)).toHaveText(/^Exported as picture\.mp4, \d+ KB\. To fit, its picture is \d+ by \d+\.$/);
  const [width, height] = /(\d+) by (\d+)/.exec((await line(page).textContent())!)!.slice(1).map(Number) as [number, number]; // prettier-ignore
  // Two thirds as high, or that once more.
  expect([480, 360]).toContain(height);
  const id = await reopen(page, bytes);
  expect((await mediaOf(page)).find((one) => one.id === id)).toMatchObject({ width, height, lasts: 9000 });

  // Too long for it, and then a little less so.
  await lay(page, [item('n101', 0, 900, { kind: 'image', media: leaves })]);
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await button(page).click();
  await expect(size).toHaveValue('under');
  await expect(under).toHaveValue('1');
  await expect(dialog.getByText('It is too long for that. The least it can be is 2 MB.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^Export/ })).toBeDisabled();
  await under.fill('5');
  await under.press('Tab');
  await expect(dialog.getByText('To fit, the picture is made 1280 by 720, and not 1920 by 1080.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Export 1 video' })).toBeEnabled();
});

test('a smaller picture is all of it, in the shape it was', async ({ page }) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await lay(page, [item('n101', 0, 6, { kind: 'image', media: leaves }, { fit: 'fill' })]);
  const film = (width: number, height: number) =>
    page.evaluate(
      async ([width, height]) => {
        const { stage } = window.cutup;
        await stage.set(window.cutup.project());
        const file = await stage.film({ width, height, bits: 1e6 }, () => Promise.resolve(undefined), () => {}); // prettier-ignore
        return btoa(Array.from(new Uint8Array(await file.arrayBuffer()), (one) => String.fromCharCode(one)).join(''));
      },
      [width, height] as const,
    );
  await page.getByLabel('Aspect ratio').selectOption('tall');
  const id = await reopen(page, Buffer.from(await film(480, 854), 'base64'));
  expect((await mediaOf(page)).find((one) => one.id === id)).toMatchObject({ width: 480, height: 854, lasts: 600 });
});

test('its cover and its captions are files of their own, and the picture can be without them', async ({ page }) => {
  const [heard, leaves] = (await open(page, 'heard.mp4', LEAVES)) as [string, string];
  await lay(page, [item('n101', 0, 10, video(heard)), item('n102', 10, 5, { kind: 'image', media: leaves })]);
  await button(page).click();
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  // With nothing said there is nothing to choose of it.
  await expect(dialog.getByLabel('Captions')).toBeHidden();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.evaluate((id) => {
    const its = window.cutup.project();
    const media = its.media.map((one) => (one.id === id ? { ...one, captions: [{ says: 'Hello there', from: 0, to: 600 }] } : one)); // prettier-ignore
    return window.cutup.load({ ...its, media });
  }, heard);
  await go(page, 12);
  await button(page).click();
  await dialog.getByLabel('Cover image').selectOption({ label: 'What is on show now' });
  await dialog.getByLabel('Captions').selectOption({ label: 'As a file alone' });
  const files = new Map<string, Promise<Buffer>>();
  page.on('download', (down) =>
    files.set(
      down.suggestedFilename(),
      down.path().then((path) => readFileSync(path)),
    ),
  );
  await dialog.getByRole('button', { name: 'Export 1 video' }).click();
  await expect(line(page)).toHaveText(/^Exported as heard\.mp4, \d+ KB\. Its cover is heard\.jpg\. Its captions are heard\.srt\./); // prettier-ignore
  await expect.poll(() => [...files.keys()]).toEqual(['heard.mp4', 'heard.jpg', 'heard.srt']);
  await expect(page.locator('#made-files a')).toHaveText(['Download again', 'Cover again', 'Captions again']);
  expect((await files.get('heard.srt')!).toString()).toBe('1\n00:00:00,000 --> 00:00:00,200\nHello there\n');

  // The cover is the frame that was on show, as large as the video is.
  const [shot] = await page.evaluate((text) => {
    const file = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return window.cutup.open([new File([file], 'cover.jpg', { type: 'image/jpeg' })]);
  }, (await files.get('heard.jpg')!).toString('base64')); // prettier-ignore
  expect((await mediaOf(page)).find((one) => one.id === shot)).toMatchObject({ width: 1920, height: 1080 });
  const image = (media: string): readonly Seen[] => [{ layer: 'n1', one: shown('n50', { kind: 'image', media }, { place: PLACE }) }]; // prettier-ignore
  const [cover, was] = await see(page, image(shot!), image(leaves));
  expect(apart(cover!, was!).mean).toBeLessThan(3);

  // There are no words on the picture of the file, where the preview has them.
  const id = await reopen(page, await files.get('heard.mp4')!);
  await go(page, 3);
  const pixels = await page.evaluate(() => window.cutup.pixels().then(({ width, height, data }) => ({ width, height, data: [...data] }))); // prettier-ignore
  const [bare, plain] = await see(page, frameOf(id, 3), [{ layer: 'n1', one: shown('n50', video(heard), { seconds: 3.5 / 30 + 0.001, place: PLACE }) }]); // prettier-ignore
  // The words are a small part of it.
  const without = apart(bare!, plain!).mean;
  expect(without).toBeLessThan(0.5);
  expect(apart(bare!, { ...pixels, data: Buffer.from(pixels.data) }).mean).toBeGreaterThan(without + 1);
});

/** In place of an encoder, which not every browser has: it says how loud what it is given is, and with how many bits it is to write it. */
const LISTENS = `self.AudioEncoder = class extends EventTarget {
  static isConfigSupported = async () => ({ supported: true });
  state = 'configured'; encodeQueueSize = 0; sum = 0; many = 0; first = true;
  constructor({ output }) { super(); this.output = output; }
  configure({ bitrate }) { this.bits = bitrate; }
  encode(data) {
    const side = new Float32Array(data.numberOfFrames);
    data.copyTo(side, { planeIndex: 0, format: 'f32-planar' });
    for (const one of side) this.sum += one * one;
    this.many += side.length;
    for (let i = 0; i < side.length; i += 1024) {
      this.output({ byteLength: 4, copyTo() {} }, this.first ? { decoderConfig: { description: new Uint8Array(2) } } : undefined);
      this.first = false;
    }
  }
  async flush() { console.log('heard ' + JSON.stringify([this.bits, Math.sqrt(this.sum / this.many)])); }
  close() { this.state = 'closed'; }
};`;
test('every video is written as loud as the others, but where that is not wanted', async ({ page }) => {
  await page.route('**/assets/sound.worker-*.js', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: `${LISTENS}${await answer.text()}` });
  });
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  const all: [bits: number, loud: number][] = [];
  page.on('console', (message) => {
    const said = /^heard (.*)$/.exec(message.text());
    if (said) all.push(JSON.parse(said[1]!) as [number, number]);
  });
  const [heard] = (await open(page, 'heard.mp4')) as [string];
  const at = async (volume: number) => {
    await lay(page, [item('n101', 0, 30, video(heard), { volume })]);
    await saved(page);
    return all.at(-1)!;
  };
  const [bits, loud] = await at(1);
  const [, quiet] = await at(0.25);
  expect(bits).toBe(192_000);
  expect(loud).toBeGreaterThan(0.05);
  expect(quiet / loud).toBeCloseTo(1, 1);

  const even = page.getByRole('checkbox', { name: 'Even loudness' });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(even).toBeChecked();
  await even.uncheck();
  if (process.env.SHOTS) await page.locator('#settings-saving').screenshot({ path: `${process.env.SHOTS}/even.png` });
  await page.getByRole('button', { name: 'Back to editing' }).click();
  const [, asIs] = await at(1);
  expect((await at(0.25))[1] / asIs).toBeCloseTo(0.25, 2);
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(even).not.toBeChecked();
});

test('a layer is hidden or muted in the file alone', async ({ page }) => {
  // What is asked to be heard, as not every browser here can write it.
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- it is called by the worker it is of.
    const post = Worker.prototype.postMessage;
    const asked: string[][] = [];
    Object.assign(window, { asked });
    Worker.prototype.postMessage = function (this: Worker, message: { type?: string; heard?: { item: string; volume: unknown }[] }, ...rest: []) {
      if (message.type === 'track') asked.push(message.heard!.filter(({ volume }) => volume !== 0).map(({ item }) => item));
      post.call(this, message, ...rest);
    }; // prettier-ignore
  });
  const asked = () => page.evaluate(() => (window as unknown as { asked: string[][] }).asked.at(-1));
  const red = svg('<rect width="320" height="180" fill="#f00"/>');
  const [heard, over] = (await open(page, 'heard.mp4', red)) as [string, string];
  await lay(
    page,
    [item('n101', 0, 5, video(heard))],
    [item('n102', 0, 5, { kind: 'image', media: over }, { place: { x: 0.25, y: 0.5, size: 0.5, turn: 0 } })],
  );
  const { layers } = await project(page);
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  const [main, top, told] = [dialog.getByLabel('Main video'), dialog.getByLabel('Overlay'), dialog.locator('#tracks-said')]; // prettier-ignore
  const done = async (bytes: Promise<Buffer>) => {
    const id = await reopen(page, await bytes);
    const [got] = await see(page, frameOf(id, 2));
    await page.evaluate((layers) => window.cutup.load({ ...window.cutup.project(), layers }), layers);
    // The middle of each half.
    return [0.25, 0.75].map((x) => [...got!.data.subarray((Math.floor(got!.height / 2) * got!.width + Math.floor(got!.width * x)) * 4)].slice(0, 3)); // prettier-ignore
  };
  const isRed = ([r, g, b]: number[]) => r! > 200 && g! < 60 && b! < 60;
  const isBlack = (one: number[]) => Math.max(...one) < 12;

  await button(page).click();
  await expect(dialog.locator('#tracks summary')).toHaveText('Tracks: all in the video');
  await expect(top.locator('option')).toHaveText(['Shown', 'Hidden']);
  await main.selectOption('Sound only, picture hidden');
  await expect(told).toBeEmpty();
  await page.keyboard.press('Escape');
  const first = await done(saved(page));
  expect(isRed(first[0]!), JSON.stringify(first)).toBe(true);
  expect(isBlack(first[1]!), JSON.stringify(first)).toBe(true);
  expect(await asked()).toEqual(['n101']);
  await expect(line(page)).toContainText('Exported with Main video hidden.');

  await button(page).click();
  await main.selectOption('Picture only, sound muted');
  await expect(told).toHaveText('No sound is left in it.');
  await top.selectOption('Hidden');
  await page.keyboard.press('Escape');
  const second = await done(saved(page));
  expect(isRed(second[0]!) || isBlack(second[1]!), JSON.stringify(second)).toBe(false);
  expect(await asked()).toEqual([]);
  await expect(line(page)).toContainText('Exported with Overlay hidden, Main video muted.');

  await button(page).click();
  await main.selectOption('Neither');
  await expect(told).toHaveText('No picture and no sound is left in it.');
  await page.keyboard.press('Escape');
  // All of it is in the next once the page is loaded again, so that nobody exports one in silence unknowing.
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await button(page).click();
  await expect(main).toHaveValue('all');
});

for (const [width, height] of [
  [1280, 800],
  [375, 640],
  [320, 640],
] as const)
  test(`what can be chosen of the files fits at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const [heard] = (await open(page, 'heard.mp4')) as [string];
    await lay(page, [item('n101', 0, 5, video(heard))]);
    await page.evaluate((id) => {
      const its = window.cutup.project();
      return window.cutup.load({ ...its, media: its.media.map((one) => (one.id === id ? { ...one, captions: [{ says: 'Hello', from: 0, to: 400 }] } : one)) }); // prettier-ignore
    }, heard);
    await button(page).click();
    const dialog = page.getByRole('dialog', { name: 'Export your video' });
    await dialog.getByLabel('File size').selectOption('under');
    expect(await dialog.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await dialog.screenshot({ path: `${process.env.SHOTS}/files-${width}.png` });
    const go = dialog.getByRole('button', { name: 'Export 1 video' });
    await go.scrollIntoViewIfNeeded();
    await expect(go).toBeInViewport();
    if (width < 900)
      for (const one of await dialog.locator('#files-of :is(select, input)').all())
        expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

for (const [what, file, words] of [
  ['VideoEncoder', 'draw', 'The video could not be exported. This browser cannot make a video of this size.'],
  ['AudioEncoder', 'sound', /^Exported as heard\.mp4, \d+ KB\. This browser cannot write sound, so it has none\.$/],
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
    for (const one of await page
      .locator('#saving :is(a, button), header :is(button, .button)')
      .filter({ visible: true })
      .all())
      expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/saved-${width}.png` });
  });
