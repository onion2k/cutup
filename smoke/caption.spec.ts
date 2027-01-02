/** Captions: begun from the script, corrected and timed as somebody does it, and seen on the picture and in the file. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { MODELS } from '../src/voices/models';
import {
  apart,
  colourAt,
  expect,
  go,
  item,
  late,
  open,
  project,
  save,
  see,
  shown,
  test,
  video,
  type Drawn,
} from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const file = (name: string) => ({ name, mimeType: 'video/mp4', buffer: readFileSync(`smoke/clips/${name}`) });
const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();
const box = (page: Page, nth: number) => page.getByRole('textbox', { name: `Caption ${nth}`, exact: true });
const press = (page: Page, name: string) =>
  page
    .locator('#script-panel')
    .getByRole('button', { name, exact: name === 'Delete' })
    .click();
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const captions = async (page: Page) => (await project(page)).media.flatMap(({ captions = [] }) => captions);
const says = async (page: Page) => (await captions(page)).map((one) => one.says);
const times = async (page: Page) => (await captions(page)).map(({ from, to }) => [from, to]);
/** The usual block behind the words, just in from its top edge and over its words, in the middle across, in a frame 16 by 9. */
const YELLOW = [255, 229, 0];
async function block(page: Page, x = 0.5, y = 894 / 1080): Promise<number[]> {
  return page.evaluate(async ([x, y]) => {
    const { data, width, height } = await window.cutup.pixels();
    return [...data.subarray((Math.floor(y * height) * width + Math.floor(x * width)) * 4)].slice(0, 3);
  }, [x, y] as const); // prettier-ignore
}
const near = (a: readonly number[], b: readonly number[]) => a.every((one, i) => Math.abs(one - b[i]!) < 12);

/** A clip of three seconds that is heard all through, and a script. */
async function begin(page: Page, script = 'This is the first of them. And this one comes after it.'): Promise<void> {
  await page.getByLabel('Add files').setInputFiles([file('heard.mp4')]);
  await expect(page.locator('.item')).toHaveCount(1);
  await tab(page, 'Script');
  await page.getByRole('button', { name: 'Add a shot' }).click();
  await page.getByRole('textbox', { name: 'Narration of shot 1' }).fill(script);
  await tab(page, 'Script');
  await press(page, 'Begin from the script');
  await expect(box(page, 1)).toBeVisible();
}

test('they begin as the words of the script, and are on the picture while they are said', async ({ page }) => {
  await tab(page, 'Script');
  await expect(page.getByRole('button', { name: 'Begin from the script' })).toBeDisabled();
  await begin(page);
  expect(await says(page)).toEqual(['This is the first of them.', 'And this one comes after it.']);
  await expect(page.locator('#captions-said')).toContainText('2 captions, timed by guess');
  const [[, middle], [next, end]] = (await times(page)) as [number[], number[]];
  expect(next).toBeGreaterThanOrEqual(middle!);
  expect(end).toBeLessThanOrEqual(9000);
  const frame = Math.floor(next! / 100);
  await page.getByRole('button', { name: 'Go to caption 2' }).click();
  expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBeGreaterThanOrEqual(frame);
  await expect.poll(async () => near(await block(page), YELLOW)).toBe(true);
  await expect(page.locator('#shots .caption').nth(1)).toHaveAttribute('aria-current', 'true');
  // One press is one step back, and then nothing is on the picture.
  await undo(page).click();
  expect(await captions(page)).toEqual([]);
  await expect.poll(async () => near(await block(page), YELLOW)).toBe(false);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(box(page, 2)).toHaveValue('And this one comes after it.');
});

test('one asked for before its code has come is put in once it has', async ({ page }) => {
  const come = await late(page, 'captioning');
  await page.getByLabel('Add files').setInputFiles([file('heard.mp4')]);
  await expect(page.locator('.item')).toHaveCount(1);
  await tab(page, 'Script');
  await press(page, 'Add a caption at the line');
  expect(await captions(page)).toEqual([]);
  come();
  await expect(box(page, 1)).toBeFocused();
  expect(await captions(page)).toHaveLength(1);
});

