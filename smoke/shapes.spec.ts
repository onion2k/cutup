/** One video in every shape: something moved in one of them alone, all of them in a row, and what is in the files. */
import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { BRICKS, colourAt, expect, go, item, lay, LEAVES, mediaOf, open, project, see, shown, test, video, type Drawn, settings } from './app'; // prettier-ignore

test.use({ viewport: { width: 1280, height: 800 } });

const RED = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#f00"/></svg>'; // prettier-ignore
const small = { place: { x: 0.5, y: 0.5, size: 0.4, turn: 0 } };
const shapeOf = (page: Page) => page.getByLabel('Aspect ratio');
const only = (page: Page) => page.getByRole('button', { name: 'Only this format' });
const every = (page: Page) => page.getByRole('button', { name: 'All formats' });
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const row = (page: Page) => page.getByRole('group', { name: 'All formats' });
const NAMES = ['Wide', 'Square', 'Portrait', 'Tall'] as const;
/** One of the small ones, by the name of its shape, and its colour at a place, in parts of it. */
const one = (page: Page, name: string) => row(page).getByRole('button', { name });
const inRow = (of: Locator, x: number, y: number) =>
  of.locator('canvas').evaluate((canvas: HTMLCanvasElement, [x, y]) => {
    const data = canvas.getContext('2d')!.getImageData(Math.floor(x! * canvas.width), Math.floor(y! * canvas.height), 1, 1).data; // prettier-ignore
    return data[0]! > 128;
  }, [x, y]); // prettier-ignore
/** Whether there is any of the red picture there, in each of the four. */
const redAt = async (page: Page, x: number, y: number) => {
  const all: boolean[] = [];
  for (const name of NAMES) all.push(await inRow(one(page, name), x, y));
  return all;
};
const pull = async (page: Page, from: [number, number], to: [number, number]) => {
  const whole = (await page.locator('#handles').boundingBox())!;
  const at = ([x, y]: [number, number]) => [whole.x + x * whole.width, whole.y + y * whole.height] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 4 });
  await page.mouse.up();
};
async function red(page: Page) {
  const [id] = (await open(page, RED)) as [string];
  await lay(page, [item('n101', 0, 60, { kind: 'image', media: id }, small)]);
  await go(page, 10);
}
const first = async (page: Page) => (await project(page)).layers[0]!.items[0]!;

test('what is moved in one shape alone is as it was in all others, on the page and in the files', async ({ page }) => {
  await red(page);
  await every(page).click();
  await expect.poll(() => redAt(page, 0.5, 0.5)).toEqual([true, true, true, true]);
  await shapeOf(page).selectOption('tall');
  // It is there once something is chosen that it can be for.
  await expect(only(page)).toBeHidden();
  await page.locator('.item').click();
  await only(page).click();
  await expect(only(page)).toHaveAttribute('aria-pressed', 'true');
  await pull(page, [0.5, 0.5], [0.5, 0.85]);
  expect((await first(page)).place).toEqual(small.place);
  expect((await first(page)).shapes).toEqual({ tall: { place: { ...small.place, y: expect.closeTo(0.85, 2) } } });
  await expect.poll(() => redAt(page, 0.5, 0.85)).toEqual([false, false, false, true]);
  expect(await redAt(page, 0.5, 0.5)).toEqual([true, true, true, false]);
  await expect(details(page).getByText('Placed by itself in Tall.')).toBeVisible();
  await expect(settings(page).getByLabel('Down').first()).toHaveValue(/^8[45]/);

  // Moved in the others, it stays put there. The details go by the shape on show.
  await only(page).click();
  await shapeOf(page).selectOption('wide');
  await expect(settings(page).getByLabel('Down').first()).toHaveValue('50');
  await expect(details(page).getByRole('button', { name: 'Place it as in the other formats' })).toBeHidden();
  await page.locator('#handles .box').focus();
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => redAt(page, 0.5, 0.15)).toEqual([true, true, true, false]);
  await expect.poll(() => redAt(page, 0.5, 0.85)).toEqual([false, false, false, true]);

  const files: { name: string; path: string }[] = [];
  page.on('download', async (down) => files.push({ name: down.suggestedFilename(), path: await down.path() }));
  await lay(page, [{ ...(await first(page)), lasts: 3 }]);
  await page.getByRole('button', { name: 'Export video' }).click();
  await page.getByRole('checkbox', { name: 'Tall' }).check();
  await page.getByRole('button', { name: 'Export 2 videos' }).click();
  await expect.poll(() => files.length, { timeout: 25_000 }).toBe(2);
  for (const { name, path } of files) {
    const text = readFileSync(path).toString('base64');
    const [id] = await page.evaluate((text) => {
      const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
      return window.cutup.open([new File([bytes], 'saved.mp4', { type: 'video/mp4' })]);
    }, text); // prettier-ignore
    const { width, height } = (await mediaOf(page)).find((one) => one.id === id)!;
    await shapeOf(page).selectOption(width > height ? 'wide' : 'tall');
    const [drawn] = (await see(page, [{ layer: 'n1', one: shown('n50', video(id!), { seconds: 0.05 }) }])) as [Drawn];
    const reds = [0.15, 0.85].map((y) => colourAt(drawn, 0.5, y)[0]! > 128);
    expect(reds, name).toEqual(width > height ? [true, false] : [false, true]);
  }
});

