/** Captions that go by the words as they are said: how each way is drawn, and how one is chosen for a voice that reads. */
import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Title } from '../src/core/cards';
import { seenAt } from '../src/core/at';
import type { Following } from '../src/core/following';
import { apart, colourAt, expect, go, item, lay, open, project, see, shown, test, video, type Drawn } from './app';

const title = (text: string): Title => ({ kind: 'title', text, style: 'captions' });
const spoken = (text: string, following?: Following) => [
  { layer: 'captions', one: shown('n50', title(text), following ? { following } : {}) },
];
/** Where one differs from another: how high that is, and how much of it is bright. */
const where = (one: Drawn, other: Drawn) => {
  const dots: [x: number, y: number][] = [];
  for (let i = 0; i < one.data.length; i += 4)
    if (Math.abs(one.data[i]! - other.data[i]!) > 60) dots.push([(i / 4) % one.width, Math.floor(i / 4 / one.width)]);
  const [xs, ys] = [dots.map(([x]) => x), dots.map(([, y]) => y)];
  const [left, right, top, end] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let bright = 0;
  for (let y = top; y <= end; y++) for (let x = left; x <= right; x++) if (one.data[(y * one.width + x) * 4]! > 150) bright++; // prettier-ignore
  return { high: end - top + 1, bright: bright / ((right - left + 1) * (end - top + 1)) };
};
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** A choice plays the caption at the line, which is stopped, so that a frame can be looked at. */
const stop = (page: Page) => press(page, 'Pause').click();
/** How many dots there are of a colour, each in parts of 255. */
const many = ({ data }: Drawn, colour: readonly number[]) => {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) if ([0, 1, 2].every((k) => Math.abs(data[i + k]! - colour[k]!) < 40)) sum++;
  return sum;
};
const [INK, YELLOW] = [[10, 10, 10], [255, 229, 0]] as const; // prettier-ignore