test('they are typed, cut in two, joined and taken out without the mouse', async ({ page }) => {
  await begin(page);
  await box(page, 1).focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' Yes');
  expect((await says(page))[0]).toBe('This is the first of them. Yes');
  await page.keyboard.press('Enter');
  await expect(box(page, 2)).toBeFocused();
  for (const key of ['Home', ...Array<string>(8).fill('ArrowRight'), 'Enter']) await page.keyboard.press(key);
  expect(await says(page)).toEqual(['This is the first of them. Yes', 'And this', 'one comes after it.']);
  await expect(box(page, 3)).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(box(page, 2)).toBeFocused();
  await page.keyboard.type('other ');
  expect((await says(page))[1]).toBe('And this other one comes after it.');
  // The way back is the project's, and what was typed in one go is one step.
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(box(page, 3)).toHaveValue('one comes after it.');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(box(page, 1)).toHaveValue('This is the first of them.');
  await box(page, 2).focus();
  await press(page, 'Delete');
  await expect(box(page, 1)).toBeFocused();
  await press(page, 'Delete all captions');
  expect(await captions(page)).toEqual([]);
  expect((await project(page)).media[0]).not.toHaveProperty('captions');
  await expect(page.getByRole('button', { name: 'Begin from the script' })).toBeFocused();
  // What is typed after a rest is a step of its own.
  await press(page, 'Begin from the script');
  await box(page, 1).focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' First');
  await page.waitForFunction(() => !window.cutup.editor.busy);
  await page.keyboard.type(' second');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(box(page, 1)).toHaveValue('This is the first of them. First');
});

test('they are timed by the line, and stay on their words as the clip is cut and moved', async ({ page }) => {
  await begin(page);
  await box(page, 2).click();
  await go(page, 60);
  await press(page, 'Starts here');
  expect((await times(page))[1]![0]).toBe(6000);
  await go(page, 79);
  await press(page, 'Ends here');
  expect((await times(page))[1]).toEqual([6000, 8000]);
  await go(page, 20);
  await press(page, 'Ends here');
  await expect(page.locator('#captions-said')).toContainText('It cannot end there');
  // One is put in at the line, once that is where none is.
  await press(page, 'Add a caption at the line');
  await expect(page.locator('#captions-said')).toContainText('Put the line where a clip or a voice is heard');
  await go(page, 85);
  await press(page, 'Add a caption at the line');
  await expect(box(page, 3)).toBeFocused();
  await page.keyboard.type('Bye');
  expect((await captions(page))[2]).toEqual({ says: 'Bye', from: 8500, to: 9000 });

  // Cut at 40 and the first of it taken away: what was at 60 is at 20.
  await go(page, 40);
  await page.getByRole('button', { name: 'Split' }).click();
  await page.evaluate(() => {
    const [, { items }] = window.cutup.project().layers as [unknown, { items: { id: string }[] }];
    window.cutup.editor.choose({ kind: 'item', id: items[0]!.id });
  });
  await page.locator('#delete').click();
  const starts = (await project(page)).layers[1]!.items[0]!.at;
  await go(page, starts + 19);
  await expect(page.locator('#shots .caption').nth(1)).not.toHaveAttribute('aria-current');
  await go(page, starts + 20);
  await expect(page.locator('#shots .caption[aria-current] textarea')).toHaveValue('And this one comes after it.');
});

