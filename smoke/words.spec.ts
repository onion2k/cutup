/** How words come on: each way begins from less than the whole card and ends at just that, and is set by its controls. */
import { WAYS } from '../src/core/appearing';
import type { Title } from '../src/core/cards';
import type { Appearing } from '../src/core/project';
import { apart, expect, go, item, lay, open, project, save, see, shown, test, type Drawn } from './app';

const title = (more: Partial<Title> = {}): Title => ({ kind: 'title', text: 'Two whole days\nof work', style: 'title', words: { topic: 'Work' }, ...more }); // prettier-ignore
const LASTS = 30;
/** How many dots differ by more than an edge that is rounded otherwise. */
const unlike = (a: Drawn, b: Drawn) => {
  let many = 0;
  for (let i = 0; i < a.data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(a.data[i + k]! - b.data[i + k]!) > 60)) many++; // prettier-ignore
  return many;
};

for (const style of ['title', 'captions'])
  test(`words come by every way to just where they stay, ${style}`, async ({ page }) => {
    await open(page, 'blocks.ttf');
    const what = title({ style });
    const at = (id: string, by: Appearing['by'], into: number) => [{ layer: 'n1', one: shown('n50', what, { arriving: { id, by, lasts: LASTS, into } }) }]; // prettier-ignore
    const [still, none] = (await see(page, [{ layer: 'n1', one: shown('n50', what) }], [{ layer: 'n1', one: shown('n50', title({ style, text: '', words: {} })) }])) as [Drawn, Drawn]; // prettier-ignore
    const words = unlike(still, none);
    expect(words).toBeGreaterThan(200);
    // By the letter is not by the word, whichever was drawn before.
    const [word, letter] = (await see(page, at('fade', 'word', 12), at('fade', 'letter', 12))) as [Drawn, Drawn];
    expect(apart(word, letter).most).toBeGreaterThan(20);
    for (const id of Object.keys(WAYS))
      for (const by of ['letter', 'word', 'all'] as const) {
        if (id === 'type' && by === 'all') continue;
        const [first, middle, last, again] = (await see(page, ...[0, 10, LASTS - 1, 10].map((into) => at(id, by, into)))) as [Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
        const name = `${id} by ${by}`;
        expect(unlike(first, still), name).toBeGreaterThan(words * 0.1);
        expect(unlike(middle, still), name).toBeGreaterThan(0);
        // At its last frame it is all but at rest, by a dot or two, so nothing jumps.
        expect(unlike(last, still), name).toBeLessThan(words * 0.25);
        // A frame is the same whatever was drawn before it.
        expect(apart(middle, again).most, name).toBe(0);
      }
  });

test('letters, an emoji and what is read from the right are each where they stay', async ({ page }) => {
  await open(page, 'blocks.ttf');
  for (const text of ['AVAVA Tomorrow', 'So \u{1F468}\u200D\u{1F469}\u200D\u{1F467} good', 'שלום עולם', 'مرحبا بالعالم', 'שלום Ada 12', 'x'.repeat(300)]) {
    const what = title({ text });
    const one = (into?: number) => [{ layer: 'n1', one: shown('n50', what, into === undefined ? {} : { arriving: { id: 'type', by: 'letter', lasts: LASTS, into } }) }]; // prettier-ignore
    const [still, last] = (await see(page, one(), one(LASTS - 1))) as [Drawn, Drawn];
    expect(unlike(still, last), text).toBeLessThan(30);
  } // prettier-ignore
});

test('how the words of a card come is chosen, watched, given to every card and undone', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/thirty.mp4');
  await expect(page.locator('#bin li')).toHaveCount(1);
  const cards = page.locator('#cards');
  await cards.getByRole('button', { name: 'Credits' }).click();
  await page.getByRole('tab', { name: 'Files' }).click();
  await cards.getByRole('button', { name: 'Title', exact: true }).click();
  const details = page.getByRole('region', { name: 'Details' });
  const way = details.getByLabel('Text animation');
  await expect(way).toHaveValue('');
  await expect(details.getByRole('group', { name: 'Animate by' })).toBeHidden();
  const all = async () => (await project(page)).layers.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'title' ? [what.appears] : []))); // prettier-ignore

  await way.selectOption('Drop in');
  expect(await all()).toEqual([{ id: 'drop', by: 'word', lasts: 30 }, undefined]);
  // It plays that by itself, and stops once it has been seen.
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const frame = await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30));
  expect(frame).toBeGreaterThanOrEqual(44);
  expect(frame).toBeLessThan(60);

  await details.getByRole('button', { name: 'Letter', exact: true }).click();
  await details.getByRole('spinbutton', { name: 'Takes' }).fill('1.5');
  await details.getByRole('spinbutton', { name: 'Takes' }).blur();
  expect((await all())[0]).toEqual({ id: 'drop', by: 'letter', lasts: 45 });
  await way.selectOption('Typewriter');
  await expect(details.getByRole('button', { name: 'All the text' })).toBeDisabled();
  await details.getByRole('button', { name: 'Same on every card' }).click();
  expect(await all()).toEqual([
    { id: 'type', by: 'letter', lasts: 45 },
    { id: 'type', by: 'letter', lasts: 45 },
  ]);
  await expect(details.getByRole('button', { name: 'Same on every card' })).toBeHidden();

  const over = details.getByText('This card is over before');
  await expect(over).toBeHidden();
  await details.getByRole('spinbutton', { name: 'Length' }).fill('1');
  await details.getByRole('spinbutton', { name: 'Length' }).blur();
  await expect(over).toBeVisible();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Undo' }).click();
  expect((await all())[1]).toBeUndefined();
  await way.selectOption('None');
  expect(await all()).toEqual([undefined, undefined]);
});