test('a clip made for a tall video keeps what is near its top and its bottom in every shape, on its own ground', async ({
  page,
}) => {
  // Blue all over, with a white bar from side to side a tenth of the way from its top, and another as far from its bottom.
  await open(page);
  await page.locator('#files').setInputFiles('smoke/clips/tall.mp4');
  await expect(page.locator('.item')).toHaveCount(1);
  await every(page).click();
  await go(page, 10);
  expect((await project(page)).layers.flatMap(({ items }) => items).map(({ fit }) => fit)).toEqual(['fill']);
  /** The colour at the two bars, in the middle, and beside the picture half way down. */
  const at = async (name: string) => {
    const colours = await one(page, name).locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      const at = (x: number, y: number) => [...data.subarray((Math.floor(y * height) * width + Math.floor(x * width)) * 4)].slice(0, 3); // prettier-ignore
      return [at(0.5, 0.1), at(0.5, 0.9), at(0.5, 0.5), at(0.02, 0.5), at(0.98, 0.3)];
    }); // prettier-ignore
    return colours.map(([r, , b]) => (r! > 180 ? 'white' : b! > 100 && r! < 80 ? 'blue' : 'neither'));
  };
  for (const name of NAMES) await expect.poll(() => at(name), name).toEqual(['white', 'white', 'blue', 'blue', 'blue']);

  // One that is to cover the frame whatever is cut off does, and is told from the other in the details.
  await page.locator('.item').click();
  await expect(details(page).getByRole('button', { name: 'Fit every format' })).toHaveAttribute('aria-pressed', 'true');
  await details(page).getByRole('button', { name: 'Fill the frame' }).click();
  await expect.poll(() => at('Wide')).toEqual(['blue', 'blue', 'blue', 'blue', 'blue']);
  expect(await at('Tall')).toEqual(['white', 'white', 'blue', 'blue', 'blue']);
  await details(page).getByRole('button', { name: 'Show all of it' }).click();
  await expect.poll(() => at('Wide')).toEqual(['white', 'white', 'blue', 'neither', 'neither']);
});

test('it is placed as in the other shapes again, by the keyboard, and all of it can be undone', async ({ page }) => {
  await red(page);
  await shapeOf(page).selectOption('square');
  await page.locator('.item').click();
  await only(page).focus();
  await page.keyboard.press('Enter');
  await details(page).getByRole('button', { name: 'Fill the frame' }).click();
  const alone = await first(page);
  expect(alone.shapes).toEqual({ square: { place: { x: 0.5, y: 0.5, size: 1, turn: 0 }, fit: 'cover' } });
  expect(alone.fit).toBeUndefined();
  await expect(details(page).getByRole('button', { name: 'Fill the frame' })).toHaveAttribute('aria-pressed', 'true');
  await details(page).getByRole('button', { name: 'Place it as in the other formats' }).focus();
  await page.keyboard.press('Enter');
  expect('shapes' in (await first(page))).toBe(false);
  await expect(details(page).getByText('Placed by itself')).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await first(page)).toEqual(alone);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect('shapes' in (await first(page))).toBe(false);
});