test('each way marks or brings the word that is said, and the rest stays where it was', async ({ page }) => {
  // As large as on a desk, where a word is more than a few dots high.
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'blocks.ttf');
  const text = 'Two whole days';
  const draw = (...all: (Following | undefined)[]) => see(page, ...all.map((one) => spoken(text, one)));
  const [still, before, first, second, last] = (await draw(undefined, { style: 'box', word: -1 }, { style: 'box', word: 0 }, { style: 'box', word: 1 }, { style: 'box', word: 2 })) as [Drawn, Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
  expect(apart(before, still).most).toBe(0);
  // A box of ink about each word, larger for a longer one.
  const ink = (one: Drawn) => many(one, INK) - many(still, INK);
  for (const one of [first, second, last]) expect(ink(one)).toBeGreaterThan(100);
  expect(ink(second)).toBeGreaterThan(ink(first));
  // The word in it is in another colour than the box, or nobody could read it.
  expect(where(second, still).bright).toBeGreaterThan(0.1);
  expect(apart(first, second).most).toBeGreaterThan(200);

  const [none, coloured] = (await draw({ style: 'colour', word: -1 }, { style: 'colour', word: 1 })) as [Drawn, Drawn];
  expect(apart(none, still).most).toBe(0);
  // Neither ink nor yellow has any blue in it.
  const blue = ({ data }: Drawn) => data.filter((one, i) => i % 4 === 2 && one > 60).length;
  expect(blue(still)).toBe(0);
  expect(blue(coloured)).toBeGreaterThan(20);

  // They come one by one, and once all of them have it is the caption as it is without.
  const come = (word: number, ...turns: number[]): Following => ({ style: 'arrive', word, way: 'rise', ...(turns.length ? { turns } : {}) }); // prettier-ignore
  const [nothing, one, two, coming, all] = (await draw(come(-1), come(0), come(1), come(2, 0.3), come(2))) as [Drawn, Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
  const block = [nothing, one, two, coming, all].map((one) => many(one, YELLOW));
  expect(block[0]).toBe(0);
  expect([...block].sort((a, b) => a - b)).toEqual(block);
  expect(apart(all, still).mean).toBeLessThan(0.2);

  const alone = (word: number, ...turns: number[]): Following => ({ style: 'single', word, way: 'pop', ...(turns.length ? { turns } : {}) }); // prettier-ignore
  const [empty, big, whole, again] = (await draw(alone(-1), alone(0), alone(1), alone(0))) as [Drawn, Drawn, Drawn, Drawn]; // prettier-ignore
  expect(many(empty, YELLOW)).toBe(0);
  expect(many(whole, YELLOW)).toBeGreaterThan(many(big, YELLOW));
  // It is larger than the line it is out of.
  expect(where(big, empty).high).toBeGreaterThan(1.3 * where(still, empty).high);
  // In the middle of its place across, and a frame is the same whatever was drawn before it.
  expect(colourAt(big, 0.5, 0.94)[2]).toBeLessThan(60);
  expect(colourAt(big, 0.08, 0.89)[0]).toBeLessThan(60);
  expect(apart(big, again).most).toBe(0);
});

test('every way, read from either side, over two lines, and of nothing one can say, is drawn', async ({ page }) => {
  await open(page, 'blocks.ttf');
  const long = 'This is a caption that goes on for long enough to have to be laid over two lines and not in one of them, or it would be past the edge of it'; // prettier-ignore
  for (const text of [long, 'שלום עולם טוב', 'שלום Ada 12', 'x'.repeat(200), '— \u{1F600} —', '你好世界'])
    for (const style of ['arrive', 'colour', 'box', 'single'] as const) {
      const last = text.split(' ').length - 1;
      const way = style === 'arrive' ? { way: 'reveal' } : style === 'single' ? { way: 'pop' } : {};
      const [still, end, half] = (await see(
        page,
        spoken(text),
        spoken(text, { style, word: last, ...way }),
        spoken(text, { style, word: 0, ...way, ...(way.way ? { turns: [0.5] } : {}) }),
      )) as [Drawn, Drawn, Drawn]; // prettier-ignore
      const name = `${style} of ${text.slice(0, 12)}`;
      expect(many(half, YELLOW), name).toBeGreaterThan(0);
      if (style === 'arrive') expect(apart(end, still).mean, name).toBeLessThan(0.3);
      else expect(apart(end, still).mean, name).toBeGreaterThan(0);
    }
});

test('a script is read aloud, and its captions follow the voice, by its own times', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('tab', { name: 'Script' }).click();
  await press(page, 'Add a shot').click();
  await page.keyboard.type('Our costs fell by 62%, from $4,000 to about $1,500 a month. So what should you do?');
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Record again, shot 1')).toBeVisible({ timeout: 20_000 });
  const voice = async () => (await project(page)).media.find((one) => one.voice)!;
  const { words, lasts } = await voice();
  expect(words!.map(({ says }) => says).join(' ')).toBe('Our costs fell by 62%, from $4,000 to about $1,500 a month. So what should you do?'); // prettier-ignore
  expect(words!.at(-1)!.to).toBeLessThan(lasts);

  // One that was read before the times were kept is asked again, and says the same.
  await page.evaluate(() => {
    const was = window.cutup.project();
    const media = was.media.map((one) => {
      const bare: { -readonly [key in keyof typeof one]: (typeof one)[key] } = { ...one };
      delete bare.words;
      return bare;
    });
    return window.cutup.load({ ...was, media });
  });
  expect((await voice()).words).toBeUndefined();
  await page.getByRole('tab', { name: 'Captions' }).click();
  await press(page, 'Begin from the script').click();
  await expect(page.locator('#captions-said')).toContainText('timed by the voice', { timeout: 20_000 });
  expect((await voice()).words).toEqual(words);
  const { captions } = await voice();
  expect(captions![0]).toMatchObject({ says: 'Our costs fell by 62%,', from: words![0]!.from });

  const panel = page.locator('#settings-captions');
  await page.locator('#captions-look').click();
  const follow = panel.getByLabel('Follow the voice');
  await expect(follow).toHaveValue('none');
  await follow.selectOption('Spoken word in a box');
  await expect.poll(async () => (await project(page)).follows).toBe('box');
  await expect(panel.getByLabel('Text animation')).toBeHidden();
  await stop(page);
  // At "$4,000" there is a box of ink that is not there before its caption has begun to be said.
  // It is said after the title, which came with the voice.
  const [spoken] = (await project(page)).layers.find(({ kind }) => kind === 'sound')!.items;
  const at = spoken!.at + Math.ceil(words![5]!.from / 100) + 3;
  const dark = async () => {
    const { data, width, height } = await page.evaluate(async () => {
      const { data, width, height } = await window.cutup.pixels();
      return { data: [...data], width, height };
    });
    return many({ data, width, height } as unknown as Drawn, YELLOW);
  };
  await go(page, at);
  const boxed = await dark();
  await follow.selectOption('Words arrive as they are said');
  await expect.poll(async () => (await project(page)).follows).toBe('arrive');
  await expect(panel.getByLabel('Text animation')).toBeVisible();
  await expect(panel.getByRole('group', { name: 'Animate by' })).toBeHidden();
  await stop(page);
  await go(page, at);
  expect(await dark()).toBeLessThan(boxed);
  await press(page, 'Undo').click();
  expect((await project(page)).follows).toBe('box');
  await follow.selectOption('None');
  await expect.poll(async () => 'follows' in (await project(page))).toBe(false);

  if (!process.env.SHOTS) return;
  mkdirSync(process.env.SHOTS, { recursive: true });
  for (const [style, frame] of [['arrive', at], ['colour', at], ['box', at], ['single', at]] as const) {
    await follow.selectOption(style);
    await expect.poll(async () => (await project(page)).follows).toBe(style);
    await stop(page);
    await go(page, frame);
    await page.locator('canvas').first().screenshot({ path: `${process.env.SHOTS}/follow-${style}.png` });
  } // prettier-ignore
  for (const [width, height] of [[1280, 800], [375, 667], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `${process.env.SHOTS}/panel-${width}.png`, fullPage: true });
  } // prettier-ignore
});

