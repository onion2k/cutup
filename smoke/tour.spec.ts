/** The tour that comes with Cutup, opened as whoever is new here does, and as somebody does in the middle of something else. */
import type { Page } from '@playwright/test';
import { expect, open, project, settings, test } from './app';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
/** Presses it, by the button that is there, and waits for the page to come back with it. */
async function take(page: Page, within: string) {
  await Promise.all([page.waitForEvent('load'), page.locator(within).getByRole('button', { name: 'Take the tour' }).click()]); // prettier-ignore
  await ready(page);
  await expect(page.locator('#called')).toHaveValue('A tour of Cutup');
}

test('whoever is new takes the tour, which plays and says what there is to try, shot by shot', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await take(page, '#start');
  await expect(page.locator('#status')).toContainText('each shot has something to try');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const { media, script } = await project(page);
  expect(script).toHaveLength(11);
  expect(await page.evaluate((ids) => ids.filter((id) => !window.cutup.editor.project.media.some((one) => one.id === id)), media.map(({ id }) => id))).toEqual([]); // prettier-ignore
  // The script is there already, and the note with the shot that is pressed.
  await expect(page.getByRole('tab', { name: 'Script' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Narration of shot 5', { exact: true }).click();
  await expect(page.getByLabel('Visuals of shot 5')).toBeVisible();
  await expect(page.getByLabel('Visuals of shot 5')).toHaveValue(/^Try it: /);
  await press(page, 'Play').click();
  await page.waitForFunction(() => window.cutup.playing.seconds > 0.5);
  await press(page, 'Pause').click();
  // It is kept as any project is, and the words are not said again.
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await ready(page);
  await expect(page.locator('#called')).toHaveValue('A tour of Cutup');
  await expect(page.locator('#status')).not.toContainText('something to try');
  await expect(page.getByRole('tab', { name: 'Files' })).toHaveAttribute('aria-selected', 'true');
});

test('a video of one’s own does not begin as the tour does, which comes as new each time', async ({ page }) => {
  await open(page, 'thirty.mp4');
  await page.getByLabel('Aspect ratio').selectOption('tall');
  await page.getByRole('button', { name: 'Projects' }).click();
  await take(page, '#kept');
  await expect(page.locator('#wearing')).toContainText('Keynote');
  // Something is changed in it, which is there again in the next.
  await page.locator('.item').first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const fewer = (await project(page)).layers.flatMap(({ items }) => items).length;
  await page.getByRole('button', { name: 'Projects' }).click();
  await take(page, '#kept');
  expect((await project(page)).layers.flatMap(({ items }) => items)).toHaveLength(fewer + 1);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('#all li')).toHaveCount(3);
  await Promise.all([page.waitForEvent('load'), press(page, 'New project').click()]);
  await ready(page);
  await expect(page.getByLabel('Aspect ratio')).toHaveValue('tall');
  await expect(page.locator('#wearing')).toHaveAccessibleName('No pack');
});

test('what the notes of the tour name is there, by that name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await take(page, '#start');
  const item = async (name: string) => {
    await page.locator('.item').filter({ hasText: name }).first().click();
    await expect(page.locator('#details-panel h2').first()).toContainText(name);
  };
  const details = page.locator('#details-panel');
  const has = (...names: string[]) => Promise.all(names.map((name) => expect(details.getByText(name, { exact: true }).first()).toBeAttached())); // prettier-ignore
  await item('The tour itself');
  await has('Movement', 'My own points');
  await item('Writing');
  await has('Show what matters');
  await page.getByLabel('Narration of shot 3', { exact: true }).click();
  const shot = page.locator('#shots .shot.on');
  for (const name of ['Record', 'Generate', 'Add clip'])
    await expect(shot.getByText(name, { exact: true })).toBeVisible();
  await expect(page.locator('#script-tools').getByText('Arrange from script')).toBeAttached();
  await expect(settings(page).locator('#settings-voice h3')).toContainText('Voice');
  await item('Playground');
  await expect(details).toContainText('Layout');
  await expect(details.getByRole('button', { name: 'Before and after' })).toBeVisible();
  await item('Teapot');
  await has('Add an effect');
  await expect(details).toContainText('Toy bricks');
  await item('The steps');
  await has('Zoom in on a part', 'Box');
  await page.locator('.join').first().click();
  await has('Pick another');
  for (const name of ['Keynote', 'All formats', 'Export video', 'Projects', 'Undo'])
    await expect(page.getByRole('button', { name }).first()).toBeVisible();
});

test('it can be taken on a phone, where the way to it is in sight and large enough to press', async ({ page }) => {
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 667 });
    const tour = page.locator('#start').getByRole('button', { name: 'Take the tour' });
    await tour.scrollIntoViewIfNeeded();
    await expect(tour).toBeInViewport();
    expect((await tour.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await take(page, '#start');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
