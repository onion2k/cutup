/** The points of movement of what is chosen, on the timeline: seen, gone to, moved and taken out, by the mouse and by a key. */
import type { Page } from '@playwright/test';
import { allMarks } from '../src/core/motion';
import type { Item } from '../src/core/project';
import { BRICKS, expect, go, item, lay, LEAVES, open, project, talk, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const PLACE = { x: 0.5, y: 0.5, size: 1, turn: 0 };
const goes = (...points: [at: number, x: number][]): Partial<Item> => ({
  place: { ...PLACE, x: points.map(([at, value]) => ({ at, value, ease: 'soft' })) },
});
const THREE = goes([0, 0.4], [60, 0.5], [90, 0.6]);
/** Leaves from the start for four seconds, moving as is said, and what else there is on its layer. */
async function begin(page: Page, more: Partial<Item>, at = 0, ...others: [number, Partial<Item>][]): Promise<void> {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  const rest = others.map(([at, more], i) => item(`n${102 + i}`, at, 120, { kind: 'image', media: bricks }, more));
  await lay(page, [item('n101', at, 120, { kind: 'image', media: leaves }, more), ...rest]);
}
const its = (page: Page, i = 0) => page.locator('#timeline .item').nth(i);
const marks = (page: Page) => page.locator('#timeline [data-mark]');
const said = (page: Page) => page.locator('#said');
const line = async (page: Page) => Number(await page.locator('#ruler').getAttribute('aria-valuenow'));
const itemOf = async (page: Page, i = 0) => (await project(page)).layers[0]!.items[i]!;
/** At which frames the marks are on the page, and at which there are points. The two are never to differ. */
async function frames(page: Page): Promise<number[]> {
  // Both in one go, as a drag may be going on by itself meanwhile.
  const [seen, of] = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('#timeline [data-mark]')];
    return [all.map((one) => Number(one.dataset.mark)), window.cutup.project().layers[0]!.items[0]!] as const;
  });
  expect(seen).toEqual(allMarks(of, 'wide'));
  return seen;
}
const lit = (page: Page) =>
  page.locator('#timeline [data-mark].on').evaluateAll((all: HTMLElement[]) => all.map((one) => one.dataset.mark));
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const each = async (page: Page) => (await its(page).boundingBox())!.width / (await itemOf(page)).lasts;
/** Takes hold of a mark and goes so many frames along, without letting go of it. */
async function pull(page: Page, mark: number, by: number): Promise<void> {
  const { x, y, width, height } = (await page.locator(`#timeline [data-mark="${mark}"]`).boundingBox())!;
  const [from, wide] = [x + width / 2, await each(page)];
  await page.mouse.move(from, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(from + by * wide, y + height / 2, { steps: 6 });
}
const choose = (page: Page, i = 0) => its(page, i).click({ position: { x: 150, y: 10 } });

test('the points of what is chosen are on it, and a press on one goes there', async ({ page }) => {
  await begin(page, THREE, 0, [130, goes([20, 0.4], [50, 0.6])]);
  await expect(marks(page)).toHaveCount(0);
  await go(page, 30);
  await choose(page);
  expect(await frames(page)).toEqual([0, 60, 90]);
  expect(await lit(page)).toEqual([]);
  for (const at of [60, 90, 0]) {
    await page.locator(`[data-mark="${at}"]`).click();
    await expect.poll(() => line(page)).toBe(at);
    await expect.poll(() => lit(page)).toEqual([String(at)]);
  }
  await expect(its(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(undo(page)).toBeDisabled();
  // The middle of each is where the line is at that moment, but for one beside an end.
  const [box, mark] = [(await its(page).boundingBox())!, (await page.locator('[data-mark="60"]').boundingBox())!];
  expect(mark.x + mark.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
  expect(mark.width).toBeGreaterThanOrEqual(16);
  // Only what is chosen has them, and only where it is so alone.
  await its(page, 1).click({ position: { x: 150, y: 10 } });
  await expect(marks(page)).toHaveCount(2);
  await expect(its(page).locator('[data-mark]')).toHaveCount(0);
  await its(page).click({ position: { x: 150, y: 10 }, modifiers: ['Shift'] });
  await expect(marks(page)).toHaveCount(0);
});

test('one that begins later has its marks by the moments of the video', async ({ page }) => {
  await begin(page, THREE, 45);
  await choose(page);
  await page.locator('[data-mark="60"]').click();
  await expect.poll(() => line(page)).toBe(105);
  await pull(page, 60, 12);
  await page.mouse.up();
  expect(await frames(page)).toEqual([0, 72, 90]);
  expect(await line(page)).toBe(117);
  await expect(said(page)).toHaveText('Point at 3 seconds 27 frames');
});

test('one is dragged by the mouse, as one step back, and Escape puts it and the line back', async ({ page }) => {
  await begin(page, THREE);
  await go(page, 10);
  await choose(page);
  await pull(page, 60, -20);
  expect(await frames(page)).toEqual([0, 40, 90]);
  await expect.poll(() => line(page)).toBe(40);
  expect(await lit(page)).toEqual(['40']);
  await page.keyboard.press('Escape');
  expect(await frames(page)).toEqual([0, 60, 90]);
  await expect.poll(() => line(page)).toBe(10);
  // What the pointer still does after that is nothing.
  await page.mouse.move(700, 700);
  await page.mouse.up();
  expect(await frames(page)).toEqual([0, 60, 90]);
  await expect(undo(page)).toBeDisabled();

  await pull(page, 60, -20);
  await page.mouse.up();
  expect(await frames(page)).toEqual([0, 40, 90]);
  expect(await line(page)).toBe(40);
  await expect(said(page)).toHaveText('Point at 1 second 10 frames');
  expect((await itemOf(page)).place.x).toMatchObject([{ value: 0.4 }, { at: 40, value: 0.5 }, { value: 0.6 }]);
  await undo(page).click();
  expect(await frames(page)).toEqual([0, 60, 90]);
  await expect(undo(page)).toBeDisabled();
});

test('one goes past another but never on it, and no farther than its item', async ({ page }) => {
  await begin(page, THREE);
  await choose(page);
  await pull(page, 60, 29);
  expect(await frames(page)).toEqual([0, 89, 90]);
  const { x, y, width } = (await its(page).boundingBox())!;
  await page.mouse.move(x + (width * 90) / 120, y + 45);
  expect(await frames(page)).toEqual([0, 89, 90]);
  await page.mouse.move(x + (width * 100) / 120, y + 45);
  expect(await frames(page)).toEqual([0, 90, 100]);
  await page.mouse.move(x + width + 200, y + 45);
  expect(await frames(page)).toEqual([0, 90, 119]);
  await page.mouse.up();
  expect(await line(page)).toBe(119);
  await pull(page, 90, -400);
  await page.mouse.up();
  // The first frame has one, so it stays where there was room for it last.
  const [first, second] = await frames(page);
  expect(first).toBe(0);
  expect(second).toBeLessThan(90);
});

test('an item with a point at either end is trimmed by its edges, and dragged between its points', async ({ page }) => {
  await begin(page, goes([0, 0.4], [60, 0.5], [119, 0.6]));
  await choose(page);
  const span = async () => (({ at, lasts }) => [at, lasts])(await itemOf(page));
  const drag = async (at: number, y: number, by: number) => {
    const box = (await its(page).boundingBox())!;
    const wide = await each(page);
    await page.mouse.move(box.x + at, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + at + by * wide, box.y + y, { steps: 5 });
    await page.mouse.up();
  };
  const { width, height } = (await its(page).boundingBox())!;
  // At all heights of it, the lowest of which is where the marks are.
  for (const y of [8, height / 2, height - 8]) {
    await drag(4, y, 15);
    expect(await span()).toEqual([15, 105]);
    await undo(page).click();
    await drag(width - 4, y, -15);
    expect(await span()).toEqual([0, 105]);
    await undo(page).click();
  }
  expect(await frames(page)).toEqual([0, 60, 119]);
  await drag(width / 4, height - 8, 40);
  expect(await span()).toEqual([40, 120]);
  expect(await frames(page)).toEqual([0, 60, 119]);
});

test('those that a transition lies over are above it, and are pressed there', async ({ page }) => {
  await begin(page, goes([10, 0.4], [60, 0.5], [105, 0.6]), 0, [90, {}]);
  await choose(page);
  await page.locator('[data-mark="105"]').click();
  await expect.poll(() => line(page)).toBe(105);
  await pull(page, 105, -5);
  await page.mouse.up();
  expect(await frames(page)).toEqual([10, 60, 100]);
  await page.locator('#timeline .join').click();
  await expect(page.locator('#timeline .join')).toHaveAttribute('aria-pressed', 'true');
  await expect(marks(page)).toHaveCount(0);
});

test('two that crowd at the start are told apart from near by', async ({ page }) => {
  await begin(page, goes([0, 0.4], [1, 0.5], [60, 0.6]));
  await choose(page);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await go(page, 0);
  for (const at of [1, 0]) {
    await page.locator(`[data-mark="${at}"]`).click();
    await expect.poll(() => line(page)).toBe(at);
  }
});

test('one that is dragged past what is in sight has the timeline go on', async ({ page }) => {
  await begin(page, goes([0, 0.4], [20, 0.5]));
  await choose(page);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await go(page, 0);
  const { x, y } = (await page.locator('[data-mark="20"]').boundingBox())!;
  const { x: left, width } = (await page.locator('#scroll').boundingBox())!;
  await page.mouse.move(x + 8, y + 10);
  await page.mouse.down();
  await page.mouse.move(left + width - 5, y + 10, { steps: 5 });
  await expect.poll(() => frames(page), { timeout: 10_000 }).toEqual([0, 119]);
  await page.mouse.up();
  expect(await line(page)).toBe(119);
});

test('K puts a point at the line and takes it out, and says why where it cannot', async ({ page }) => {
  await begin(page, {}, 30);
  await choose(page);
  await go(page, 50);
  await page.keyboard.press('k');
  expect(await frames(page)).toEqual([20]);
  expect(await lit(page)).toEqual(['20']);
  await expect(said(page)).toHaveText('Point put at 1 second 20 frames');
  await go(page, 70);
  await page.keyboard.press('Shift+K');
  expect(await frames(page)).toEqual([20, 40]);
  await expect(its(page)).toBeFocused();
  await page.keyboard.press('k');
  expect(await frames(page)).toEqual([20]);
  await expect(said(page)).toHaveText('Point taken out at 2 seconds 10 frames');
  await undo(page).click();
  expect(await frames(page)).toEqual([20, 40]);

  await go(page, 10);
  await its(page).focus();
  await page.keyboard.press('k');
  const status = page.locator('#status');
  await expect(status).toHaveText('The line has to be over the item to put a point of movement there.');
  expect(await frames(page)).toEqual([20, 40]);
  await go(page, 60);
  await page.keyboard.press('k');
  await expect(status).toBeEmpty();
  expect(await frames(page)).toEqual([20, 30, 40]);

  await page.getByLabel('Add files').setInputFiles(talk('5555555555'));
  const sound = page.locator('#timeline .item', { hasText: 'Talk' });
  await sound.click();
  await page.keyboard.press('k');
  await expect(status).toHaveText('A sound has no movement to put a point of.');
});

test('K has a movement that is ready-made become points, and keeps the one at the line', async ({ page }) => {
  const size = [{ at: 0, value: 1, ease: 'straight' }, { at: 120, value: 1.5, ease: 'straight' }] as const; // prettier-ignore
  await begin(page, { place: { ...PLACE, size } });
  await choose(page);
  expect(await frames(page)).toEqual([]);
  await go(page, 40);
  await page.keyboard.press('k');
  expect(await frames(page)).toEqual([0, 40, 119]);
  await undo(page).click();
  expect((await itemOf(page)).place.size).toEqual(size);
  await go(page, 0);
  await its(page).focus();
  await page.keyboard.press('k');
  expect(await frames(page)).toEqual([0, 119]);
});

test('the mark the line is at is filled as it plays', async ({ page }) => {
  await begin(page, goes(...Array.from({ length: 50 }, (_, i) => [i + 30, i / 100] as [number, number])));
  await choose(page);
  await page.keyboard.press('Space');
  await expect.poll(() => lit(page)).toHaveLength(1);
  await expect.poll(() => line(page)).toBeGreaterThan(90);
  expect(await lit(page)).toEqual([]);
});

test.describe('by a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });
  test('one is pressed to go there, and is large enough for it', async ({ page }) => {
    await begin(page, THREE);
    const { x, y } = (await its(page).boundingBox())!;
    await page.touchscreen.tap(x + 60, y + 12);
    await expect(marks(page)).toHaveCount(3);
    const mark = (await page.locator('[data-mark="60"]').boundingBox())!;
    expect(mark.height).toBe(44);
    expect(mark.width).toBeGreaterThanOrEqual(24);
    await page.touchscreen.tap(mark.x + mark.width / 2, mark.y + 30);
    await expect.poll(() => line(page)).toBe(60);
    expect(await frames(page)).toEqual([0, 60, 90]);
  });
});
