/** From the script to the timeline: clips dropped on their shots, picked for them, and lined up, as somebody does it. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, go, open, project, test, chooser } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const clips = (page: Page, shot: number) =>
  page.getByRole('group', { name: `Clips of shot ${shot}`, exact: true, includeHidden: true });
const shot = (page: Page, i: number) => page.locator('#shots .shot').nth(i - 1);
const script = (page: Page) => page.getByRole('tab', { name: 'Script' }).click();
/** Three shots, typed, whose ids are n3, n4 and n5. */
async function write(page: Page): Promise<void> {
  await script(page);
  await press(page, 'Add a shot').click();
  await page.keyboard.type('Two days in Rome.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('We walked.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Bye.');
  await expect(page.locator('#shots .shot')).toHaveCount(3);
}
/** What is on the first picture layer, each by its card or by the name of its file. */
async function line(page: Page): Promise<string[]> {
  const { layers, media } = await project(page);
  const { items } = layers.find(({ kind }) => kind === 'picture')!;
  return items.map(({ what }) => (what.kind === 'title' ? what.style : 'media' in what ? media.find(({ id }) => id === what.media)!.name : what.kind)); // prettier-ignore
}
/** Files let go of over a shot, or held there. */
async function drop(page: Page, i: number, names: string[], events = ['dragenter', 'dragover', 'drop']): Promise<void> {
  const files = names.map((name) => ({ name, text: readFileSync(name.includes('/') ? name : `smoke/clips/${name}`).toString('base64') })); // prettier-ignore
  const dataTransfer = await page.evaluateHandle((files) => {
    const all = new DataTransfer();
    for (const { name, text } of files) {
      const type = name.endsWith('.png') ? 'image/png' : name.endsWith('.mp4') ? 'video/mp4' : '';
      all.items.add(new File([Uint8Array.from(atob(text), (one) => one.charCodeAt(0))], name.split('/').at(-1)!, { type })); // prettier-ignore
    }
    return all;
  }, files);
  for (const event of events) await shot(page, i).dispatchEvent(event, { dataTransfer });
}

test('clips dropped on their shots stand in the order of the script, between a title and credits', async ({ page }) => {
  await write(page);
  await drop(page, 3, ['larger.mp4'], ['dragenter', 'dragover']);
  await expect(shot(page, 3)).toHaveClass(/over/);
  await drop(page, 3, [], ['dragleave']);
  await drop(page, 3, ['larger.mp4']);
  await expect(clips(page, 3)).toContainText('larger');
  await expect(shot(page, 3)).not.toHaveClass(/over/);
  await expect(page.locator('#said')).toHaveText('larger is on the timeline, as shot 3');
  expect(await line(page)).toEqual(['title', 'larger.mp4', 'credits']);
  await drop(page, 1, ['thirty.mp4', 'clear.png']);
  await expect(clips(page, 1)).toContainText('clear');
  expect(await line(page)).toEqual(['title', 'thirty.mp4', 'clear.png', 'larger.mp4', 'credits']);
  const { layers } = await project(page);
  const items = layers.find(({ kind }) => kind === 'picture')!.items;
  expect(items.map(({ shot }) => shot)).toEqual([undefined, 'n3', 'n3', 'n5', undefined]);
  // A cut beside what is heard, as nobody is to be faded out of a word.
  expect(items.map(({ transition }) => transition?.id)).toEqual([undefined, 'Fade', undefined, undefined, 'Fade']);
  expect(items[0]!.what).toMatchObject({ text: 'Two days in Rome' });
  await expect(press(page, 'Arrange from script')).toBeDisabled();
  // Both that were dropped at once are one step back, and the first and its cards are another.
  await press(page, 'Undo').click();
  expect(await line(page)).toEqual(['title', 'larger.mp4', 'credits']);
  await press(page, 'Undo').click();
  expect(await line(page)).toEqual([]);
  await expect(clips(page, 3)).not.toContainText('larger');
});

test('a clip is picked from the device, or from the project, and gone to', async ({ page }) => {
  await write(page);
  await expect(press(page, 'Pick a file of the project for shot 1')).toBeHidden();
  await page.getByLabel('Add a clip for shot 1').setInputFiles('smoke/clips/thirty.mp4');
  await expect(clips(page, 1)).toContainText('thirty');
  await open(page, 'larger.mp4');
  const from = press(page, 'Pick a file of the project for shot 2');
  // All that can be done with a shot is there once it is gone to.
  await page.locator('#shots .says textarea').nth(1).focus();
  await from.press('Enter');
  await expect(from).toHaveAttribute('aria-expanded', 'true');
  await clips(page, 2).getByRole('button', { name: 'larger.mp4' }).press('Enter');
  await expect(from).toBeFocused();
  await expect(from).toHaveAttribute('aria-expanded', 'false');
  expect(await line(page)).toEqual(['title', 'thirty.mp4', 'larger.mp4', 'credits']);
  await page.getByRole('textbox', { name: 'Narration of shot 1' }).focus();
  await press(page, 'Go to thirty, shot 1').click();
  const item = (await project(page)).layers[1]!.items[1]!;
  await expect.poll(() => page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30 + 1e-6))).toBe(item.at + 12);
  await expect(chooser(page, 'Shot')).toHaveValue('n3');
});

