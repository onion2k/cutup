/** A video that is started from another, and its empty places filled, by the buttons, by a drop, by the keyboard and by an assistant. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { BRICKS, colourAt, expect, go, preview, project, svg, talk, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const WIDE = svg('<rect width="320" height="180" fill="#26a"/>');
const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const clip = (name: string, from: string) => ({ name, mimeType: 'video/mp4', buffer: readFileSync(`smoke/clips/${from}.mp4`) }); // prettier-ignore
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const box = (page: Page, i: number) => page.locator('#shots .shot').nth(i - 1).locator('textarea').first(); // prettier-ignore
const asks = (page: Page) => page.getByRole('dialog', { name: 'Start from this video' });
const waiting = (page: Page) => page.getByRole('group', { name: 'Empty place' });
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
const flush = (page: Page) => page.evaluate(() => window.cutup.keeping.flush());
/** What is seen in the order it comes, each by its card, by the name of its file, or as empty. */
async function line(page: Page): Promise<string[]> {
  const { layers, media } = await project(page);
  const items = layers.filter(({ kind }) => kind === 'picture').flatMap(({ items }) => items);
  return items.map(({ what }) => (what.kind === 'title' ? what.style : 'media' in what ? media.find(({ id }) => id === what.media)!.name : what.kind)); // prettier-ignore
}
const placeAt = async (page: Page, i: number) => (await project(page)).layers.flatMap(({ items }) => items).filter(({ what }) => what.kind === 'empty')[i]!; // prettier-ignore

/** Three shots with a clip each, a title, credits and music, called The first. */
async function first(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Script' }).click();
  await press(page, 'Add a shot').click();
  for (const [i, words] of ['We went to Rome. It rained.', 'We walked.', 'Bye.'].entries()) {
    if (i) await page.keyboard.press('Enter');
    await page.keyboard.type(words);
  }
  await expect(page.locator('#shots .shot')).toHaveCount(3);
  await page.locator('#files').setInputFiles([clip('a.mp4', 'thirty'), clip('b.mp4', 'twenty-four'), clip('c.mp4', 'thirty'), talk('-'.repeat(30))]); // prettier-ignore
  await expect.poll(() => line(page)).toEqual(['title', 'a.mp4', 'b.mp4', 'c.mp4', 'credits']);
  await page.getByLabel('Name of the project').fill('The first');
  await page.getByLabel('Name of the project').blur();
  await flush(page);
}
/** Begins one from it by the list, and waits until that is open. */
async function begin(page: Page, more: string[] = []): Promise<void> {
  await press(page, 'Projects').click();
  await press(page, 'Start a new video from The first').click();
  await expect(asks(page)).toContainText('The first stays as it is.');
  await expect(asks(page).getByLabel('Keep the music')).toBeChecked();
  for (const name of ['clips', 'pictures', 'words']) await expect(asks(page).getByLabel(`Keep the ${name}`)).not.toBeChecked(); // prettier-ignore
  for (const name of more) await asks(page).getByLabel(name).check();
  await Promise.all([page.waitForEvent('load'), press(page, 'Start').click()]);
  await ready(page);
}

