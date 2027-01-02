/** What moves so that what goes on can be followed: what the line is over, what an edit moved, and what is pointed at. */
import type { Page } from '@playwright/test';
import { BRICKS, expect, go, item, lay, LEAVES, open, project, test, video } from './app';

test.use({ viewport: { width: 1280, height: 800 }, contextOptions: { reducedMotion: 'no-preference' } });

const one = (page: Page, id: string) => page.locator(`.item[data-id="${id}"]`);
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/** Which of what is in the timeline goes from one place to another just now, by what it is that goes. */
const gliding = (page: Page) =>
  page.evaluate(() => document.getAnimations().flatMap((its) => its instanceof CSSTransition && ['left', 'width'].includes(its.transitionProperty) ? [its.transitionProperty] : [])); // prettier-ignore
const now = (page: Page) => page.locator('#rows .item.now').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.id)); // prettier-ignore
const lineAt = (page: Page) => page.locator('#line').evaluate((one) => new DOMMatrix((one as HTMLElement).style.transform).e); // prettier-ignore
/** Three images, one after another with nothing between them. */
async function three(page: Page): Promise<void> {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  const still = (media: string) => ({ kind: 'image', media }) as const;
  await lay(page, [item('n110', 0, 60, still(leaves)), item('n111', 60, 60, still(bricks)), item('n112', 120, 60, still(leaves))]); // prettier-ignore
}

test('what the line is over is marked, and no longer once it is past', async ({ page }) => {
  await three(page);
  for (const [frame, ids] of [
    [0, ['n110']],
    [59, ['n110']],
    [60, ['n111']],
    [179, ['n112']],
  ] as const) {
    await go(page, frame);
    expect(await now(page)).toEqual(ids);
  }
  // What an edit brings under it is marked at once.
  await go(page, 70);
  await one(page, 'n110').click();
  await go(page, 70);
  await page.evaluate(() => document.querySelector<HTMLElement>('.item[data-id="n110"]')!.focus());
  await page.keyboard.press('Shift+Delete');
  expect(await now(page)).toEqual(['n112']);
});

test('as it plays the line goes evenly, the script counts along, and the button says how loud it is', async ({
  page,
}) => {
  const [heard] = (await open(page, 'heard.mp4')) as [string];
  await lay(page, [item('n110', 0, 45, video(heard))]);
  await page.evaluate(() => {
    const was = window.cutup.project();
    const layers = was.layers.map((one) => ({ ...one, items: one.items.map((its) => ({ ...its, shot: 'n500' })) }));
    return window.cutup.load({ ...was, script: [{ id: 'n500', says: 'Something is said here', sees: '' }], layers });
  });
  await page.getByRole('tab', { name: 'Script' }).click();
  await expect(page.locator('.sight.now')).toHaveCount(1);
  await page.waitForFunction(() => window.cutup.playing.heard);
  await page.evaluate(() => {
    const kept = window as unknown as { seen: { at: number; loud: number; over: number }[] };
    kept.seen = [];
    const look = () => {
      const [line, play, sight] = ['#line', '#play', '.sight.now'].map((its) => document.querySelector<HTMLElement>(its)!); // prettier-ignore
      if (window.cutup.playing.on && sight) kept.seen.push({ at: new DOMMatrix(line!.style.transform).e, loud: Number(play!.style.getPropertyValue('--loud')), over: Number(sight.style.getPropertyValue('--over')) }); // prettier-ignore
      requestAnimationFrame(look);
    };
    look();
  });
  await press(page, 'Play');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const seen = await page.evaluate(() => (window as unknown as { seen: { at: number; loud: number; over: number }[] }).seen); // prettier-ignore
  expect(seen.length).toBeGreaterThan(5);
  const scale = (await one(page, 'n110').boundingBox())!.width / 45;
  // It is between two frames most of the time.
  expect(seen.filter(({ at }) => Math.abs(at / scale - Math.round(at / scale)) > 0.05).length).toBeGreaterThan(2);
  expect(Math.max(...seen.map(({ loud }) => loud))).toBeGreaterThan(0.05);
  expect(seen.at(-1)!.over).toBeGreaterThan(seen[0]!.over);
  // Held, it is right on its frame, and there is nothing to hear.
  await expect.poll(() => lineAt(page)).toBeCloseTo(44 * scale, 0);
  await expect(page.locator('#play')).toHaveCSS('--loud', '0.00');
});

