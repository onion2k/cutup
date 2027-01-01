/** The checks beside the video as it is made, and the shots that are offered as the parts of the plan, by their own controls. */
import type { Page } from '@playwright/test';
import { addShot } from '../src/core/script';
import type { Project } from '../src/core/project';
import { expect, item, LEAVES, lay, open, test } from './app';

test.use({ viewport: { width: 1280, height: 860 } });

const project = (page: Page) => page.evaluate(() => window.cutup.project());
const put = (page: Page, next: Project) => page.evaluate((next) => void window.cutup.editor.edit(() => next), next);
const frame = (page: Page) => page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30));
const checks = (page: Page) => page.getByRole('group', { name: 'Checks' });
const fitting = (page: Page) => page.getByRole('group', { name: 'Your shots, in the parts of the plan' });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true }).click();
const parts = async (page: Page) => (await project(page)).script!.map(({ part, chapter }) => part ?? (chapter === undefined ? '' : 'chapter')); // prettier-ignore
/** Eight shots, of eighteen words and about six seconds each. */
const EIGHT = Array.from({ length: 8 }, (_, i) => `This is number ${i + 1}, ${'and so it goes on '.repeat(3)}.`);
const paste = async (page: Page, text: string) => {
  await page.getByRole('tab', { name: 'Script' }).click();
  await page.getByRole('button', { name: 'Add a shot' }).click();
  const box = page.getByLabel('Narration of shot 1');
  await box.focus();
  await box.evaluate((one, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    one.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
};

test('a script that is pasted in is offered the parts of the plan, to be taken, changed or left', async ({ page }) => {
  await paste(page, EIGHT.join('\n\n'));
  const offer = fitting(page);
  await expect(offer).toBeInViewport();
  await expect(offer.locator('li p')).toHaveText([/^Hook\s*Shot 1/, /^Chapter 1\s*Shots 2 and 3/, /^Chapter 2\s*Shots 4 and 5/, /^Chapter 3\s*Shots 6 and 7/, /^Close\s*Shot 8/]); // prettier-ignore
  expect(new Set(await parts(page))).toEqual(new Set(['']));

  await offer.getByRole('button', { name: 'Use this' }).click();
  await expect(offer).toBeHidden();
  expect(await parts(page)).toEqual(['hook', '', '', 'chapter', '', 'chapter', '', 'close']);
  await undo(page);
  await expect(offer).toBeVisible();

  await offer.getByRole('button', { name: 'Adjust' }).click();
  await offer.getByLabel('Chapter 2 begins with').selectOption('2');
  await offer.getByLabel('Close begins with').selectOption('none');
  await expect(offer.locator('li p').nth(3)).toContainText('Shots 6 to 8');
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await offer.getByRole('button', { name: 'Use this' }).click();
  expect(await parts(page)).toEqual(['hook', '', 'chapter', '', '', 'chapter', '', '']);
  await undo(page);

  await offer.getByRole('button', { name: 'Ignore' }).click();
  await expect(offer).toBeHidden();
  expect(new Set(await parts(page))).toEqual(new Set(['']));
  // It is there for whoever wants it after all.
  await page.getByRole('button', { name: 'Suggest which shot is which part' }).click();
  await expect(offer).toBeVisible();
});

test('is not offered under the hands of whoever types, nor moves what is pressed', async ({ page }) => {
  let next = await project(page);
  for (const says of EIGHT.slice(0, 2)) next = addShot(next, { says });
  await put(page, next);
  await page.getByRole('tab', { name: 'Script' }).click();
  await page.getByRole('button', { name: 'Add a shot' }).click();
  await page.keyboard.type(EIGHT[2]!);
  await expect(page.getByLabel('Narration of shot 3')).toHaveValue(EIGHT[2]!);
  await expect(fitting(page)).toBeHidden();
  // What is pressed to leave it does not move away from under the pointer.
  await page.getByRole('button', { name: 'Teleprompter', exact: true }).click();
  await expect(page.getByRole('region', { name: 'The script' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fitting(page)).toBeVisible();
});

test('the checks are beside the video as it is made, by what they are, and each is settled where it is said', async ({
  page,
}) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await expect(checks(page)).toBeHidden();
  let next = await project(page);
  for (const says of EIGHT.slice(0, 2)) next = addShot(next, { says });
  const [one, two] = next.script!.map(({ id }) => id) as [string, string];
  const at = (id: string, at: number, shot: string) => item(id, at, 230, { kind: 'image', media: leaves }, { shot });
  await lay(page, [at('n101', 0, one), at('n102', 260, two)]);
  await page.evaluate((script) => window.cutup.editor.edit((from) => ({ ...from, script })), next.script!);
  await page.evaluate(() => window.cutup.editor.choose(undefined));
  const warnings = checks(page).getByRole('region', { name: 'Warnings' });
  const suggestions = checks(page).getByRole('region', { name: 'Suggestions' });
  await expect(warnings.locator('p')).toHaveText(['The picture is black for 1.0 s.', 'There is no sound in it.']);
  await expect(suggestions.locator('p')).toHaveText([/^No shot is marked as the hook\./]);
  await expect(checks(page).getByRole('region', { name: 'Errors' })).toHaveCount(0);
  await checks(page).getByText('all right').click();
  await expect(checks(page).locator('details li')).toHaveText(['The file is here', 'All 2 shots are in the video']);

  await suggestions.getByRole('button', { name: 'Use shot 1' }).click();
  await expect(suggestions).toHaveCount(0);
  await expect(checks(page).locator('details')).toContainText('It begins with a hook');
  expect(await parts(page)).toEqual(['hook', '']);
  await undo(page);
  await suggestions.getByRole('button', { name: 'Skip' }).click();
  await expect(suggestions).toHaveCount(0);

  await warnings.getByRole('button', { name: 'Show me: The picture is black' }).click();
  await expect.poll(() => frame(page)).toBe(230);
  // From two seconds before it, and up to two seconds after, where it stops by itself.
  await warnings.getByRole('button', { name: 'Play it: The picture is black' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible({ timeout: 30_000 });
  expect(await frame(page)).toBeGreaterThanOrEqual(320);
  expect(await frame(page)).toBeLessThan(340);

  await warnings.getByRole('button', { name: 'Ignore: There is no sound' }).click();
  await expect(warnings.locator('p')).toHaveText(['The picture is black for 1.0 s.']);
  // As it is saved it is said no more either.
  await page.getByRole('button', { name: 'Export video' }).click();
  await expect(page.locator('#checks')).toContainText('black');
  await expect(page.locator('#checks')).not.toContainText('no sound');
  await page.locator('#checks').getByRole('button', { name: 'Ignore: The picture' }).click();
  await expect(page.locator('#checks')).not.toContainText('black');
  await expect(page.getByRole('dialog', { name: 'Export your video' })).toBeVisible();
  await page.keyboard.press('Escape');
  await checks(page).getByRole('button', { name: 'Show 2 that you ignored' }).click();
  await expect(warnings.locator('p')).toHaveCount(2);
});

test('a file that is not here is an error, until it is added again', async ({ page }) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await lay(page, [item('n101', 0, 200, { kind: 'image', media: leaves })]);
  const now = await project(page);
  const gone = { ...now, media: [...now.media, { ...now.media[0]!, id: 'n950', name: 'gone.svg' }], layers: now.layers.map((layer) => (layer.kind === 'picture' ? { ...layer, items: layer.items.map((one) => ({ ...one, what: { kind: 'image' as const, media: 'n950' } })) } : layer)) }; // prettier-ignore
  await put(page, gone);
  const errors = checks(page).getByRole('region', { name: 'Errors' });
  await expect(errors.locator('p')).toHaveText('“gone.svg” is not here, and would be missing from the video.');
  await expect(errors.getByRole('button', { name: 'Ignore' })).toHaveCount(0);
  const choose = page.waitForEvent('filechooser');
  await errors.getByRole('button', { name: 'Add it again' }).click();
  await (await choose).setFiles([{ name: 'gone.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(LEAVES) }]);
  await expect(errors).toHaveCount(0);
});
