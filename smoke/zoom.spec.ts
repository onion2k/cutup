/** Going in to a part of a clip: its box drawn on the picture, changed there, in the details and on the timeline, by all that it can be done with. */
import type { Page } from '@playwright/test';
import { gradeBy } from '../src/core/grading';
import type { FrameId } from '../src/core/project';
import { expect, go, item, lay, open, preview, project, svg, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

/** A picture with one thing in it that has its colour, which is the box that is drawn in all of these. */
const [X, Y, W, H] = [0.625, 0.5, 0.25, 0.3333];
const ONE = svg(
  '<rect width="320" height="180" fill="#174"/><rect x="200" y="90" width="80" height="60" fill="#f0f"/>',
);
async function begin(page: Page, frame: FrameId = 'wide', more = {}) {
  const [media] = (await open(page, ONE)) as [string];
  await lay(page, [item('n101', 30, 300, { kind: 'image', media }, more)]);
  if (frame !== 'wide') await page.evaluate((frame) => window.cutup.load({ ...window.cutup.project(), frame }), frame);
}
const its = (page: Page) => page.locator('#timeline .item');
const choose = (page: Page) => its(page).click({ position: { x: 150, y: 10 } });
const zooms = async (page: Page) => (await project(page)).layers[0]!.items[0]!.zooms ?? [];
const line = async (page: Page) => Number(await page.locator('#ruler').getAttribute('aria-valuenow'));
const begins = (page: Page) => page.getByRole('button', { name: 'Zoom in on a part' });
const layer = (page: Page) => page.locator('#drawing');
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true });
const row = (page: Page, nth: number, name: string) =>
  page.getByRole('group', { name: `Zoom ${nth}` }).getByRole('spinbutton', { name });
/** Where a spot of the clip is on the page, as it lies while a box is drawn. */
async function spot(page: Page, x: number, y: number) {
  const on = (await layer(page).locator('.on').boundingBox())!;
  return [on.x + x * on.width, on.y + y * on.height] as const;
}
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number], up = true) {
  await page.mouse.move(...(await spot(page, ...from)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, ...to)), { steps: 5 });
  if (up) await page.mouse.up();
}
/** How much of the picture across and down that one thing goes over, and where its middle is. */
async function seen(page: Page, frame?: number) {
  const { width, height, data } = await preview(page, frame ?? (await line(page)));
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (data[at]! < 200 || data[at + 1]! > 60 || data[at + 2]! < 200) continue;
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    }
  return { wide: (right - left + 1) / width, high: (bottom - top + 1) / height, form: (right - left + 1) / (bottom - top + 1) };
} // prettier-ignore
const near = async (page: Page, box: readonly number[], nth = 0, by = 0.01) => {
  const now = (await zooms(page))[nth]!.box;
  box.forEach((one, i) => expect(Math.abs(now[i]! - one), `${now.join()} for ${box.join()}`).toBeLessThan(by));
};

for (const frame of ['wide', 'tall', 'square', 'portrait'] as const)
  test(`what a box is drawn round fills the picture, ${frame}, and it goes out again`, async ({ page }) => {
    await begin(page, frame);
    await go(page, 90);
    await choose(page);
    const before = await seen(page);
    await begins(page).click();
    await expect(layer(page)).toBeFocused();
    await drag(page, [X, Y], [X + W, Y + H]);
    await expect(layer(page)).toHaveCount(0);
    await near(page, [X, Y, W, H]);
    expect(await zooms(page)).toMatchObject([{ at: 60, lasts: 90 }]);
    // It is where the box is wholly there: 21 frames on.
    await expect.poll(() => line(page)).toBe(111);
    const there = await seen(page);
    expect(Math.max(there.wide, there.high)).toBeGreaterThan(0.95);
    // All of it is there to see, as it still has its form.
    expect(there.form).toBeCloseTo(80 / 60, 1);
    expect(await seen(page, 90)).toEqual(before);
    expect(await seen(page, 180)).toEqual(before);
    await undo(page).click();
    expect(await zooms(page)).toEqual([]);
  });