test('what an edit moves glides to its place, and what is dragged or only seen from nearer does not', async ({
  page,
}) => {
  await three(page);
  await one(page, 'n110').click();
  const was = (await one(page, 'n112').boundingBox())!.x;
  await page.keyboard.press('Shift+Delete');
  expect(await gliding(page)).toContain('left');
  // It comes to where it is to be, and the way is over.
  await expect.poll(() => gliding(page)).toEqual([]);
  await expect(page.locator('#rows')).not.toHaveClass(/glides/);
  expect((await one(page, 'n112').boundingBox())!.x).not.toBe(was);
  await press(page, 'Zoom in');
  expect(await gliding(page)).toEqual([]);
  const box = (await one(page, 'n112').boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 30);
  await page.mouse.down();
  for (const by of [60, 90]) {
    await page.mouse.move(box.x + by, box.y + 30);
    expect(await gliding(page)).toEqual([]);
  }
  await page.mouse.up();
});

test('an item is seen to come once, and not again as it goes to another layer', async ({ page }) => {
  await three(page);
  await expect(page.locator('.item.comes')).toHaveCount(0);
  await one(page, 'n112').click();
  await page.keyboard.press('Shift+ArrowUp');
  expect((await project(page)).layers.filter(({ items }) => items.length)).toHaveLength(1);
  await press(page, 'Add picture layer');
  await one(page, 'n112').click();
  await page.keyboard.press('Shift+ArrowUp');
  expect((await project(page)).layers.filter(({ items }) => items.length)).toHaveLength(2);
  expect(await page.evaluate(() => document.getAnimations().filter((its) => its instanceof CSSAnimation && its.animationName === 'grows').length)).toBe(0); // prettier-ignore
});

test('the ruler says where a press would go to, and a press goes there', async ({ page }) => {
  await three(page);
  const ghost = page.locator('.ghost');
  await expect(ghost).toBeHidden();
  const ruler = (await page.locator('#ruler').boundingBox())!;
  await page.mouse.move(ruler.x + 300, ruler.y + 10);
  await expect(ghost).toBeVisible();
  const says = (await ghost.textContent())!;
  expect(says).toMatch(/^0:0\d\.\d$/);
  await page.mouse.down();
  await expect(ghost).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('#time')).toHaveText(new RegExp(`^${says} of`));
  await page.mouse.move(ruler.x + 300, ruler.y + 200);
  await expect(ghost).toBeHidden();
  // Past the end of the video it is at its last frame, as the line would be.
  await page.mouse.move(ruler.x + ruler.width - 300, ruler.y + 10);
  await page.mouse.move(Math.min(1270, ruler.x + ruler.width - 4), ruler.y + 10);
  const last = (await ghost.textContent())!;
  expect(last).not.toBe(says);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('#time')).toHaveText(new RegExp(`^${last} of`));
  expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBe(179);
});

test('a video is looked through by going over its picture', async ({ page }) => {
  await open(page, 'thirty.mp4');
  const canvas = page.locator('#bin canvas');
  // Beside the line that says where it is, which is at one end or the other.
  const sum = () => canvas.evaluate((one: HTMLCanvasElement) => one.getContext('2d')!.getImageData(20, 0, 150, one.height).data.reduce((sum, dot, i) => (sum * 31 + dot * (i % 7)) % 1e9, 0)); // prettier-ignore
  const empty = await canvas.evaluate((one: HTMLCanvasElement) => one.getContext('2d')!.getImageData(96, 54, 1, 1).data[3]); // prettier-ignore
  if (!empty) await expect.poll(() => canvas.evaluate((one: HTMLCanvasElement) => one.getContext('2d')!.getImageData(96, 54, 1, 1).data[3])).toBe(255); // prettier-ignore
  await page.waitForTimeout(500);
  const still = await sum();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + 20);
  const first = await sum();
  await page.mouse.move(box.x + box.width - 4, box.y + 20);
  const last = await sum();
  expect(new Set([still, first, last]).size).toBe(3);
  await page.mouse.move(box.x + box.width + 200, box.y + 20);
  await expect.poll(sum).toBe(still);
});

test('for whoever asked for less motion nothing glides, and the line is followed all the same', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await three(page);
  await one(page, 'n110').click();
  await page.keyboard.press('Shift+Delete');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await press(page, 'Projects');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.keyboard.press('Escape');
  expect(await page.locator('#play').evaluate((its) => getComputedStyle(its, '::after').content)).toBe('none');
  await go(page, 70);
  expect(await now(page)).toEqual(['n112']);
});
