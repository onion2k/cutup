/** Cards: what is typed is what is drawn, whole and in its place, the same in every video, and in the file. */
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { CARDS, type Title } from '../src/core/cards';
import { FRAMES, LONGEST_TEXT, type FrameId } from '../src/core/project';
import { apart, BRICKS, colourAt, expect, go, item, lay, LEAVES, open, project, save, see, shown, test, video, type Drawn } from './app'; // prettier-ignore

const title = (text: string, more: Partial<Title> = {}): Title => ({ kind: 'title', text, style: 'title', ...more });
const ALWAYS = { series: 'The series', name: 'Ada', role: 'Maker', link: 'example.com' };
/** Has every card of the project in this font, and say who made it. */
const dress = (page: Page, font: string | undefined, always: Record<string, string> = ALWAYS) =>
  page.evaluate(
    ([font, always]) => {
      const its = window.cutup.project();
      const fonts = font ? { heading: font, body: font, label: font } : {};
      return window.cutup.load({ ...its, pack: { fonts, always } });
    },
    [font, always] as const,
  );
const one = async (page: Page, what: Title): Promise<Drawn> => (await see(page, [{ layer: 'n1', one: shown('n50', what) }]))[0]!; // prettier-ignore
/** From the left, top, right and bottom, where two differ, in parts of the frame. */
function where(a: Drawn, b: Drawn): readonly [number, number, number, number] | undefined {
  expect([b.width, b.height]).toEqual([a.width, a.height]);
  let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
  for (let i = 0; i < a.data.length; i += 4) {
    // By more than an edge that is rounded otherwise.
    if ([0, 1, 2].every((k) => Math.abs(a.data[i + k]! - b.data[i + k]!) < 24)) continue;
    const [x, y] = [(i / 4) % a.width, Math.floor(i / 4 / a.width)];
    [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  }
  return right < 0 ? undefined : [left / a.width, top / a.height, (right + 1) / a.width, (bottom + 1) / a.height];
}

test('a card is put in and changed by its controls, and all of it can be undone', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles(['smoke/clips/thirty.mp4', 'smoke/fonts/blocks.ttf']);
  await expect(page.locator('#bin li')).toHaveCount(2);
  // A font is on no layer, and there is no button to put it on one.
  await expect(page.getByRole('button', { name: 'Add blocks.ttf to the timeline' })).toHaveCount(0);
  expect((await project(page)).layers.map(({ items }) => items.length)).toEqual([0, 1]);

  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  const details = page.getByRole('region', { name: 'Details' });
  await expect(details.getByRole('heading', { name: 'Title' })).toBeVisible();
  const first = async () => (await project(page)).layers[1]!.items[0]!.what as Title;
  expect(await first()).toEqual(title('Your title'));
  const drawn = () => page.evaluate(() => window.cutup.pixels().then(({ data }) => data.reduce((sum, one, i) => (sum * 31 + one * (i % 7)) % 1e9, 0))); // prettier-ignore
  const before = await drawn();

  // Letter by letter, and one in the middle goes in the middle.
  const box = details.getByLabel('Title', { exact: true });
  await box.fill('');
  await box.pressSequentially('Two dys');
  await box.press('ArrowLeft');
  await box.press('ArrowLeft');
  await box.press('a');
  await expect(box).toHaveValue('Two days');
  await box.blur();
  await details.getByLabel('Subject').fill('Work');
  const every = page.getByRole('button', { name: 'Name and fonts on every card' });
  await every.click();
  await expect(page.getByRole('heading', { name: 'Look' })).toBeFocused();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Your name').blur();
  expect(await first()).toEqual(title('Two days', { words: { topic: 'Work' } }));
  expect((await project(page)).pack!.always).toEqual({ name: 'Ada' });
  await page.getByRole('button', { name: 'Back to editing' }).click();
  const typed = await drawn();
  expect(typed).not.toBe(before);

  await every.click();
  await page.getByRole('combobox', { name: 'Title font' }).selectOption('blocks.ttf');
  await page.getByRole('button', { name: 'Back to editing' }).click();
  expect(await drawn()).not.toBe(typed);
  // What was typed in one go is one step.
  for (const text of ['Two days', 'Two days', 'Two days', 'Your title']) {
    await page.getByRole('button', { name: 'Undo' }).click();
    expect((await first()).text).toBe(text);
  }
  expect((await project(page)).pack).toBeUndefined();
  expect(await drawn()).toBe(before);
});