test('a video is started from one in the list, and filled from the first place on', async ({ page }) => {
  await first(page);
  // As it is read, so that it is compared with the same.
  await page.reload();
  await ready(page);
  const before = JSON.stringify(await project(page));
  const address = page.url();
  await begin(page);
  expect(page.url()).not.toBe(address);
  await expect(page.locator('#status')).toContainText('3 places wait for a clip. Files you add go in them, in order.');
  expect(await line(page)).toEqual(['title', 'empty', 'empty', 'empty', 'credits']);
  expect((await project(page)).media.map(({ kind }) => kind)).toEqual(['sound']);
  await expect(page.getByLabel('Name of the project')).toHaveValue('');

  // What was said is grey in its box, over the picture and on the timeline, and nowhere in a frame.
  await page.getByRole('tab', { name: 'Script' }).click();
  await expect(box(page, 1)).toHaveAttribute('placeholder', 'We went to Rome. It rained.');
  await expect(box(page, 1)).toHaveValue('');
  await expect(page.locator('#shots .shot').first()).toContainText(/was about \d+ s/);
  const place = await placeAt(page, 0);
  const drawn = await preview(page, place.at + 20);
  await expect(waiting(page)).toContainText('We went to Rome. It rained.');
  await expect(page.locator('#rows .item.empty').first()).toContainText('We went to Rome. It rained.');
  expect(colourAt(drawn, 0.5, 0.5)).not.toEqual([0, 0, 0]);
  await go(page, (await placeAt(page, 1)).at + 20);
  await expect(waiting(page)).toContainText('We walked.');
  const other = await preview(page, (await placeAt(page, 1)).at + 20);
  expect(other.data.equals(drawn.data)).toBe(true);

  // The title waits for the first words, and has them once they are typed.
  await box(page, 1).click();
  await page.keyboard.type('We went to Paris. It was dry.');
  await box(page, 2).click();
  await expect.poll(async () => (await project(page)).layers.flatMap(({ items }) => items).flatMap(({ what }) => (what.kind === 'title' ? [what.text] : []))[0]).toBe('We went to Paris'); // prettier-ignore
  await expect(box(page, 2)).toHaveAttribute('placeholder', 'We walked.');

  // Once it says something of its own it is left alone, as in any other video.
  await box(page, 1).click();
  await page.keyboard.type(' Very.');
  await box(page, 2).click();
  expect(JSON.stringify(await project(page))).toContain('"text":"We went to Paris"');

  // Files that are added go in order, each as long as its place.
  const spans = async () => (await project(page)).layers.find(({ kind }) => kind === 'picture')!.items.map(({ at, lasts }) => [at, lasts]); // prettier-ignore
  const was = await spans();
  await page.locator('#files').setInputFiles([picture('new.svg', WIDE)]);
  await expect.poll(() => line(page)).toEqual(['title', 'new.svg', 'empty', 'empty', 'credits']);
  await expect(page.locator('#status')).toContainText(/new\.svg is at .*, where it was empty\. 2 more to fill\./);
  expect(await spans()).toEqual(was);
  await expect.poll(async () => colourAt(await preview(page, place.at + 30), 0.5, 0.5)).toEqual([34, 102, 170]);
  await expect(waiting(page)).toBeHidden();

  // One that is dropped on a place goes there, and comes out again by undoing.
  const files = await page.evaluateHandle((text) => {
    const all = new DataTransfer();
    all.items.add(new File([text], 'last.svg', { type: 'image/svg+xml' }));
    return all;
  }, WIDE);
  const last = await placeAt(page, 1);
  await page.locator(`#rows .item[data-id="${last.id}"]`).dispatchEvent('drop', { dataTransfer: files });
  await expect.poll(() => line(page)).toEqual(['title', 'new.svg', 'empty', 'last.svg', 'credits']);
  await press(page, 'Undo').first().click();
  await expect.poll(() => line(page)).toEqual(['title', 'new.svg', 'empty', 'empty', 'credits']);

  // And one chosen by the button over the picture goes in the place that is on show.
  await go(page, last.at + 20);
  await expect(waiting(page)).toContainText('Bye.');
  const choosing = page.waitForEvent('filechooser');
  await waiting(page).getByRole('button', { name: 'Add a clip' }).click();
  await (await choosing).setFiles([picture('bye.svg', WIDE)]);
  await expect.poll(() => line(page)).toEqual(['title', 'new.svg', 'empty', 'bye.svg', 'credits']);

  // Before it is exported the one that is left is said, and led to.
  await press(page, 'Export video').click();
  const exporting = page.getByRole('dialog', { name: 'Export your video' });
  await expect(exporting).toContainText('A place is still empty, with only the background to see.');
  await page.keyboard.press('Escape');

  // The first is as it was.
  await flush(page);
  await page.goto(address);
  await page.reload();
  await ready(page);
  expect(JSON.stringify(await project(page))).toBe(before);
});

test('what is switched on is kept, and a page too narrow for a timeline of names has all of it, by the keyboard', async ({
  page,
}) => {
  await first(page);
  await page.setViewportSize({ width: 375, height: 720 });
  await press(page, 'Projects').focus();
  await page.keyboard.press('Enter');
  await press(page, 'Start a new video from The first').focus();
  await page.keyboard.press('Enter');
  for (const one of await asks(page).locator('label').all()) expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(44); // prettier-ignore
  await asks(page).getByLabel('Keep the clips').focus();
  await page.keyboard.press('Space');
  await asks(page).getByLabel('Keep the music').focus();
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await press(page, 'Start').focus();
  await Promise.all([page.waitForEvent('load'), page.keyboard.press('Enter')]);
  await ready(page);
  expect(await line(page)).toEqual(['title', 'a.mp4', 'b.mp4', 'c.mp4', 'credits']);
  expect((await project(page)).media).toHaveLength(3);
  expect((await project(page)).script!.map(({ says }) => says)).toEqual(['', '', '']);
});

test('an assistant starts one from what is open, and fills it', async ({ page }) => {
  await first(page);
  const call = (name: string, input?: unknown) =>
    page.evaluate(async ([name, input]) => (await window.cutup.assistant()).call(name, input), [name, input] as const) as Promise<Record<string, unknown>>; // prettier-ignore
  const [answer] = await Promise.all([call('again', { words: true }), page.waitForEvent('load')]);
  expect(answer.done).toContain('The page is being loaded again');
  await ready(page);
  expect(JSON.stringify(await call('state'))).toContain('"waits_for":"a clip"');
  const [file] = await page.evaluate((text) => window.cutup.open([new File([text], 'x.svg', { type: 'image/svg+xml' })]), BRICKS); // prettier-ignore
  const { id } = await placeAt(page, 2);
  const put = await call('edit', {
    edits: [
      { do: 'fill', file },
      { do: 'fill', id, file },
    ],
  });
  expect(put.refused).toBeUndefined();
  expect(await line(page)).toEqual(['title', 'x.svg', 'empty', 'x.svg', 'credits']);
});