test('shots put in another order are lined up by the button, once and in one step', async ({ page }) => {
  await write(page);
  await drop(page, 1, ['thirty.mp4']);
  await expect(clips(page, 1)).toContainText('thirty');
  await drop(page, 2, ['larger.mp4']);
  await expect(clips(page, 2)).toContainText('larger');
  const [lines, note] = [press(page, 'Arrange from script'), page.locator('#out-of-order')];
  await expect(note).toBeHidden();
  await press(page, 'Move shot 1').press('ArrowDown');
  await expect(note).toBeVisible();
  expect(await line(page)).toEqual(['title', 'thirty.mp4', 'larger.mp4', 'credits']);
  // It says what it will do, and does nothing before it is told to.
  await lines.press('Enter');
  const asks = page.getByRole('dialog', { name: 'Arrange from script' });
  await expect(asks.getByRole('listitem')).toHaveText(['2 clips move.', /^The video/]);
  await expect(asks.getByRole('checkbox')).toHaveCount(0);
  await press(page, 'Close').click();
  await expect(note).toBeVisible();
  await lines.press('Enter');
  await press(page, 'Arrange').click();
  await expect(page.locator('#status')).toHaveText(/^The video is in the order of the script\./);
  expect(await line(page)).toEqual(['title', 'larger.mp4', 'thirty.mp4', 'credits']);
  await expect(note).toBeHidden();
  await expect(lines).toBeDisabled();
  // The way back is beside the words that say it was done, and goes with them.
  await page.locator('#take-back').click();
  expect(await line(page)).toEqual(['title', 'thirty.mp4', 'larger.mp4', 'credits']);
  await expect(note).toBeVisible();
  await expect(page.locator('#take-back')).toBeHidden();
  await expect(page.locator('#status')).toBeEmpty();
});

test('what is on the timeline already is said to be of a shot in its details', async ({ page }) => {
  const [a, b] = await open(page, 'thirty.mp4', 'larger.mp4');
  for (const name of ['larger.mp4', 'thirty.mp4']) await press(page, `Add ${name} to the timeline`).click();
  await expect(chooser(page, 'Shot')).toHaveCount(0);
  await write(page);
  const row = chooser(page, 'Shot');
  await press(page, 'More settings').click();
  await expect(row.locator('option')).toHaveText(['None', '1. Two days in Rome.', '2. We walked.', '3. Bye.']);
  // The one that was put in last is chosen.
  await row.selectOption({ label: '1. Two days in Rome.' });
  await page.evaluate(() => window.cutup.editor.choose({ kind: 'item', id: window.cutup.project().layers[1]!.items[0]!.id })); // prettier-ignore
  await expect(row).toHaveValue('');
  await row.selectOption({ label: '3. Bye.' });
  expect(await line(page)).toEqual(['larger.mp4', 'thirty.mp4']);
  await press(page, 'Back to editing').click();
  await script(page);
  await press(page, 'Arrange from script').click();
  // Without the title it is asked not to bring.
  await page.getByRole('checkbox', { name: 'Add a title' }).uncheck();
  await expect(page.locator('#lining-comes')).toContainText('Added: credits.');
  await press(page, 'Arrange').click();
  expect(await line(page)).toEqual(['thirty.mp4', 'larger.mp4', 'credits']);
  expect((await project(page)).media.map(({ id }) => id)).toEqual([a, b]);
});

