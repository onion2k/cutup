/** Cards that are drawn from their text: put in by their pictures, typed on, and seen to build up, in the frame that is shown and in every shape. */
import { expect as is } from '@playwright/test';
import { MORE } from '../src/core/figures';
import { clearOf } from '../src/core/clear';
import type { Title } from '../src/core/cards';
import { FRAMES, LONGEST_TEXT, type FrameId } from '../src/core/project';
import { expect, go, project, see, settings, shown, test, type Drawn } from './app';

const FIGURES = Object.keys(MORE).filter((id) => MORE[id]!.figure);
const title = (style: string, more: Partial<Title> = {}): Title => ({ kind: 'title', style, text: MORE[style]!.text, ...more }); // prettier-ignore
/** How many dots differ from the paper, which is what the first corner has. */
const ink = ({ data }: Drawn) => {
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(data[i + k]! - data[k]!) > 24)) count++;
  return count;
};

test('a chart is chosen by its picture, says what is typed, builds up, and is undone', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/thirty.mp4');
  await expect(page.locator('#bin li')).toHaveCount(1);
  const more = page.locator('#cards details');
  const chart = more.getByRole('button', { name: 'Bar chart' });
  await expect(chart).toBeHidden();
  await more.getByText('Charts, lists and more').click();
  await expect(more.getByRole('button')).toHaveText(Object.values(MORE).map(({ name }) => name));
  // Each is drawn, and no two are the same.
  const pictures = () => more.locator('canvas').evaluateAll((all) => (all as HTMLCanvasElement[]).map((one) => one.toDataURL())); // prettier-ignore
  await expect.poll(async () => new Set(await pictures()).size).toBe(Object.keys(MORE).length);
  await chart.click();
  const its = async () => (await project(page)).layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title')!; // prettier-ignore
  expect((await its()).what).toEqual(title('bars', { appears: { id: 'build', by: 'word', lasts: 30 } }));
  const details = page.getByRole('region', { name: 'Details' });
  const box = details.getByLabel('What it shows');
  await box.fill('Sales\nMay: 10\nJune: 90');
  await box.blur();
  expect(((await its()).what as Title).text).toBe('Sales\nMay: 10\nJune: 90');

  // More and more of it is there, and what was pressed for is shown with all of it there.
  const { at, lasts } = await its();
  const drawn = () => page.evaluate(() => window.cutup.pixels());
  const counts = [];
  for (const into of [0, 20, 45, lasts - 2]) {
    await go(page, at + into);
    counts.push(ink((await drawn()) as unknown as Drawn));
  }
  expect(counts).toEqual([...counts].sort((a, b) => a - b));
  expect(counts[3]).toBeGreaterThan(counts[0]! * 1.5);

  // It has nothing to do with the ways in which the words of others come.
  const way = settings(page).locator('[data-of="Text animation"] select').first();
  await expect(way.locator('option')).toHaveText(['None', 'Build up']);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(((await its()).what as Title).text).toBe(MORE.bars!.text);
});

for (const shape of Object.keys(FRAMES) as FrameId[])
  test(`what is drawn stays where no app lies over it, however much it says, ${shape}`, async ({ page }) => {
    await page.evaluate((frame) => window.cutup.load({ ...window.cutup.project(), frame }), shape);
    const clear = clearOf(shape) ?? { left: 0.03, top: 0.03, right: 0.97, bottom: 0.97 };
    const long = ['Nobody reads that much. '.repeat(21), 'A long name of something: 12\n'.repeat(17), 'W'.repeat(500)];
    for (const style of FIGURES) {
      const all = [MORE[style]!.text, ...long.map((text) => text.slice(0, LONGEST_TEXT))];
      const pictures = await see(page, ...all.map((text, i) => [{ layer: 'n1', one: shown(`n5${i}`, title(style, { text })) }])); // prettier-ignore
      for (const [i, { width, height, data }] of pictures.entries()) {
        let out = 0;
        let some = 0;
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const k = (y * width + x) * 4;
            if (![0, 1, 2].some((c) => Math.abs(data[k + c]! - data[c]!) > 40)) continue;
            some++;
            const [across, down] = [x / width, y / height];
            if (across < clear.left - 0.01 || across > clear.right + 0.01 || down < clear.top - 0.01 || down > clear.bottom + 0.01) out++; // prettier-ignore
          }
        is.soft(out, `${style} of text ${i}`).toBe(0);
        is.soft(some, `${style} of text ${i}`).toBeGreaterThan(50);
      }
    }
  });
