/** What the timeline says by itself: which shot is which, whose each row is, when it is, and how to go from one to the next. */
import type { Page } from '@playwright/test';
import { BRICKS, expect, item, LEAVES, open, project, talk, test, video } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const time = (page: Page) => page.locator('#time');
const width = async (page: Page, i: number) => (await page.locator('.lane .item').nth(i).boundingBox())!.width;

/** Three shots of 3, 4 and 3 seconds, the second of them in two pieces, with a picture over it. */
async function shots(page: Page): Promise<void> {
  const [clip, leaves, bricks] = (await open(page, 'thirty.mp4', LEAVES, BRICKS)) as [string, string, string];
  const base = await project(page);
  const still = { kind: 'image', media: leaves } as const;
  await page.evaluate((to) => window.cutup.load(to), {
    ...base,
    made: 999,
    script: ['One.', 'Two.', 'Three.'].map((says, i) => ({ id: `n${500 + i}`, says, sees: '' })),
    layers: [
      { id: 'n900', kind: 'picture' as const, items: [item('n800', 0, 90, video(clip), { shot: 'n500' }), item('n801', 90, 60, still, { shot: 'n501' }), item('n802', 150, 60, still, { shot: 'n501' }), item('n803', 210, 90, video(clip), { shot: 'n502' })] }, // prettier-ignore
      { id: 'n901', kind: 'picture' as const, items: [item('n804', 100, 40, { kind: 'image', media: bricks })] },
      { id: 'n902', kind: 'sound' as const, items: [] },
    ],
  }); // prettier-ignore
  await press(page, 'Fit').click();
  await expect(page.locator('.item')).toHaveCount(5);
}

test('each shot has its number, and a ground of its own on all layers', async ({ page }) => {
  await shots(page);
  const main = page.locator('.lane[data-layer="n900"]');
  // The second piece of one goes on from the first.
  await expect(main.locator('.nth')).toHaveText(['1', '2', '', '3']);
  await expect(page.locator('.lane[data-layer="n901"] .nth')).toHaveText(['']);
  await expect(page.getByRole('button', { name: /^thirty, video, from the start, .*, shot 1$/ })).toBeVisible();
  const over = page.locator('.lane[data-layer="n901"]');
  const ground = () => over.evaluate((one) => getComputedStyle(one).backgroundImage);
  expect(await ground()).toMatch(/^linear-gradient/);
  // With nothing that is of a shot there is nothing to tell apart.
  await page.evaluate(() =>
    window.cutup.editor.edit((from) => ({ ...from, layers: from.layers.map((layer) => ({ ...layer, items: [] })) })),
  );
  await expect.poll(ground).toBe('none');
});

test('the buttons beside Play go from shot to shot', async ({ page }) => {
  await shots(page);
  const [back, on] = [press(page, 'Previous shot'), press(page, 'Next shot')];
  await expect(time(page)).toHaveText('0:00.0 of 0:10.0');
  await expect(back).toBeDisabled();
  await on.click();
  await expect(time(page)).toHaveText('0:03.0 of 0:10.0');
  await on.click();
  await expect(time(page)).toHaveText('0:07.0 of 0:10.0');
  await expect(on).toBeDisabled();
  // Well into a shot it goes to where that begins, and from there to the one before.
  await page.evaluate(() => window.cutup.go(270));
  await back.click();
  await expect(time(page)).toHaveText('0:07.0 of 0:10.0');
  await back.click();
  await expect(time(page)).toHaveText('0:03.0 of 0:10.0');
  await back.click();
  await expect(time(page)).toHaveText('0:00.0 of 0:10.0');
});

test('a shot that is pressed twice fills the timeline, and all of it is back by the same', async ({ page }) => {
  await shots(page);
  const was = await width(page, 1);
  const first = page.locator('.item[data-id="n801"]');
  await first.dblclick();
  // Both of its pieces.
  await expect.poll(async () => (await first.boundingBox())!.width).toBeGreaterThan(450);
  await expect(page.locator('.item[data-id="n802"]')).toBeInViewport({ ratio: 1 });
  await first.dblclick();
  await expect.poll(() => width(page, 1)).toBe(was);
});

test('a row is folded to a strip and back, and what is on it stays', async ({ page }) => {
  await shots(page);
  const lane = page.locator('.lane[data-layer="n900"]');
  const high = async () => (await lane.boundingBox())!.height;
  const was = await high();
  const fold = press(page, 'Row of Main video');
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  expect(await high()).toBeLessThan(was / 2);
  await expect(lane.locator('.item')).toHaveCount(4);
  await expect(lane.locator('.name').first()).toBeHidden();
  await fold.click();
  expect(await high()).toBe(was);
  // That of the plan is so the next time too, and the plan itself is not gone by it.
  await expect(page.locator('#rows .section').first()).toBeVisible();
  await press(page, 'Row of the plan').click();
  await expect(page.locator('#rows .section, #rows .place')).toHaveCount(0);
  await expect(press(page, 'Plan')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.cutup.keeping.flush());
  expect(await page.evaluate(() => localStorage.getItem('cutup folds'))).toContain('shut plan');
  await press(page, 'Row of the plan').click();
  await expect(page.locator('#rows .section').first()).toBeVisible();
});

