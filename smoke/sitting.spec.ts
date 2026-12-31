/** Where captions are on the picture: how their lines lie, and how one is sent elsewhere by the controls that people use. */
import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Title } from '../src/core/cards';
import type { Following } from '../src/core/following';
import type { Across, Down } from '../src/core/project';
import { expect, go, item, lay, open, project, see, shown, test, video, type Drawn } from './app';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** What is behind the words, which is yellow, in parts of the frame: its sides, its top and its bottom. */
function block({ data, width, height }: Pick<Drawn, 'width' | 'height'> & { readonly data: ArrayLike<number> }) {
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i]! < 200 || data[i + 1]! < 180 || data[i + 2]! > 90) continue;
    const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  return { left: left / width, right: (right + 1) / width, top: top / height, bottom: (bottom + 1) / height };
}
const drawn = (page: Page, text: string, across: Across, down: Down, following?: Following) =>
  see(page, [{ layer: 'captions', one: shown('n50', { kind: 'title', text, style: 'captions' } satisfies Title, { sits: { across, down }, ...(following ? { following } : {}) }) }]).then(([one]) => block(one!)); // prettier-ignore

test('lines lie where they are to, whichever way they are read and however they come', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'blocks.ttf');
  const long = 'This is a caption that goes on for long enough to have to be laid over two lines and not in one of them, or it would be past'; // prettier-ignore
  const ways: (Following | undefined)[] = [
    undefined,
    { style: 'box', word: 1 },
    { style: 'arrive', word: 1, way: 'rise' },
    { style: 'single', word: 1, way: 'pop' },
  ];
  // The place of the words is from 112 to 1808 of 1920.
  const [from, to] = [112 / 1920, 1808 / 1920];
  for (const text of ['Two days', 'שלום עולם', long])
    for (const following of ways) {
      const name = `${text.slice(0, 9)} ${following?.style}`;
      const [left, centre, right] = [await drawn(page, text, 'left', 'bottom', following), await drawn(page, text, 'centre', 'bottom', following), await drawn(page, text, 'right', 'bottom', following)]; // prettier-ignore
      expect(centre.right, name).toBeGreaterThan(centre.left);
      // Of a long one that is still coming only the first words are there, and they are where they will be.
      if (text !== long || following?.style !== 'arrive') {
        expect(Math.abs(centre.left + centre.right - 1), name).toBeLessThan(0.006);
        expect(Math.abs(left.left - from), name).toBeLessThan(0.004);
        expect(Math.abs(right.right - to), name).toBeLessThan(0.004);
      } else {
        const whole = await drawn(page, text, 'centre', 'bottom');
        expect(Math.abs(centre.left - whole.left), name).toBeLessThan(0.05);
        expect(centre.right, name).toBeLessThan(whole.right - 0.2);
      }
      for (const one of [left, right]) expect(one.top, name).toBe(centre.top);
    }
  const [top, middle] = [await drawn(page, 'Two days', 'centre', 'top'), await drawn(page, 'Two days', 'centre', 'middle')]; // prettier-ignore
  // It begins at 112 of 1080, and one line is as far from the top as from the bottom.
  expect(Math.abs(top.top - 112 / 1080)).toBeLessThan(0.005);
  expect(Math.abs(middle.top + middle.bottom - 1)).toBeLessThan(0.008);
});

test('all captions are put somewhere else, and one of them by itself', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'heard.mp4');
  await lay(page, [item('n110', 0, 60, video((await project(page)).media[0]!.id))]);
  const was = await project(page);
  const captions = [
    { says: 'One two', from: 0, to: 1400 },
    { says: 'three four', from: 1400, to: 2900 },
  ];
  await page.evaluate((next) => window.cutup.load(next), { ...was, media: was.media.map((one) => (one.heard ? { ...one, captions } : one)) }); // prettier-ignore
  const at = async (frame: number) => {
    await go(page, frame);
    return block(await page.evaluate(async () => {
      const { data, width, height } = await window.cutup.pixels();
      return { data: [...data], width, height };
    })); // prettier-ignore
  };
  const its = async () => {
    const { sits, media } = await project(page);
    return [sits, ...media.find(({ captions }) => captions)!.captions!.map(({ sits }) => sits)];
  };
  await page.getByRole('tab', { name: 'Captions' }).click();
  const panel = page.locator('#captions-panel');
  const all = page.getByLabel('Place of all captions');
  const place = async (where: string) => {
    await press(page, 'How they look').click();
    await all.selectOption(where);
    await press(page, 'Back to editing').click();
  };
  await expect(all).toBeHidden();
  await press(page, 'How they look').click();
  await expect(all).toHaveValue('bottom centre');
  await press(page, 'Back to editing').click();
  const usual = await at(5);
  expect(Math.abs(usual.left + usual.right - 1)).toBeLessThan(0.01);
  expect(usual.top).toBeGreaterThan(0.75);

  await place('Top, on the left');
  await expect.poll(its).toEqual([{ across: 'left', down: 'top' }, undefined, undefined]);
  expect((await at(5)).bottom).toBeLessThan(0.3);

  // The second, by itself, while the line is on the first: it is gone to, so that what came of it is seen.
  await panel.getByLabel('Caption 2', { exact: true }).focus();
  const one = panel.getByLabel('Place of this one');
  await expect(one).toHaveValue('');
  await expect(one.locator('option').first()).toHaveText('As all the others: top, on the left');
  await one.selectOption('Middle, on the right');
  await expect.poll(its).toEqual([{ across: 'left', down: 'top' }, undefined, { across: 'right', down: 'middle' }]);
  await expect(panel.locator('li[aria-current] textarea')).toHaveValue('three four');
  const [first, second] = [await at(5), await at(20)];
  expect(first.left).toBeLessThan(0.07);
  expect(second.right).toBeGreaterThan(0.93);
  expect(Math.abs(second.top + second.bottom - 1)).toBeLessThan(0.02);
  await press(page, 'Undo').click();
  await expect(one).toHaveValue('');
  await press(page, 'Redo').click();
  await expect(one).toHaveValue('middle right');

  if (process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true });
    for (const [width, height] of [[1280, 800], [375, 667], [320, 568]] as const) {
      await page.setViewportSize({ width, height });
      await one.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `${process.env.SHOTS}/sits-${width}.png` });
    } // prettier-ignore
  }
  await one.selectOption({ index: 0 });
  await expect.poll(its).toEqual([{ across: 'left', down: 'top' }, undefined, undefined]);
  await place('Bottom, centred');
  await expect.poll(async () => 'sits' in (await project(page))).toBe(false);
});

test('a pack says how the lines of its captions lie', async ({ page }) => {
  await page.locator('#wearing').click();
  await press(page, 'New pack').click();
  const maker = page.locator('#making');
  const lines = maker.getByLabel('Lines of captions');
  await expect(lines).toHaveValue('centre');
  await lines.selectOption('On the left');
  await maker.getByRole('button', { name: 'Keep', exact: true }).click();
  await press(page, 'Use My pack').click();
  await expect.poll(async () => (await project(page)).pack?.across).toBe('left');
});
