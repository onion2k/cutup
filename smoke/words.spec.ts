/** How words come on: each way begins from less than the whole card and ends at just that, and is set by its controls. */
import { canLeave, isThroughout, WAYS } from '../src/core/appearing';
import type { Title } from '../src/core/cards';
import type { Appearing } from '../src/core/project';
import { apart, expect, go, item, lay, open, project, save, see, settings, shown, test, type Drawn } from './app';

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
    for (const id of Object.keys(WAYS).filter((id) => !isThroughout(id)))
      for (const by of ['letter', 'word', 'all'] as const) {
        // No number is in these words to be counted, and that has a test of its own.
        if ((id === 'type' && by === 'all') || id === 'count') continue;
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

test('words leave by every way from just where they stay, to nothing', async ({ page }) => {
  await open(page, 'blocks.ttf');
  const plain = (what: Title) => [{ layer: 'n1', one: shown('n50', what) }];
  const [still, none] = (await see(page, plain(title()), plain(title({ text: '', words: {} })))) as [Drawn, Drawn];
  const words = unlike(still, none);
  for (const id of Object.keys(WAYS).filter(canLeave))
    for (const by of ['letter', 'word', 'all'] as const) {
      if (id === 'type' && by === 'all') continue;
      const at = (into: number) => [{ layer: 'n1', one: shown('n50', title(), { arriving: { id, by, lasts: LASTS, into, leaves: true } }) }]; // prettier-ignore
      const [before, middle, last, gone] = (await see(page, ...[LASTS - 1, 13, 0, -1].map(at))) as [Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
      const name = `${id} by ${by}`;
      expect(unlike(before, still), name).toBeLessThan(words * 0.25);
      expect(unlike(middle, still), name).toBeGreaterThan(0);
      expect(unlike(last, still), name).toBeGreaterThan(words * 0.4);
      expect(unlike(gone, none), name).toBe(0);
    }
  // A strip over a video takes all of itself along, and not its words alone.
  const strip = title({ style: 'strip', text: '', words: { name: 'Ada' } });
  const at = (into: number) => [{ layer: 'n1', one: shown('n50', strip, { arriving: { id: 'fade', by: 'word', lasts: LASTS, into, leaves: true } }) }]; // prettier-ignore
  const [there, over] = (await see(page, at(20), at(-1))) as [Drawn, Drawn];
  const lit = ({ data }: Drawn) => data.filter((one, i) => i % 4 === 0 && one > 120).length;
  expect(lit(there)).toBeGreaterThan(200);
  expect(lit(over)).toBe(0);
});

test('numbers count up, and what loops goes on by the letter', async ({ page }) => {
  await open(page, 'blocks.ttf');
  const what = title({ text: '1,200 users', words: {} });
  const at = (id: string, into: number, by: Appearing['by'] = 'word') => [{ layer: 'n1', one: shown('n50', what, { arriving: { id, by, lasts: LASTS, into } }) }]; // prettier-ignore
  const [still, ...counts] = (await see(page, [{ layer: 'n1', one: shown('n50', what) }], ...[6, 12, LASTS - 1].map((into) => at('count', into)))) as [Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
  expect(unlike(counts[0], still)).toBeGreaterThan(50);
  expect(unlike(counts[0], counts[1])).toBeGreaterThan(10);
  for (const id of ['wave', 'pulse', 'sway', 'drawn'])
    for (const by of ['letter', 'word', 'all'] as const) {
      const [a, b, again, long] = (await see(page, at(id, 8, by), at(id, 30, by), at(id, 8, by), at(id, 500, by))) as [Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
      expect(apart(a, b).most, `${id} by ${by}`).toBeGreaterThan(20);
      expect(apart(a, again).most, id).toBe(0);
      // Nothing of it goes far, however long it has gone on.
      expect(unlike(long, still), id).toBeLessThan(unlike(still, counts[0]) * 20);
    }
});

test('what moves for as long as the card is there goes where it says', async ({ page }) => {
  await open(page, 'blocks.ttf');
  const drawn = (what: Title, id: string, ...all: number[]) =>
    see(page, ...all.map((into) => [{ layer: 'n1', one: shown('n50', what, { arriving: { id, by: 'word', lasts: 100, into } }) }])); // prettier-ignore
  const plain = (what: Title) => [{ layer: 'n1', one: shown('n50', what) }];
  const [still, none] = (await see(page, plain(title()), plain(title({ text: '', words: {} })))) as [Drawn, Drawn];
  const words = unlike(still, none);
  // All but nothing of them is seen as they begin to go across, and they are near their place in the middle.
  const [comes, there, goes] = (await drawn(title(), 'across', 0, 50, 99)) as [Drawn, Drawn, Drawn];
  for (const one of [comes, goes]) expect(unlike(one, none)).toBeLessThan(words * 0.15);
  expect(unlike(there, still)).toBeLessThan(words * 0.2);
  // One that grows is as it stays by the end, and a drift is halfway in the middle.
  expect(unlike((await drawn(title(), 'grow', 99))[0]!, still)).toBeLessThan(words * 0.2);
  expect(unlike((await drawn(title(), 'drift', 50))[0]!, still)).toBeLessThan(words * 0.2);
  // Nothing but its ground is left of one that has rolled by, marks and all.
  const [below, mid, above] = (await drawn(title(), 'roll', 0, 50, 99)) as [Drawn, Drawn, Drawn];
  const colours = ({ data, width }: Drawn, row: number) => new Set(Array.from({ length: width }, (_, i) => data[(row * width + i) * 4])); // prettier-ignore
  expect(colours(below, 20).size + colours(above, above.height - 20).size).toBe(2);
  expect(unlike(mid, below)).toBeGreaterThan(words * 0.5);

  // Credits, at rest and one part at a time: each part is by itself, and the last stays.
  const list = title({ style: 'list', text: 'Host: Ada\n\nThe end' });
  const empty = (await see(page, plain(title({ style: 'list', text: 'x' }))))[0]!;
  const rows = ({ data, width, height }: Drawn) => Array.from({ length: height }, (_, y) => y).filter((y) => Array.from({ length: width }, (_, x) => data[(y * width + x) * 4]!).some((one) => one > 120)).length; // prettier-ignore
  const [first, last] = (await drawn(list, 'turns', 25, 99)) as [Drawn, Drawn];
  const all = (await see(page, plain(list)))[0]!;
  for (const one of [first, last]) expect(rows(one)).toBeGreaterThan(5);
  expect(rows(first) + rows(last)).toBeLessThanOrEqual(rows(all) + 4);
  expect(unlike(first, last)).toBeGreaterThan(50);
  expect(rows(empty)).toBeGreaterThan(0);

  // Over a video a line runs along inside its own box, and the same frame is the same whatever came before.
  const strip = title({ style: 'ticker', text: 'Wide words '.repeat(20) });
  const [a, b, again] = (await drawn(strip, 'ticker', 40, 60, 40)) as [Drawn, Drawn, Drawn];
  expect(unlike(a, b)).toBeGreaterThan(50);
  expect(apart(a, again).most).toBe(0);
  // The bar is 40 wide at either end of 1920 where nothing runs.
  const end = ({ data, width, height }: Drawn) => Math.max(...Array.from({ length: Math.floor(width * 0.018) }, (_, x) => data[(Math.round(height * 0.044) * width + x) * 4]!)); // prettier-ignore
  expect([end(a), end(b)]).toEqual([10, 10]);
});

test('credits are put in rolling, typed, given more time and undone', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/thirty.mp4');
  await expect(page.locator('#bin li')).toHaveCount(1);
  await page.locator('#cards').getByRole('button', { name: 'Rolling credits' }).click();
  const details = page.getByRole('region', { name: 'Details' });
  const its = async () => (await project(page)).layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title')!; // prettier-ignore
  expect((await its()).what).toMatchObject({ style: 'list', appears: { id: 'roll' } });
  const way = settings(page).locator('[data-of="Text animation"] select').first();
  await expect(way).toHaveValue('roll');
  await expect(way.locator('optgroup')).toHaveCount(2);
  for (const name of ['Animate by', 'Takes']) await expect(settings(page).getByRole('group', { name })).toBeHidden();
  await expect(details.getByText('This card is over before')).toBeHidden();

  // More than goes by in that time is said, and put right by a button.
  const { lasts } = await its();
  const fast = details.getByText('faster than most people can read');
  await expect(fast).toBeHidden();
  const box = details.getByLabel('Credits', { exact: true });
  await box.fill('Filmed by: Ada\n'.repeat(30));
  await box.blur();
  await expect(fast).toBeVisible();
  await details.getByRole('button', { name: 'Give it more time' }).click();
  await expect(fast).toBeHidden();
  expect((await its()).lasts).toBeGreaterThan(lasts * 1.5);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await its()).lasts).toBe(lasts);

  // The captions have none of those that go on throughout.
  await page.getByRole('tab', { name: 'Captions' }).click();
  await expect(page.locator('#settings-captions').getByLabel('Text animation').locator('option[value=roll]')).toHaveCount(0); // prettier-ignore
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
  await cards.getByRole('button', { name: 'Credits', exact: true }).click();
  await page.getByRole('tab', { name: 'Files' }).click();
  await cards.getByRole('button', { name: 'Title', exact: true }).click();
  const details = page.getByRole('region', { name: 'Details' });
  await page.getByRole('button', { name: 'More settings' }).click();
  const more = settings(page).getByRole('group', { name: 'Text animation' });
  const way = more.getByLabel('Text animation');
  await expect(way).toHaveValue('');
  await expect(more.getByRole('group', { name: 'Animate by' })).toBeHidden();
  const all = async () => (await project(page)).layers.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'title' ? [what.appears] : []))); // prettier-ignore

  await way.selectOption('Drop in');
  expect(await all()).toEqual([{ id: 'drop', by: 'word', lasts: 30 }, undefined]);
  // It plays that by itself, and stops once it has been seen.
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const frame = await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30));
  expect(frame).toBeGreaterThanOrEqual(44);
  expect(frame).toBeLessThan(60);

  await more.getByRole('button', { name: 'Letter', exact: true }).click();
  await more.getByRole('spinbutton', { name: 'Takes' }).fill('1.5');
  await more.getByRole('spinbutton', { name: 'Takes' }).blur();
  expect((await all())[0]).toEqual({ id: 'drop', by: 'letter', lasts: 45 });
  await way.selectOption('Typewriter');
  await expect(more.getByRole('button', { name: 'All the text' })).toBeDisabled();
  // They leave as they come, until it is said otherwise, and that is watched too.
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await more.getByLabel('As it leaves').selectOption('Slide out');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const end = await page.evaluate(() => Math.round(window.cutup.playing.seconds * 30));
  expect(end).toBeGreaterThan(60);
  await more.getByLabel('Leave by').selectOption('Word');
  await more.getByRole('spinbutton', { name: 'Leaving takes' }).fill('0.5');
  await more.getByRole('spinbutton', { name: 'Leaving takes' }).blur();
  const goes = async () => (await project(page)).layers.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'title' ? [what.leaves] : []))); // prettier-ignore
  expect(await goes()).toEqual([{ id: 'slide', by: 'word', lasts: 15 }, undefined]);
  await more.getByRole('button', { name: 'Same on every card' }).click();
  expect(await goes()).toEqual([{ id: 'slide', by: 'word', lasts: 15 }, { id: 'slide', by: 'word', lasts: 15 }]); // prettier-ignore
  expect(await all()).toEqual([
    { id: 'type', by: 'letter', lasts: 45 },
    { id: 'type', by: 'letter', lasts: 45 },
  ]);
  await expect(more.getByRole('button', { name: 'Same on every card' })).toBeHidden();

  await page.getByRole('button', { name: 'Back to editing' }).click();
  const over = details.getByText('This card is over before');
  await expect(over).toBeHidden();
  await details.getByRole('spinbutton', { name: 'Length' }).fill('1');
  await details.getByRole('spinbutton', { name: 'Length' }).blur();
  await expect(over).toBeVisible();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Undo' }).click();
  expect((await all())[1]).toBeUndefined();
  await page.getByRole('button', { name: 'More settings' }).click();
  // What goes on throughout does not leave, and a loop is by the letter or the word.
  await way.selectOption('Go in a wave');
  await expect(more.getByLabel('As it leaves')).toBeHidden();
  await expect(more.getByRole('group', { name: 'Animate by' })).toBeVisible();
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
  const looks = page.getByRole('button', { name: 'How they look' });
  await looks.click();
  const way = settings(page).getByLabel('Text animation');
  await way.selectOption('Rise up');
  expect((await project(page)).appears).toEqual({ id: 'rise', by: 'word', lasts: 12 });
  // It plays that by itself, and is not gone about in before it has stopped.
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to editing' }).click();
  await expect(looks).toBeFocused();
  // Gone to, it is there to be read.
  await panel.getByRole('button', { name: 'Go to caption 1' }).click();
  expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBe(12);
  await looks.click();
  await way.selectOption('None');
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