test('they are kept, and in the file as the preview shows them', async ({ page }) => {
  await begin(page);
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect(await says(page)).toHaveLength(2);
  const [[first, middle], [next]] = (await times(page)) as [number[], number[]];
  const frames = [first! / 100 + 2, middle! / 100 - 2, next! / 100 + 2].map(Math.floor);
  const previewed: Drawn[] = [];
  for (const frame of frames) {
    await go(page, frame);
    const { width, height, data } = await page.evaluate(() => window.cutup.pixels().then(({ width, height, data }) => ({ width, height, data: btoa(Array.from(data, (one) => String.fromCharCode(one)).join('')) }))); // prettier-ignore
    previewed.push({ width, height, data: Buffer.from(data, 'base64') });
  }
  // The sound is left out, as not every browser can write it.
  await page.evaluate(() => {
    const its = window.cutup.project();
    return window.cutup.load({ ...its, media: its.media.map((one) => ({ ...one, heard: false })) });
  });
  const coming = page.waitForEvent('download');
  await save(page);
  const bytes = readFileSync(await (await coming).path()).toString('base64');
  const id = await page.evaluate(async (text) => {
    const file = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return (await window.cutup.open([new File([file], 'saved.mp4', { type: 'video/mp4' })]))[0]!;
  }, bytes);
  const got = await see(page, ...frames.map((frame) => [{ layer: 'n1', one: shown('n50', video(id), { seconds: (frame + 0.5) / 30 + 0.001 }) }])); // prettier-ignore
  got.forEach((one, i) => {
    expect(near(colourAt(one, 0.5, 894 / 1080), YELLOW), `${frames[i]}: ${colourAt(one, 0.5, 894 / 1080).join()}`).toBe(true); // prettier-ignore
    expect(apart(one, previewed[i]!).mean).toBeLessThan(1.5);
  });
});