for (const frame of [5, 25, 45])
  test(`each in the row is what the preview shows in that shape, at ${frame}, and pressing it goes there`, async ({
    page,
  }) => {
    const [thirty, webm, leaves, bricks] = (await open(page, 'thirty.mp4', 'thirty.webm', LEAVES, BRICKS)) as [string, string, string, string]; // prettier-ignore
    const corner = { place: { x: 0.8, y: 0.8, size: 0.4, turn: 0 } };
    await lay(
      page,
      [item('n101', 0, 20, video(thirty)), item('n102', 20, 20, video(webm))],
      [item('n103', 0, 40, { kind: 'image', media: leaves }, { ...corner, shapes: { tall: { place: { ...corner.place, y: 0.2 } } } }), item('n104', 40, 20, { kind: 'image', media: bricks })], // prettier-ignore
    );
    await go(page, frame);
    await every(page).focus();
    await page.keyboard.press('Enter');
    /** How far the small one is from what the large one shows, in the middle of each of many parts of them. */
    const off = (name: string) =>
      one(page, name).locator('canvas').evaluate(async (canvas: HTMLCanvasElement) => {
        const large = await window.cutup.pixels();
        const small = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        const at = ({ width, height, data }: typeof small | typeof large, x: number, y: number) => data[(Math.floor(y * height) * width + Math.floor(x * width)) * 4 + 1]!;
        let [sum, light] = [0, 0];
        for (let i = 0; i < 400; i++) {
          const [x, y] = [((i % 20) + 0.5) / 20, (Math.floor(i / 20) + 0.5) / 20];
          sum += Math.abs(at(small, x, y) - at(large, x, y));
          light += at(large, x, y);
        }
        // Nothing at all is not the same as nothing.
        return light ? sum / 400 : 255;
      }); // prettier-ignore
    for (const name of NAMES) {
      await one(page, name).focus();
      await page.keyboard.press('Enter');
      await expect(shapeOf(page)).toHaveValue(name.toLowerCase());
      await expect(one(page, name)).toHaveAttribute('aria-pressed', 'true');
      await expect(row(page).locator('[aria-pressed="true"]')).toHaveCount(1);
      await expect.poll(() => off(name), { message: name }).toBeLessThan(6);
    }
  });

test('the row waits while the video plays, comes back with the graphics card, and is gone once closed', async ({
  page,
}) => {
  const [id, leaves] = (await open(page, RED, LEAVES)) as [string, string];
  await lay(page, [item('n101', 0, 20, { kind: 'image', media: leaves }), item('n102', 20, 400, { kind: 'image', media: id })]); // prettier-ignore
  await go(page, 5);
  await every(page).click();
  await expect.poll(() => inRow(one(page, 'Wide'), 0.02, 0.02)).toBe(false);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#time')).toHaveText(/^0:0[1-9]/);
  expect(await redAt(page, 0.5, 0.5)).toEqual([false, false, false, false]);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect.poll(() => redAt(page, 0.5, 0.5)).toEqual([true, true, true, true]);
  // What is changed while the graphics card is away is seen once it is back.
  await page.evaluate(() => window.cutup.shaping.stage!.lose(300));
  await page.locator('.item').nth(1).focus();
  await page.keyboard.press('Delete');
  await go(page, 5);
  await expect.poll(() => redAt(page, 0.5, 0.5)).toEqual([false, false, false, false]);
  await every(page).click();
  await expect(row(page)).toBeHidden();
  await expect(page.locator('#sizes canvas')).toHaveCount(0);
  // Opened and closed at once, and opened again.
  for (let i = 0; i < 3; i++) await every(page).click();
  await expect(page.locator('#sizes canvas')).toHaveCount(4);
  await page.getByRole('button', { name: 'Undo' }).click();
  await go(page, 60);
  await expect.poll(() => redAt(page, 0.5, 0.5)).toEqual([true, true, true, true]);
});

for (const width of [1280, 375, 320])
  test(`the row fits at ${width} wide, each as high as the others`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await red(page);
    await every(page).click();
    await expect.poll(() => redAt(page, 0.5, 0.5)).toEqual([true, true, true, true]);
    const boxes = await row(page).locator('canvas').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect)); // prettier-ignore
    const heights = boxes.map(({ height }) => height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
    expect(boxes[0]!.left).toBeGreaterThanOrEqual(0);
    expect(boxes.at(-1)!.right).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    // There is still room for the picture itself.
    expect((await page.locator('#stage').boundingBox())!.height).toBeGreaterThan(100);
  });
