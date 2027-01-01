/** The beats of music: found once it is on the timeline, marked there, and what is cut, trimmed and moved falls on them. */
import type { Page } from '@playwright/test';
import { evenly, played, wavOf } from '../test/beating';
import { BRICKS, expect, go, LEAVES, project, settings, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const HERTZ = 16_000;
/** Two beats a second from half a second on, the third of them the first of a bar. Its name is what it is known by on the timeline. */
const song = (name = 'Song.wav', at = evenly(120, 0.5, 19)) => ({ name, mimeType: 'audio/wav', buffer: wavOf(played({ at, bar: 2 }, 20, HERTZ), HERTZ) }); // prettier-ignore
const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const PICTURES = [picture('Leaves.svg', LEAVES), picture('Bricks.svg', BRICKS)];
const add = (page: Page, ...files: ReturnType<typeof picture>[]) => page.getByLabel('Add files').setInputFiles(files);
const on = (page: Page, name: string) => page.locator('.item', { hasText: name });
const beats = async (page: Page) => (await project(page)).media.find(({ kind }) => kind === 'sound')?.beats;
const heard = (page: Page) => expect.poll(async () => !!(await beats(page))).toBe(true);
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const line = (page: Page) => page.locator('#ruler').getAttribute('aria-valuenow').then(Number);
const Bricks = async (page: Page) => {
  const { media, layers } = await project(page);
  const { id } = media.find(({ name }) => name === 'Bricks.svg')!;
  return layers.flatMap(({ items }) => items).find(({ what }) => 'media' in what && what.media === id)!;
};
/** Two pictures of four seconds each, one becoming the other over the last of the first, with the song under them. */
async function begin(page: Page) {
  await add(page, ...PICTURES);
  await expect(page.locator('.item')).toHaveCount(2);
  await add(page, song());
  await heard(page);
}
/** How many pixels a frame is, by how wide an item of so many is. */
const scale = async (page: Page) => (await on(page, 'Bricks').boundingBox())!.width / (await Bricks(page)).lasts;
/** Where a beat is, to the nearest frame, as one may be found a hundredth of a second off. */
const isBeat = (frame: number) => expect(Math.abs(frame / 15 - Math.round(frame / 15)) * 15).toBeLessThanOrEqual(1);

test('music is listened to as it comes, and says how fast it goes, which is no step back', async ({ page }) => {
  await begin(page);
  await on(page, 'Song').click();
  await expect(details(page)).toContainText('120 a minute');
  const its = (await beats(page))!;
  expect(its.at.length).toBeGreaterThan(30);
  expect(Math.abs(its.at[0]! - 1500)).toBeLessThan(40);
  expect(its.bar % 4).toBe(2);
  // Undone, the music is gone, and not what was found in it alone.
  await page.locator('#undo').click();
  await expect(page.locator('.item')).toHaveCount(2);
  await page.locator('#redo').click();
  await expect.poll(async () => (await beats(page))?.at.length).toBe(its.at.length);
});

test('they are counted otherwise on the page of settings, a step each', async ({ page }) => {
  await begin(page);
  await on(page, 'Song').click();
  const was = (await beats(page))!;
  await page.getByRole('button', { name: 'More settings' }).click();
  const rows = settings(page).getByRole('group', { name: 'Beats' });
  await rows.getByRole('button', { name: 'Half as many' }).click();
  await expect(rows).toContainText('60 a minute');
  await rows.getByRole('button', { name: 'Twice as many' }).click();
  await rows.getByRole('button', { name: 'Start bars a beat later' }).click();
  expect((await beats(page))!.bar % 4).toBe((was.bar + 1) % 4);
  for (let k = 0; k < 3; k++) await page.locator('#undo').click({ force: true });
  expect(await beats(page)).toEqual(was);
});

test('an end that is dragged falls on a beat, which a line shows, and does not with Snap off', async ({ page }) => {
  await begin(page);
  const by = await scale(page);
  const drag = async (frames: number, held: () => Promise<void>) => {
    const { x, y, width, height } = (await on(page, 'Bricks').boundingBox())!;
    await page.mouse.move(x + width - 3, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width - 3 + frames * by, y + height / 2, { steps: 4 });
    await held();
    await page.mouse.up();
  };
  const ends = async () => (await Bricks(page)).at + (await Bricks(page)).lasts;
  const was = await ends();
  // To a frame past a beat, which is nearer than it catches from.
  const beat = Math.floor((was - 40) / 15) * 15;
  const pulse = page.locator('.pulse');
  await drag(beat + 1 - was, async () => {
    await expect(pulse).toBeVisible();
    const [at, song] = [(await pulse.boundingBox())!.x, (await on(page, 'Song').boundingBox())!.x];
    expect(Math.abs((at - song) / by - beat)).toBeLessThanOrEqual(1.5);
  });
  isBeat(await ends());
  expect(Math.abs((await ends()) - beat)).toBeLessThanOrEqual(1);
  await expect(pulse).toBeHidden();
  await page.locator('#undo').click();
  await page.getByRole('button', { name: 'Snap' }).click();
  await drag(beat + 4 - was, () => expect(pulse).toBeHidden());
  expect(Math.abs((await ends()) - beat - 4)).toBeLessThanOrEqual(1);
});

test('the line goes from beat to beat by a key, for a cut to be made there', async ({ page }) => {
  await begin(page);
  const by = await scale(page);
  await on(page, 'Bricks').click();
  await go(page, 100);
  await expect.poll(() => line(page)).toBe(100);
  await on(page, 'Bricks').focus();
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 105)).toBeLessThanOrEqual(1);
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 120)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Shift+B');
  await expect.poll(async () => Math.abs((await line(page)) - 105)).toBeLessThanOrEqual(1);
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 120)).toBeLessThanOrEqual(1);
  await page.keyboard.press('s');
  await expect(on(page, 'Bricks')).toHaveCount(2);
  isBeat((await Bricks(page)).at + (await Bricks(page)).lasts);
  // And by a press on the times, beside one.
  const { x, y, height } = (await page.locator('#ruler').boundingBox())!;
  const left = (await on(page, 'Song').boundingBox())!.x;
  expect(x).toBeCloseTo(left, 0);
  await page.mouse.click(x + 61.5 * by, y + height / 2);
  await expect.poll(async () => Math.abs((await line(page)) - 60)).toBeLessThanOrEqual(1);
});

test('music with no beat has none marked, and says so', async ({ page }) => {
  await add(page, ...PICTURES);
  await expect(page.locator('.item')).toHaveCount(2);
  await add(page, song('Hum.wav', [0]));
  await heard(page);
  expect(await beats(page)).toEqual({ at: [], bar: 0 });
  await on(page, 'Hum').click();
  await expect(details(page)).toContainText('No clear beat was found');
  await page.getByRole('button', { name: 'More settings' }).click();
  await expect(settings(page).getByRole('button', { name: 'Twice as many' })).toBeHidden();
});
