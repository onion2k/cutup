/** The looks that come with Cutup: put on by whoever has nothing yet, and from then on packs as all others are. */
import type { Page } from '@playwright/test';
import { expect, project, test } from './app';

const start = (page: Page) => page.locator('#start');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Packs' });
const looks = (page: Page) => dialog(page).getByRole('region', { name: 'Ready-made looks' }).getByRole('button');
const worn = (page: Page) => page.locator('#worn');
/** How many colours there are in the picture of each, of which there is one where nothing is drawn. */
const drawn = (page: Page) => page.locator('#looks canvas').evaluateAll((all) => all.map((one) => {
  const canvas = one as HTMLCanvasElement;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  return new Set(new Uint32Array(data.buffer)).size;
})); // prettier-ignore
const pixels = (page: Page) => page.evaluate(() => window.cutup.go(20).then(() => window.cutup.pixels()).then(({ data }) => data.reduce((sum, one, i) => (sum * 31 + one * (i % 7)) % 1e9, 0))); // prettier-ignore
const again = async (page: Page) => {
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
};

for (const [width, height] of [
  [1280, 800],
  [375, 667],
  [320, 568],
] as const)
  // prettier-ignore
  test(`one is chosen before there is anything else, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page).getByRole('button', { name: 'Choose a look' }).click();
    await expect(looks(page)).toHaveText([/^Playbill/, /^Blueprint/, /^Margin/]);
    await expect.poll(async () => Math.min(...(await drawn(page)))).toBeGreaterThan(8);
    expect(await dialog(page).evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/looks-${width}.png` });
    await page.keyboard.press('Tab');
    await looks(page).nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeHidden();
    await expect(page.locator('#status')).toHaveText('Blueprint is on.');
    await expect(start(page).getByRole('button', { name: 'Choose a look' })).toHaveCount(0);
    await expect(start(page).getByRole('button', { name: 'Write a script' })).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/looks-on-${width}.png` });
  });

test('a title is in it with its fonts, which are there after a reload, and what is typed goes along to another', async ({
  page,
}) => {
  await page.locator('#wearing').click();
  await looks(page).filter({ hasText: 'Playbill' }).click();
  await expect(worn(page)).toHaveText('Playbill is on. Only what is in it is on show.');
  expect((await project(page)).media.map(({ name }) => name)).toEqual(['Ultra.woff2', 'RobotoCondensed-Bold.woff2']);
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  const before = await pixels(page);
  await again(page);
  await expect(worn(page)).toHaveText('Playbill is on. Only what is in it is on show.');
  expect(await pixels(page)).toBe(before);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Your name').blur();
  await page.locator('#packs').click();
  await expect(looks(page).filter({ hasText: 'Playbill' })).toHaveAttribute('aria-pressed', 'true');
  await looks(page).filter({ hasText: 'Margin' }).click();
  await expect(worn(page)).toHaveText('Margin is on. Only what is in it is on show.');
  const { pack, media } = await project(page);
  expect(pack!.always).toEqual({ name: 'Ada' });
  expect(media.map(({ name }) => name)).toEqual(['RobotoSlab-SemiBold.woff2', 'RobotoCondensed-Bold.woff2']);
  await page.getByRole('button', { name: 'Back to editing' }).click();
  expect(await pixels(page)).not.toBe(before);
  // Both are kept by now, each once.
  await page.locator('#wearing').click();
  await expect(dialog(page).locator('li .name')).toHaveText(['Playbill', 'Margin']);
});

test('one that is changed is changed on its picture too, and is as it came once it is deleted', async ({ page }) => {
  await page.locator('#wearing').click();
  await looks(page).filter({ hasText: 'Margin' }).click();
  await page.locator('#wearing').click();
  await expect.poll(async () => Math.min(...(await drawn(page)))).toBeGreaterThan(8);
  await dialog(page).getByRole('button', { name: 'Edit Margin' }).click();
  await page.getByLabel('Name of the pack').fill('Mine');
  await page.getByLabel('Name of the pack').blur();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(looks(page)).toHaveText([/^Playbill/, /^Blueprint/, /^Mine/]);
  await dialog(page).getByRole('button', { name: 'Delete Mine' }).click();
  await dialog(page).getByRole('button', { name: 'Delete Mine for good' }).click();
  await expect(looks(page)).toHaveText([/^Playbill/, /^Blueprint/, /^Margin/]);
});

test('an assistant finds them among the packs, and puts one on by its name', async ({ page }) => {
  const call = (name: string, input: unknown) => page.evaluate(async ([name, input]) => (await window.cutup.assistant()).call(name as string, input), [name, input]); // prettier-ignore
  const { packs } = (await call('choices', { of: 'packs' })) as unknown as { packs: { name: string }[] };
  expect(packs.map(({ name }) => name)).toEqual(['Playbill', 'Blueprint', 'Margin']);
  expect(await call('pack', { pack: 'Blueprint' })).toMatchObject({ done: 'Blueprint is on.' });
  expect((await project(page)).pack!.from!.id).toBe('ready-blueprint');
});