test('what cannot be read is named, a font is only kept, and a shot that goes meanwhile keeps its file', async ({
  page,
}) => {
  await write(page);
  await drop(page, 1, ['smoke/app.ts', 'larger.mp4']);
  await expect(page.locator('#script-said')).toContainText('app.ts');
  expect(await line(page)).toEqual(['title', 'larger.mp4', 'credits']);
  // A font goes where all others do.
  await drop(page, 2, ['smoke/fonts/blocks.ttf']);
  await expect.poll(async () => (await project(page)).media.map(({ kind }) => kind)).toEqual(['video', 'font']);
  await drop(page, 3, ['thirty.mp4']);
  await page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, script: from.script!.slice(0, 2) })));
  await expect(page.locator('#script-said')).toContainText('Its shot is gone');
  expect(await line(page)).toEqual(['title', 'larger.mp4', 'credits']);
  expect((await project(page)).media).toHaveLength(3);
});

for (const width of [1280, 375, 320])
  test(`it fits, and is worked by a finger, at ${width} wide`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, deviceScaleFactor: process.env.LOOK ? 2 : 1 }); // prettier-ignore
    const page = await context.newPage();
    await page.goto('/');
    await page.waitForFunction(() => 'cutup' in window);
    await write(page);
    await page.getByLabel('Add a clip for shot 1').setInputFiles(['smoke/clips/thirty.mp4', 'smoke/clips/twenty-four.mp4']); // prettier-ignore
    await expect(clips(page, 1)).toContainText('twenty-four');
    await page.locator('#shots .says textarea').nth(1).tap();
    await press(page, 'Pick a file of the project for shot 2').tap();
    if (process.env.LOOK) await page.locator('#script-panel').screenshot({ path: `${process.env.LOOK}/${width}.png` });
    await clips(page, 2).getByRole('button', { name: 'thirty.mp4' }).tap();
    expect(await line(page)).toEqual(['title', 'thirty.mp4', 'twenty-four.mp4', 'thirty.mp4', 'credits']);
    await press(page, 'Move shot 2').press('ArrowUp');
    await press(page, 'Arrange from script').tap();
    await press(page, 'Arrange').tap();
    expect(await line(page)).toEqual(['title', 'thirty.mp4', 'thirty.mp4', 'twenty-four.mp4', 'credits']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const small = await page.locator('#shots .film').evaluateAll((all) => all.flatMap((one) => [...one.querySelectorAll('button, .button')].filter((its) => its.checkVisibility() && its.getBoundingClientRect().height < 44).length)); // prettier-ignore
    if (width < 900) expect(small.every((many) => !many)).toBe(true);
    if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/page-${width}.png` });
    await context.close();
  });

test('a shot that is heard and not filmed has the background of the pack, until a clip is dropped on it', async ({
  page,
}) => {
  await write(page);
  await drop(page, 1, ['larger.mp4']);
  await expect(clips(page, 1)).toContainText('larger');
  await drop(page, 2, ['sound.mp4']);
  const behind = page.locator('#timeline .backdrop');
  await expect(behind).toHaveText(['Background']);
  const voice = async () => (await project(page)).layers.find(({ kind }) => kind === 'sound')!.items[0]!;
  const { at, lasts } = await voice();
  /** The colour at the top edge of the frame, and at its middle. */
  const seen = async (frame: number) => {
    await go(page, frame);
    return page.evaluate(async () => {
      const { width, height, data } = await window.cutup.pixels();
      return [0, Math.floor(height / 2)].map((y) => [...data.slice((y * width + (width >> 1)) * 4, (y * width + (width >> 1)) * 4 + 3)]); // prettier-ignore
    });
  };
  const colours = [[10, 10, 10], [243, 243, 242]]; // prettier-ignore
  expect(await seen(at + 5)).toEqual(colours);
  expect(await seen(at + lasts - 1)).toEqual(colours);
  // It is over what is on the timeline and no part of it, and a pack that is put on is seen in it.
  expect(await line(page)).toEqual(['title', 'larger.mp4', 'credits']);
  await page.evaluate(() => {
    const { editor } = window.cutup;
    editor.edit((from) => ({ ...from, pack: { colours: { paper: '#102030', ink: '#405060', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' }, fonts: {}, always: {} } })); // prettier-ignore
  });
  expect(await seen(at + 5)).toEqual([[64, 80, 96], [16, 32, 48]]); // prettier-ignore
  await press(page, 'Export video').click();
  await expect(page.locator('#checks')).toContainText(/Only the background is seen for .* in shot 2\./);
  await expect(page.locator('#checks')).not.toContainText('black');
  await page.keyboard.press('Escape');

  await drop(page, 2, ['thirty.mp4']);
  await expect(clips(page, 2)).toContainText('thirty');
  await expect(behind).toHaveCount(0);
  await press(page, 'Undo').click();
  await expect(behind).toHaveCount(1);
});