test('by the keyboard alone: a box in the middle, moved and made larger, and put away', async ({ page }) => {
  await begin(page);
  await go(page, 90);
  await choose(page);
  await its(page).press('z');
  await expect(layer(page)).toBeFocused();
  await expect(layer(page).locator('.box')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(layer(page).locator('.box')).toBeVisible();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+-');
  expect(await zooms(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(layer(page)).toHaveCount(0);
  await expect(its(page)).toBeFocused();
  await expect(undo(page)).toBeDisabled();
  await page.keyboard.press('z');
  await expect(layer(page)).toBeFocused();
  for (const key of ['ArrowRight', 'Shift+ArrowRight', 'ArrowDown', 'Shift+-', 'Enter']) await page.keyboard.press(key);
  await expect(layer(page)).toHaveCount(0);
  await expect(its(page)).toBeFocused();
  // From 0.3 and 0.4 wide: a tenth across, a hundredth down, and a tenth less at each side.
  await near(page, [0.5, 0.41, 0.2, 0.2], 0, 0.001);
  // In one that is there the same key has its box, and each press of an arrow changes it.
  await expect.poll(() => line(page)).toBe(111);
  await page.keyboard.press('z');
  await expect(layer(page)).toBeFocused();
  await page.keyboard.press('Shift+ArrowLeft');
  await near(page, [0.4, 0.41, 0.2, 0.2], 0, 0.001);
  await page.keyboard.press('Control+z');
  await near(page, [0.5, 0.41, 0.2, 0.2], 0, 0.001);
  await page.keyboard.press('Enter');
  await expect(layer(page)).toHaveCount(0);
});

test('one that is there has its box on all of its clip, to be moved, pulled and drawn anew', async ({ page }) => {
  await begin(page, 'wide', { zooms: [{ id: 'n50', at: 60, lasts: 90, box: [X, Y, W, H] }] });
  await choose(page);
  const at = await seen(page, 111);
  expect(at.high).toBeGreaterThan(0.95);
  await expect(page.locator('#handles .box')).toHaveCount(0);
  const one = page.getByRole('button', { name: 'Zoom 1', exact: true });
  await one.click();
  await expect(layer(page).locator('.box')).toBeVisible();
  await expect(one).toHaveAttribute('aria-pressed', 'true');
  // Without its zoom, as there is nothing else to draw on.
  await expect.poll(async () => (await seen(page)).wide).toBeCloseTo(W, 1);
  await drag(page, [0.7, 0.6], [0.5, 0.4]);
  await near(page, [X - 0.2, Y - 0.2, W, H]);
  // By a corner the one across from it stays.
  await drag(page, [X - 0.2, Y - 0.2], [0.1, 0.1]);
  await near(page, [0.1, 0.1, 0.575, 0.5333]);
  // Anywhere else another is begun, and no farther than the clip goes.
  await drag(page, [0.9, 0.9], [0.7, 1.3]);
  await near(page, [0.7, 0.9, 0.2, 0.1]);
  // A press alone changes nothing.
  await page.mouse.click(...(await spot(page, 0.2, 0.2)));
  await near(page, [0.7, 0.9, 0.2, 0.1]);
  await drag(page, [0.2, 0.2], [0.5, 0.5], false);
  await near(page, [0.2, 0.2, 0.3, 0.3]);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await near(page, [0.7, 0.9, 0.2, 0.1]);
  await page.keyboard.press('Control+z');
  await near(page, [0.1, 0.1, 0.575, 0.5333]);
  // To play puts it away, and so does choosing something else.
  await layer(page).getByRole('button', { name: 'Done' }).click();
  await expect(layer(page)).toHaveCount(0);
  await one.click();
  await expect(layer(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(layer(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await one.click();
  await expect(layer(page)).toHaveCount(1);
  await page.evaluate(() => window.cutup.editor.choose(undefined));
  await expect(layer(page)).toHaveCount(0);
});

test('a clip with an effect, in a video with a look, has its handles and can be zoomed in on', async ({ page }) => {
  await begin(page, 'wide', { effects: [{ id: 'Pixelate', settings: {}, strength: 0.1 }] });
  await page.evaluate((grade) => window.cutup.load({ ...window.cutup.project(), grade }), gradeBy('golden'));
  await go(page, 90);
  await choose(page);
  await expect(page.locator('#handles .box')).toBeVisible();
  await begins(page).click();
  await expect(layer(page)).toBeFocused();
  await drag(page, [X, Y], [X + W, Y + H]);
  await near(page, [X, Y, W, H]);
});

test('a box is right on a clip that is turned, smaller and off to a side', async ({ page }) => {
  await begin(page, 'wide', { place: { x: 0.6, y: 0.45, size: 0.7, turn: 90 } });
  await go(page, 90);
  await choose(page);
  await begins(page).click();
  await expect(layer(page)).toBeFocused();
  // Turned by a quarter, what is right is down: the box round the same thing, by where that is on the page.
  const on = (await layer(page).locator('.on').boundingBox())!;
  const at = (x: number, y: number) => [on.x + (1 - y) * on.width, on.y + x * on.height] as const;
  await page.mouse.move(...at(X, Y));
  await page.mouse.down();
  await page.mouse.move(...at(X + W, Y + H), { steps: 5 });
  await page.mouse.up();
  await near(page, [X, Y, W, H], 0, 0.015);
  await expect.poll(() => line(page)).toBe(111);
  const there = await seen(page);
  expect(there.high).toBeGreaterThan(0.95);
  expect(there.form).toBeCloseTo(60 / 80, 1);
});

test('when it is there is set in its rows, and it is taken out there', async ({ page }) => {
  await begin(page);
  await go(page, 90);
  await choose(page);
  for (const from of [90, 200]) {
    await go(page, from);
    await begins(page).click();
    await expect(layer(page)).toBeFocused();
    await drag(page, [X, Y], [X + W, Y + H]);
    await expect(layer(page)).toHaveCount(0);
  }
  await expect(row(page, 2, 'Zooms in at')).toHaveValue('6.67');
  await row(page, 1, 'For').fill('2');
  await row(page, 1, 'For').press('Enter');
  await row(page, 1, 'Zooms in at').fill('4');
  await row(page, 1, 'Zooms in at').press('Enter');
  expect(await zooms(page)).toMatchObject([{ at: 90, lasts: 60 }, { at: 170, lasts: 90 }]); // prettier-ignore
  // No farther than up to the next.
  await row(page, 1, 'For').fill('60');
  await row(page, 1, 'For').press('Enter');
  await expect(row(page, 1, 'For')).toHaveValue('2.67');
  // It is a small picture, shown much larger.
  await expect(page.getByText(/times as large as it was made/).first()).toBeVisible();
  await page.getByRole('group', { name: 'Zoom 1' }).getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('group', { name: 'Zoom 2' })).toHaveCount(0);
  expect(await zooms(page)).toMatchObject([{ at: 170 }]);
  await undo(page).click();
  await expect(row(page, 1, 'Zooms in at')).toHaveValue('4');
  // Where there is one already another cannot begin, and the button has the box of that.
  await go(page, 130);
  await begins(page).click();
  await expect(page.getByRole('button', { name: 'Zoom 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await go(page, 10);
  await begins(page).click();
  await expect(page.getByText('There is no room for a zoom here')).toBeVisible();
  await expect(layer(page)).toHaveCount(0);
});

test('it is a bar on its clip in the timeline, moved and made longer there', async ({ page }) => {
  await begin(page, 'wide', { zooms: [{ id: 'n50', at: 60, lasts: 90, box: [X, Y, W, H] }] });
  const bar = page.locator('#timeline [data-zoom]');
  await expect(bar).toHaveCount(0);
  await choose(page);
  await expect(bar).toHaveCount(1);
  const wide = (await its(page).boundingBox())!.width / 300;
  const pull = async (part: 'middle' | 'start' | 'end', by: number) => {
    const { x, y, width, height } = (await bar.boundingBox())!;
    const from = { middle: x + width / 2, start: x + 2, end: x + width - 2 }[part];
    await page.mouse.move(from, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(from + by * wide, y + height / 2, { steps: 6 });
  };
  await pull('middle', 30);
  await page.mouse.up();
  expect(await zooms(page)).toMatchObject([{ at: 90, lasts: 90 }]);
  await pull('start', -40);
  await page.mouse.up();
  expect(await zooms(page)).toMatchObject([{ at: 50, lasts: 130 }]);
  await pull('end', 20);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await zooms(page)).toMatchObject([{ at: 50, lasts: 130 }]);
  await pull('end', 20);
  await page.mouse.up();
  expect(await zooms(page)).toMatchObject([{ at: 50, lasts: 150 }]);
  await undo(page).click();
  expect(await zooms(page)).toMatchObject([{ at: 50, lasts: 130 }]);
  // The clip itself has not been moved by any of it.
  expect((await project(page)).layers[0]!.items[0]).toMatchObject({ at: 30, lasts: 300 });
  await bar.click();
  await expect(layer(page).locator('.box')).toBeVisible();
});

test('a card, a sound and nothing at all have none, which the key says', async ({ page }) => {
  await page.evaluate(() => window.cutup.load({ ...window.cutup.project(), layers: [{ id: 'n1', kind: 'picture', items: [{ id: 'n2', at: 0, lasts: 90, what: { kind: 'title', card: 'title', text: 'Hello' } as never, place: { x: 0.5, y: 0.5, size: 1, turn: 0 }, opacity: 1, volume: 1, effects: [] }] }] })); // prettier-ignore
  await its(page).click();
  await expect(begins(page)).toHaveCount(0);
  await its(page).press('z');
  await expect(page.getByText('There is no picture or video here to zoom in on.')).toBeVisible();
  await expect(layer(page)).toHaveCount(0);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });
  test('a box is drawn and the page stays where it is', async ({ page }) => {
    await begin(page);
    await go(page, 90);
    await its(page).tap({ position: { x: 150, y: 10 } });
    await page.getByRole('tab', { name: 'Details' }).tap();
    await begins(page).tap();
    await expect(layer(page)).toHaveCount(1);
    await expect(layer(page)).toBeInViewport({ ratio: 0.9 });
    const client = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', [x, y] = [0, 0]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const was = await page.evaluate(() => scrollY);
    const [from, to] = [await spot(page, X, Y), await spot(page, X + W, Y + H)];
    await touch('touchStart', [...from]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5]); // prettier-ignore
    await touch('touchEnd');
    await expect(layer(page)).toHaveCount(0);
    await near(page, [X, Y, W, H], 0, 0.02);
    expect(await page.evaluate(() => scrollY)).toBe(was);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
