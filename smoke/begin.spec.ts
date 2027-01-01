/** How things begin before anybody has set anything: a new project, a clip in each shape, music, and the name of the file. */
import type { Page } from '@playwright/test';
import { expect, project, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
const shape = (page: Page) => page.getByLabel('Shape of the video');
const add = async (page: Page, ...names: string[]) => {
  await page.getByLabel('Add files').setInputFiles(names.map((name) => `smoke/clips/${name}`));
  await expect(page.locator('#bin')).toContainText(names.at(-1)!);
};
const pictures = async (page: Page) => (await project(page)).layers.find(({ kind }) => kind === 'picture')!.items;

test('a new project is in the shape of the last, which stays as it was, and one with nothing in it is not kept', async ({
  page,
}) => {
  await expect(shape(page)).toHaveValue('wide');
  await add(page, 'thirty.mp4');
  await shape(page).selectOption('portrait');
  await page.evaluate(() => window.cutup.keeping.flush());
  const another = async () => {
    await page.getByRole('button', { name: 'Projects' }).click();
    await Promise.all([page.waitForEvent('load'), press(page, 'New project').click()]);
    await ready(page);
  };
  await another();
  await expect(shape(page)).toHaveValue('portrait');
  await expect(press(page, 'Undo')).toBeDisabled();
  // Another shape is chosen as ever. One that is opened is as it was, and what is in it is not touched.
  await shape(page).selectOption('square');
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('#all li')).toHaveCount(1);
  await Promise.all([page.waitForEvent('load'), press(page, 'Open thirty').click()]);
  await ready(page);
  await expect(shape(page)).toHaveValue('portrait');
  expect(await pictures(page)).toHaveLength(1);
});

test('what is remembered of the last project is read as if anyone had written it', async ({ page }) => {
  for (const words of ['{', 'null', '[1]', '{"frame":"round","pack":4}', '{"frame":"__proto__","pack":"gone"}']) {
    await page.evaluate((words) => localStorage.setItem('cutup begins', words), words);
    await page.reload();
    await ready(page);
    await expect(shape(page)).toHaveValue('wide');
    await expect(page.locator('#wearing')).toHaveAccessibleName('No pack');
  }
});

test('a clip fills every shape, and all of them are laid otherwise at once', async ({ page }) => {
  await add(page, 'thirty.mp4', 'larger.mp4');
  const fits = async () => (await pictures(page)).map(({ fit }) => fit);
  expect(await fits()).toEqual(['fill', 'fill']);
  await page.locator('.item').first().focus();
  await page.keyboard.press('ControlOrMeta+a');
  const details = page.locator('#details-panel');
  await expect(details.getByRole('button', { name: 'Fit every shape' })).toHaveAttribute('aria-pressed', 'true');
  await details.getByRole('button', { name: 'Show all of it' }).click();
  expect(await fits()).toEqual([undefined, undefined]);
  await expect(details.getByRole('button', { name: 'Show all of it' })).toHaveAttribute('aria-pressed', 'true');
  // One that comes later is as the others are, and one press is one step back.
  await page.getByRole('button', { name: 'Add thirty.mp4 to the timeline' }).click();
  expect(await fits()).toEqual([undefined, undefined, undefined]);
  await press(page, 'Undo').click();
  await press(page, 'Undo').click();
  expect(await fits()).toEqual(['fill', 'fill']);
});

test('music ends with the picture and goes quieter under speech, whichever of a lot it came as', async ({ page }) => {
  // The first is only a sound, and is longer than the still beside it once that is made short.
  await add(page, 'clear.png');
  await page.locator('.item').first().click();
  await page.locator('#details-panel').getByRole('spinbutton', { name: 'Length' }).fill('0.5');
  await page.keyboard.press('Enter');
  await add(page, 'sound.mp4');
  await expect.poll(async () => (await project(page)).layers[0]!.items.length).toBe(1);
  const [sounds] = (await project(page)).layers;
  expect(sounds).toMatchObject({ under: 0.25, items: [{ at: 0, lasts: 15, fades: { out: 7 } }] });
  await expect(page.locator('#time')).toContainText('of 0:00.15');
});