test('a layer is named in its details, and goes by what is on it again with no name', async ({ page }) => {
  await shots(page);
  await press(page, 'Overlay, layer').click();
  const box = page.getByRole('region', { name: 'Details' }).getByRole('textbox', { name: 'Name' });
  await expect(box).toHaveAttribute('placeholder', 'Overlay');
  await box.pressSequentially('B roll ');
  await expect(box).toHaveValue('B roll ');
  await expect(press(page, 'B roll, layer')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Details' }).getByRole('heading')).toHaveText('B roll');
  await box.press('Tab');
  expect((await project(page)).layers[1]!.name).toBe('B roll');
  await press(page, 'Undo').click();
  await expect(press(page, 'Overlay, layer')).toBeVisible();
});

test('times are in tenths, or in frames once that is chosen, also after a reload', async ({ page }) => {
  await shots(page);
  await page.evaluate(() => window.cutup.go(222));
  await expect(time(page)).toHaveText('0:07.4 of 0:10.0');
  await press(page, 'Settings').click();
  await page.getByLabel('Times are in').selectOption('frames');
  await expect(time(page)).toHaveText('0:07.12 of 0:10.00');
  await page.reload();
  await expect(time(page)).toHaveText(/^0:00\.00 of/);
});

test('what is done to all of a video can be undone beside the words that say so, until something else is', async ({
  page,
}) => {
  await open(page, 'thirty.mp4');
  await press(page, 'Add thirty.mp4 to the timeline').click();
  await page.evaluate(() => window.cutup.editor.choose(undefined));
  const [back, said] = [page.locator('#take-back'), page.locator('#status')];
  const cards = () => page.evaluate(() => window.cutup.project().layers.flatMap(({ items }) => items).length);
  await expect(back).toBeHidden();
  await press(page, 'Add title and credits').click();
  await expect(said).toHaveText(/^Title and credits are in, .* It was 3\.0 s long, and is /);
  expect(await cards()).toBe(3);
  await back.click();
  expect(await cards()).toBe(1);
  await expect(said).toBeEmpty();
  await page.evaluate(() => window.cutup.editor.choose(undefined));
  await press(page, 'Add title and credits').click();
  await expect(back).toBeVisible();
  await press(page, 'Add picture layer').click();
  await expect(back).toBeHidden();
  await expect(said).toBeEmpty();
});

test('a layer is muted while one edits, and is still in what is exported', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles([talk('5'.repeat(50))]);
  await expect(page.locator('.item')).toHaveCount(1);
  const loud = () => page.evaluate(() => !!window.cutup.playing.mix?.left.some((one) => Math.abs(one) > 0.01));
  await expect.poll(loud).toBe(true);
  const was = await project(page);
  const mute = press(page, 'Mute Music');
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  // A layer with no sound has nothing to be muted.
  await expect(press(page, 'Mute Main video')).toBeHidden();
  const words = page.locator('#muted-said');
  await press(page, 'Export video').click();
  await expect(words).toBeHidden();
  await page.keyboard.press('Escape');

  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#status')).toHaveText('Music is muted while you edit. The video you export still has it.');
  await expect.poll(loud).toBe(false);
  // It is nothing of the project, which is what is exported, and no step back.
  expect(await project(page)).toEqual(was);
  await press(page, 'Export video').click();
  await expect(words).toHaveText('Muted here while you edit, but heard in the video: Music.');
  // It can be muted there too, and that is heard again by its own row.
  const row = page.getByRole('dialog').getByLabel(/^Music/);
  await expect(row).toHaveValue('all');
  await press(page, 'Mute in the video too').click();
  await expect(words).toBeHidden();
  await expect(row).toHaveValue('none');
  await expect(row).toBeFocused();
  await expect(page.locator('#tracks summary')).toHaveText('Tracks: 1 hidden or muted');
  await row.selectOption('Heard');
  await expect(words).toBeVisible();
  expect(await project(page)).toEqual(was);
  await page.keyboard.press('Escape');

  // It stays so as the page is loaded again, and is undone in the details, or by its key.
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Music, layer, muted' })).toBeVisible();
  await page.getByRole('button', { name: 'Music, layer, muted' }).click();
  const box = page.getByRole('checkbox', { name: 'Mute while you edit' });
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(loud).toBe(true);
  await page.locator('.item').click();
  await page.keyboard.press('m');
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(loud).toBe(false);

  // A phone has the switch in the details alone, and the name says it.
  await page.setViewportSize({ width: 375, height: 740 });
  await expect(mute).toBeHidden();
  const after = page.locator('.front.muted .head').evaluate((one) => getComputedStyle(one, '::after').content);
  expect(await after).toBe('"Muted"');
});