test('they are in the look of the pack, in every shape, and are not among the cards that are put in', async ({
  page,
}) => {
  // prettier-ignore
  const [heard, font] = (await open(page, 'heard.mp4', 'blocks.ttf')) as [string, string];
  await page.evaluate(([heard, font, items]) => {
    const { media } = window.cutup.project();
    const captions = [{ says: 'A caption that is as long as they come, or so', from: 0, to: 9000 }];
    return window.cutup.load({ version: 1, frame: 'wide', made: 999, media: media.map((one) => (one.id === heard ? { ...one, captions } : one)), layers: [{ id: 'n900', kind: 'picture', items }], pack: { fonts: { body: font }, colours: { second: '#00ff00' } } });
  }, [heard, font, [item('n101', 0, 90, video(heard))]] as const); // prettier-ignore
  const places = { wide: [0.5, 894 / 1080], square: [0.5, 902 / 1080], portrait: [0.5, 1130 / 1350], tall: [0.5, 1094 / 1920] } as const; // prettier-ignore
  for (const [shape, [x, y]] of Object.entries(places)) {
    await page.getByLabel('Aspect ratio').selectOption(shape);
    await expect.poll(async () => near(await block(page, x, y), [0, 255, 0]), shape).toBe(true);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/captions-${shape}.png` });
  }
  await expect(page.locator('#cards').getByRole('button')).toHaveText([
    'Title',
    'Credits',
    'Name strip',
    'Rolling credits',
    'Running line',
  ]);
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`the panel fits at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await begin(page, 'Most videos lose people in three seconds. Here is why, and what I do about it. The first thing I do is cut the hello.'); // prettier-ignore
    await box(page, 2).click();
    await go(page, 40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const wrong = await page.evaluate((least) =>
      [...document.querySelectorAll<HTMLElement>('#script-panel button, #script-panel textarea, [role="tab"]')]
        .filter((one) => one.checkVisibility() && (one.offsetHeight < least || one.offsetWidth < least || one.scrollWidth > one.clientWidth + 1 || one.getBoundingClientRect().right > innerWidth))
        .map((one) => `${one.outerHTML.slice(0, 90)} ${one.offsetWidth} by ${one.offsetHeight}`), width < 900 ? 44 : 24); // prettier-ignore
    expect(wrong).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/captions-panel-${width}.png`, fullPage: true }); // prettier-ignore
  });

test.describe('with no script', () => {
  const hears = (page: Page) => page.locator('#hear-captions');
  const add = async (page: Page, name: string) => {
    await page.getByLabel('Add files').setInputFiles([file(name)]);
    await expect(page.locator('.item')).toHaveCount(1);
  };
  test('they are written down from what is said, on the device, and are there as it is said', async ({ page }) => {
    test.setTimeout(150_000);
    const asked: string[] = [];
    page.on('request', (request) => asked.push(`${request.method()} ${request.url()}`));
    await tab(page, 'Script');
    await expect(hears(page)).toBeDisabled();
    await add(page, 'said.mp4');
    expect(asked.some((one) => one.includes('/ears-'))).toBe(false);
    await expect(page.getByRole('button', { name: 'Begin from the script' })).toBeDisabled();
    await hears(page).click();
    await expect(hears(page)).toHaveText('Stop listening');
    await expect(page.locator('#captions-heard')).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hearing.png` });
    // It is worked on meanwhile, and what is heard goes with the clip.
    await go(page, 30);
    await page.getByRole('button', { name: 'Split' }).click();
    await expect(page.locator('#captions-said')).toContainText('written down from what is said', { timeout: 120_000 });
    await expect(page.locator('#captions-heard')).toBeHidden();
    await expect(page.locator('.item')).toHaveCount(2);
    const all = await captions(page);
    const plain = (text: string) => text.toLowerCase().replace(/[^a-z ]/g, '');
    expect(plain(all.map(({ says }) => says).join(' '))).toBe('and so my fellow americans ask not what your country can do for you ask what you can do for your country'); // prettier-ignore
    for (const { says } of all) expect(says.length).toBeLessThanOrEqual(42);
    // He says `ask not` at 3.3 s, and `ask what you` at 8.2 s, as is seen in how loud it is.
    const begins = (words: string) => all.find(({ says }) => plain(says).startsWith(words))!.from / 3000;
    expect(Math.abs(begins('ask not') - 3.3)).toBeLessThan(0.25);
    expect(Math.abs(begins('ask what') - 8.2)).toBeLessThan(0.25);
    // When each word is said is kept, for captions that go by that.
    const { words } = (await project(page)).media.find(({ captions }) => captions)!;
    expect(words!.map(({ says }) => says).join(' ')).toBe(all.map(({ says }) => says).join(' '));
    for (const { from } of all) expect(words!.some((one) => one.from === from)).toBe(true);
    await expect(box(page, 1)).toHaveValue(all[0]!.says);
    await go(page, Math.ceil(all[1]!.from / 100) + 3);
    await expect.poll(async () => near(await block(page), YELLOW)).toBe(true);
    if (process.env.SHOTS)
      for (const [width, height] of [
        [1280, 800],
        [375, 667],
        [320, 568],
      ] as const) {
        // prettier-ignore
        await page.setViewportSize({ width, height });
        await page.screenshot({ path: `${process.env.SHOTS}/heard-${width}.png`, fullPage: true });
      }
    // Only the page's own scripts were asked for, and the model once, by neither of which anything is sent.
    const own = new URL(page.url()).origin;
    const model = `GET ${MODELS.ears.url}`;
    expect(asked.filter((one) => one === model)).toHaveLength(1);
    for (const one of asked.filter((one) => one !== model))
      expect(one).toMatch(new RegExp(`^GET (blob:)?${own}/(assets/[\\w.-]+\\.(js|css)$|[\\w-]*$)`));
    expect(asked.filter((one) => one.includes('/ears-'))).toHaveLength(1);
    // It is one step back, and is stopped at once.
    await undo(page).click();
    expect(await captions(page)).toEqual([]);
    await expect(page.locator('.item')).toHaveCount(2);
    await hears(page).press('Enter');
    await expect(hears(page)).toHaveText('Stop listening');
    await hears(page).press('Enter');
    await expect(page.locator('#captions-said')).toHaveText('It was stopped, and nothing was changed.');
    await expect(hears(page)).toHaveText('Write down what is said');
    await expect(hears(page)).toBeFocused();
    expect(await captions(page)).toEqual([]);
  });
  test('it says that no words were heard, and leaves what was typed', async ({ page }) => {
    test.setTimeout(120_000);
    await add(page, 'heard.mp4');
    await tab(page, 'Script');
    await press(page, 'Add a caption at the line');
    await page.keyboard.type('Mine');
    await hears(page).click();
    await expect(page.locator('#captions-said')).toContainText('No words were heard', { timeout: 90_000 });
    expect(await says(page)).toEqual(['Mine']);
  });
});