test('captions come as their panel says, and the file is as the preview', async ({ page }) => {
  const [media] = (await open(page, 'thirty.mp4')) as [string];
  await page.evaluate((media) => {
    const { media: files } = window.cutup.project();
    const captions = [{ says: 'Said in the clip', from: 0, to: 6000 }];
    const what = { kind: 'video', media, from: 0, speed: 100 };
    return window.cutup.load({ version: 1, frame: 'wide', made: 999, media: files.map((one) => ({ ...one, captions })), layers: [{ id: 'n900', kind: 'picture', items: [{ id: 'n101', at: 0, lasts: 60, what }] }] }); // prettier-ignore
  }, media);
  await page.getByRole('tab', { name: 'Captions' }).click();
  const panel = page.locator('#captions-panel');
  await panel.getByLabel('Text animation').selectOption('Rise up');
  expect((await project(page)).appears).toEqual({ id: 'rise', by: 'word', lasts: 12 });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  // Gone to, it is there to be read.
  await panel.getByRole('button', { name: 'Go to caption 1' }).click();
  expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBe(12);
  await panel.getByLabel('Text animation').selectOption('None');
  expect((await project(page)).appears).toBeUndefined();
});

test('a card with words on their way is saved, and drawn at a frame as it was before', async ({ page }) => {
  const what = title({ appears: { id: 'pop', by: 'letter', lasts: 12 } });
  await lay(page, [item('n101', 0, 20, what)]);
  const sum = () => page.evaluate(() => window.cutup.pixels().then(({ data }) => data.reduce((all, one, i) => (all * 31 + one * (i % 7)) % 1e9, 0))); // prettier-ignore
  const sums: number[] = [];
  for (const frame of [3, 6, 15]) {
    await go(page, frame);
    sums.push(await sum());
  }
  expect(new Set(sums).size).toBe(3);
  const saved = page.waitForEvent('download');
  await save(page);
  expect((await saved).suggestedFilename()).toContain('.mp4');
  await go(page, 6);
  expect(await sum()).toBe(sums[1]);
});