test('each frame has the words that are said by then, whatever is made ready for the frames after it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'heard.mp4');
  await lay(page, [item('n110', 0, 60, video((await project(page)).media[0]!.id))]);
  const was = await project(page);
  const media = was.media.find(({ heard }) => heard)!;
  // Four words in the second that the file is sure to have, a quarter of one from each to the next, and four in the one after it.
  const words = ['One', 'two', 'three', 'four'].map((says, i) => ({ says, from: i * 700, to: i * 700 + 600 }));
  const captions = [
    { says: 'One two', from: 0, to: 1400 },
    { says: 'three four', from: 1400, to: 2900 },
  ];
  const its = (more: object) => ({ ...was, media: was.media.map((one) => (one === media ? { ...one, words, captions } : one)), ...more }); // prettier-ignore
  for (const more of [
    { follows: 'arrive' },
    { follows: 'single' },
    { appears: { id: 'rise', by: 'letter', lasts: 14 } },
  ]) {
    expect(await page.evaluate((next) => window.cutup.load(next), its(more))).toEqual([]);
    const now = await project(page);
    // As words come, between two of them, and just before the next caption.
    for (const frame of [1, 4, 8, 12, 15, 17, 22]) {
      expect(seenAt(now, frame).at(-1)?.layer).toBe('captions');
      const most = await page.evaluate(async ([frame, seen]) => {
        await window.cutup.go(frame);
        const { data } = await window.cutup.pixels();
        const alone = await window.cutup.stage.see(seen);
        return data.reduce((most, one, i) => Math.max(most, Math.abs(one - alone.data[i]!)), 0);
      }, [frame, seenAt(now, frame)] as const); // prettier-ignore
      expect(most, `${JSON.stringify(more)} at ${frame}`).toBeLessThan(3);
    }
  }
});

test('a pack says how its captions follow the voice', async ({ page }) => {
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'New pack' }).click();
  const maker = page.locator('#making');
  const follow = maker.getByLabel('Follow the voice');
  await expect(follow).toHaveValue('');
  await follow.selectOption('Spoken word in a box');
  await maker.getByRole('button', { name: 'Undo' }).click();
  await expect(follow).toHaveValue('');
  await follow.selectOption('One word at a time');
  await maker.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.getByRole('button', { name: 'Use My pack' }).click();
  await expect.poll(async () => (await project(page)).pack?.follows).toBe('single');
});