test('credits go last and a name strip over the rest, and both are what they say', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/thirty.mp4');
  await expect(page.locator('#bin li')).toHaveCount(1);
  const cards = page.locator('#cards');
  await cards.getByRole('button', { name: 'Credits', exact: true }).click();
  await page.getByRole('tab', { name: 'Files' }).click();
  await go(page, 10);
  await cards.getByRole('button', { name: 'Name strip' }).click();
  const { layers } = await project(page);
  expect(layers.map(({ items }) => items.map(({ at, what }) => [at, what.kind === 'title' ? what.style : what.kind]))).toEqual([[], [[0, 'video'], [60, 'credits']], [[10, 'strip']]]); // prettier-ignore
  // It says nothing before it has a name, and then nothing of it is seen.
  const strip = () => page.evaluate(() => window.cutup.pixels().then(({ data, width, height }) => [...data.slice((Math.floor(height * 0.79) * width + Math.floor(width * 0.2)) * 4)].slice(0, 3))); // prettier-ignore
  const without = await strip();
  await page.getByRole('button', { name: 'Name and fonts on every card' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Back to editing' }).click();
  // Its edge is near, and is a little in it where it is drawn small.
  await expect.poll(async () => (await strip()).every((part) => part > 235)).toBe(true);
  expect(without.every((part) => part > 235)).toBe(false);
});

test('a font that is damaged is named, and is not taken', async ({ page }) => {
  const buffer = readFileSync('smoke/fonts/blocks.ttf').fill(7, 0, 900);
  await page.getByLabel('Add files').setInputFiles({ name: 'odd.ttf', mimeType: '', buffer });
  await expect(page.locator('#status')).toHaveText('odd.ttf is not a font this browser can read.');
  expect((await project(page)).media).toEqual([]);
});

test('cards of two videos are the same to the pixel but for their words', async ({ page }) => {
  const [font, leaves] = (await open(page, 'blocks.ttf', LEAVES)) as [string, string];
  await dress(page, font);
  await lay(page, [item('n101', 0, 9, title('x', { picture: leaves }))]);
  await dress(page, font);
  const a = await one(page, title('Two days', { picture: leaves }));
  const b = await one(page, title('One whole week of it', { picture: leaves }));
  const again = await one(page, title('Two days', { picture: leaves }));
  expect(apart(a, again).most).toBe(0);
  const [left, top, right, bottom] = where(a, b)!;
  const [x, y, w, h] = CARDS.title.lines.find(({ name }) => name === 'text')!.at.wide;
  expect(left).toBeGreaterThanOrEqual(x / 1920 - 0.003);
  expect(top).toBeGreaterThanOrEqual(y / 1080 - 0.005);
  expect(right).toBeLessThanOrEqual((x + w) / 1920 + 0.003);
  expect(bottom).toBeLessThanOrEqual((y + h) / 1080 + 0.005);
  // The picture is there, and the colours are those that were asked for.
  expect(where(a, await one(page, title('Two days')))).toBeDefined();
  expect(colourAt(a, 0.5, 0.005)).toEqual([10, 10, 10]);
  // The line is thin, and so a little of the ground is in it where it is drawn small.
  colourAt(a, 0.3, 0.213).forEach((part, i) => expect(Math.abs(part - [255, 176, 163][i]!)).toBeLessThan(8));
});

for (const shape of Object.keys(FRAMES) as FrameId[])
  test(`the longest words there can be are drawn inside their boxes, ${shape}`, async ({ page }) => {
    const [font] = await open(page, 'blocks.ttf');
    await page.evaluate((frame) => window.cutup.load({ ...window.cutup.project(), frame }), shape);
    // The picture is of another size on the page, which it is told of as that is next drawn.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const { width, height } = FRAMES[shape];
    for (const [style, card] of Object.entries(CARDS)) {
      const lines = card.lines.filter(({ name }) => name === 'text' || name in card.asks);
      if (!lines.length) continue;
      await dress(page, font, {});
      const none = await one(page, title('', { style }));
      for (const text of ['W'.repeat(LONGEST_TEXT), 'Wg '.repeat(LONGEST_TEXT / 3), 'two\nwords'])
        for (const { name } of lines) {
          const its = await one(page, title(name === 'text' ? text : '', { style, words: name === 'text' ? {} : { [name]: text } })); // prettier-ignore
          const [left, top, right, bottom] = where(none, its)!;
          const boxes = card.lines.filter((line) => line.name === name).map(({ at }) => at[shape]);
          const slack = 2 / none.width;
          expect(left).toBeGreaterThanOrEqual(Math.min(...boxes.map(([x]) => x)) / width - slack);
          expect(top).toBeGreaterThanOrEqual(Math.min(...boxes.map(([, y]) => y)) / height - slack);
          expect(right).toBeLessThanOrEqual(Math.max(...boxes.map(([x, , w]) => x + w)) / width + slack);
          expect(bottom).toBeLessThanOrEqual(Math.max(...boxes.map(([, y, , h]) => y + h)) / height + slack);
        }
    }
  });

test('a font and a picture are there the first time a card is drawn, and after the graphics card was lost', async ({
  page,
}) => {
  // prettier-ignore
  const [font, leaves] = (await open(page, 'blocks.ttf', LEAVES)) as [string, string];
  await dress(page, font);
  await lay(page, [item('n101', 0, 9, title('Two days', { picture: leaves }))]);
  const said = await page.evaluate(async (font) => {
    const sum = async () => (await window.cutup.pixels()).data.reduce((sum, one, i) => (sum * 31 + one * (i % 7)) % 1e9, 0); // prettier-ignore
    const pack = { fonts: { heading: font }, always: {} };
    await window.cutup.load({ ...window.cutup.project(), pack });
    await window.cutup.go(0);
    const first = await sum();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const later = await sum();
    await window.cutup.load({ ...window.cutup.project(), pack: undefined });
    const without = await sum();
    await window.cutup.load({ ...window.cutup.project(), pack });
    window.cutup.stage.lose(100);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return { first, later, without, back: await sum() };
  }, font);
  expect(said.later).toBe(said.first);
  expect(said.back).toBe(said.first);
  expect(said.without).not.toBe(said.first);
});

test('words that are smaller than they are to be read at are told of, until there are fewer', async ({ page }) => {
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  const note = page.getByText('Some of its words are too small');
  await expect(note).toBeHidden();
  await page.getByLabel('Subject').fill('W'.repeat(LONGEST_TEXT));
  await expect(note).toBeVisible();
  await page.getByLabel('Subject').fill('Work');
  await expect(note).toBeHidden();
});

test('what is written from right to left stands at the right, and no emoji is in pieces', async ({ page }) => {
  const none = await one(page, title(''));
  const right = where(none, await one(page, title('שלום')))!;
  const left = where(none, await one(page, title('Shalom')))!;
  const [x, , w] = CARDS.title.lines.find(({ name }) => name === 'text')!.at.wide;
  expect(left[0]).toBeCloseTo(x / 1920, 1);
  expect(right[2]).toBeCloseTo((x + w) / 1920, 1);
  expect(right[0]).toBeGreaterThan(left[0] + 0.1);
  expect(where(none, await one(page, title('\u{1F600}'.repeat(250))))).toBeDefined();
});

test('cards are in the file as the preview shows them, and once the page was loaded again', async ({ page }) => {
  const [thirty, font, bricks] = (await open(page, 'thirty.mp4', 'blocks.ttf', BRICKS)) as [string, string, string];
  const fade = { transition: { id: 'Fade', settings: {} } };
  const card = title('Two days', { words: { topic: 'Work' }, picture: bricks });
  await lay(
    page,
    // A card that becomes itself, and then a video, with a strip over both.
    [item('n101', 0, 8, card), item('n102', 4, 8, card, fade), item('n103', 9, 12, video(thirty), fade)],
    [item('n104', 6, 12, title('', { style: 'strip' }))],
  );
  await dress(page, font);
  const frames = [0, 5, 7, 10, 15];
  const preview = () =>
    page.evaluate(async (frames) => {
      const out: { width: number; height: number; text: string }[] = [];
      for (const frame of frames) {
        await window.cutup.go(frame);
        const { data, width, height } = await window.cutup.pixels();
        out.push({ width, height, text: btoa(Array.from(data, (one) => String.fromCharCode(one)).join('')) });
      }
      return out;
    }, frames);
  const drawn = (all: { width: number; height: number; text: string }[]): Drawn[] => all.map(({ width, height, text }) => ({ width, height, data: Buffer.from(text, 'base64') })); // prettier-ignore
  const before = drawn(await preview());
  // One becoming itself is itself.
  expect(apart(before[0]!, before[1]!).most).toBeLessThanOrEqual(2);

  const coming = page.waitForEvent('download');
  await save(page);
  const bytes = readFileSync(await (await coming).path()).toString('base64');
  await page.evaluate(() => window.cutup.keeping.flush());
  const [saved] = await page.evaluate((text) => {
    const file = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return window.cutup.open([new File([file], 'saved.mp4', { type: 'video/mp4' })]);
  }, bytes);
  const got = await see(page, ...frames.map((frame) => [{ layer: 'n1', one: shown('n50', video(saved!), { seconds: (frame + 0.5) / 30 + 0.001 }) }])); // prettier-ignore
  const means = got.map((one, i) => apart(one, before[i]!).mean);
  expect(Math.max(...means), JSON.stringify(means)).toBeLessThan(1.5);

  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window && window.cutup.project().media.length > 0);
  const after = drawn(await preview());
  // A video is decoded again, and what is drawn of the cards is just the same.
  for (const i of [0, 1, 2]) expect(apart(before[i]!, after[i]!).most).toBe(0);
});

test('a picture that takes long to be read is waited for', async ({ page }) => {
  const same = await page.evaluate(async () => {
    // Noise, as that is what takes the longest.
    const canvas = new OffscreenCanvas(3000, 3000);
    const context = canvas.getContext('2d')!;
    const noise = context.createImageData(3000, 3000);
    for (let i = 0, one = 1; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : (one = (one * 48271) % 2147483647) & 255; // prettier-ignore
    context.putImageData(noise, 0, 0);
    const [picture] = await window.cutup.open([new File([await canvas.convertToBlob()], 'noise.png', { type: 'image/png' })]); // prettier-ignore
    const what = { kind: 'title', text: 'Two days', style: 'title', picture };
    const items = [{ id: 'n101', at: 0, lasts: 9, what }];
    await window.cutup.load({ ...window.cutup.project(), layers: [{ id: 'n900', kind: 'picture', items }] });
    const sum = async () => (await window.cutup.pixels()).data.reduce((sum, one, i) => (sum * 31 + one * (i % 7)) % 1e9, 0); // prettier-ignore
    const first = await sum();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return first === (await sum());
  });
  expect(same).toBe(true);
});
