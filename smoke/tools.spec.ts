/** The editing tools, each by its button and by its key, and each of them one step back. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { BRICKS, expect, go, LEAVES, project, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const clip = (name: string) => ({ name, mimeType: 'video/mp4', buffer: readFileSync(`smoke/clips/${name}`) });
/** Puts files on the timeline as somebody does, and waits until they are there. */
async function put(page: Page, ...files: ReturnType<typeof picture>[]): Promise<void> {
  await page.getByLabel('Add files').setInputFiles(files);
  await expect(page.locator('.item')).toHaveCount(files.length);
  await expect(page.locator('#status')).toBeEmpty();
}
const PICTURES = [picture('Leaves.svg', LEAVES), picture('Bricks.svg', BRICKS)];
/** What is on each layer, from the front to the back, with the sounds last. */
const laid = async (page: Page) => {
  const { layers, media } = await project(page);
  return [...layers].reverse().map(({ items }) =>
    items.map(({ at, lasts, what }) => {
      const name = 'media' in what ? media.find(({ id }) => id === what.media)!.name.split('.')[0]! : '';
      return `${name} ${at}+${lasts}`;
    }).join(', ')); // prettier-ignore
};
const FIRST = 'Leaves 0+120, Bricks 90+120';
const at = (page: Page, name: string) => page.locator('.item', { hasText: name });
const tool = (page: Page, name: string) => page.getByRole('toolbar', { name: 'Timeline' }).getByRole('button', { name, exact: true }); // prettier-ignore
const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const itemsOf = async (page: Page) => (await project(page)).layers.flatMap(({ items }) => items);

test('a video goes at another speed, by a slider and by a number', async ({ page }) => {
  await put(page, clip('thirty.mp4'));
  const was = (await itemsOf(page))[0]!;
  await at(page, 'thirty').click();
  const box = details(page).getByRole('spinbutton', { name: 'Speed' });
  await box.fill('50');
  await press(page, 'Tab');
  const speed = async () => {
    const [{ lasts, what }] = (await itemsOf(page)) as [typeof was];
    return [lasts, 'speed' in what && what.speed];
  };
  expect(await speed()).toEqual([was.lasts * 2, 50]);
  await undo(page).click();
  // There and back in one pull, it is as it was to the frame.
  const slider = details(page).getByRole('slider', { name: 'Speed' });
  const { x, y, width, height } = (await slider.boundingBox())!;
  await page.mouse.move(x + 8 + ((width - 16) * 75) / 375, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width - 8, y + height / 2, { steps: 9 });
  await page.mouse.up();
  expect(await speed()).toEqual([Math.floor(was.lasts / 4), 400]);
  await undo(page).click();
  expect(await speed()).toEqual([was.lasts, 100]);
  await slider.focus();
  await press(page, 'ArrowRight', 'ArrowRight');
  expect((await speed())[1]).toBe(102);
  await undo(page).click();
  await undo(page).click();
  expect(await speed()).toEqual([was.lasts, 100]);
  await expect(undo(page)).toBeEnabled();
});

test('an item is copied, pasted and duplicated, by the buttons and by the keys', async ({ page }) => {
  await put(page, ...PICTURES);
  await expect(tool(page, 'Copy')).toBeDisabled();
  await expect(tool(page, 'Paste')).toBeDisabled();
  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await tool(page, 'Duplicate').click();
  expect((await laid(page))[0]).toBe('Leaves 0+120, Leaves 120+120, Bricks 210+120');
  await expect(at(page, 'Leaves').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await undo(page).click();
  expect((await laid(page))[0]).toBe(FIRST);
  await at(page, 'Bricks').click();
  await press(page, 'ControlOrMeta+d');
  expect((await laid(page))[0]).toBe(`${FIRST}, Bricks 210+120`);
  await press(page, 'ControlOrMeta+z');

  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await tool(page, 'Copy').click();
  await go(page, 190);
  await tool(page, 'Paste').click();
  // The next one goes after it, as the line is at its end.
  await press(page, 'ControlOrMeta+v');
  expect((await laid(page))[0]).toBe(`${FIRST}, Leaves 210+120, Leaves 330+120`);
  await press(page, 'ControlOrMeta+z', 'ControlOrMeta+z');
  expect((await laid(page))[0]).toBe(FIRST);
  // Onto the layer that is chosen, where one is.
  await tool(page, 'Add picture layer').click();
  await go(page, 30);
  await press(page, 'ControlOrMeta+v');
  expect((await laid(page)).slice(0, 2)).toEqual(['Leaves 30+120', FIRST]);
});

test('only the look is pasted, and words in a field are copied as words', async ({ page }) => {
  await put(page, ...PICTURES);
  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await expect(details(page).getByRole('button', { name: 'Paste the look' })).toBeDisabled();
  const size = details(page).getByRole('spinbutton', { name: 'Size' });
  await size.fill('50');
  await press(page, 'Tab');
  await details(page).getByRole('button', { name: 'Fill the frame' }).focus();
  await at(page, 'Leaves').focus();
  await press(page, 'ControlOrMeta+c');
  await size.click({ clickCount: 3 });
  await press(page, 'ControlOrMeta+c', 'ControlOrMeta+v');
  expect((await laid(page))[0]).toBe(FIRST);
  const sizes = async () => (await itemsOf(page)).map(({ place }) => place.size);
  await at(page, 'Bricks').click();
  await details(page).getByRole('button', { name: 'Paste the look' }).click();
  expect(await sizes()).toEqual([0.5, 0.5]);
  await undo(page).click();
  expect(await sizes()).toEqual([0.5, 1]);
  await at(page, 'Bricks').focus();
  await press(page, 'ControlOrMeta+Shift+v');
  expect(await sizes()).toEqual([0.5, 0.5]);
  expect((await laid(page))[0]).toBe(FIRST);
});

test('a sound comes in and goes, is taken off its picture, and the picture is punched in', async ({ page }) => {
  await put(page, clip('heard.mp4'));
  await at(page, 'heard').click();
  const { lasts } = (await itemsOf(page))[0]!;
  await details(page).getByRole('spinbutton', { name: 'Fade in' }).fill('0.5');
  await press(page, 'Tab');
  await details(page).getByRole('slider', { name: 'Fade out' }).focus();
  await press(page, 'ArrowRight', 'ArrowRight');
  const fades = async () => (await itemsOf(page)).map(({ fades }) => fades);
  expect(await fades()).toEqual([{ in: 15, out: 2 }]);
  await undo(page).click();
  expect(await fades()).toEqual([{ in: 15, out: 1 }]);
  // It is mixed by them: as loud from half a second on as with none, and not before.
  await page.waitForFunction(() => window.cutup.playing.heard);
  const loud = () =>
    page.evaluate(() => {
      const { left, right } = window.cutup.playing.mix!;
      const most = (from: number, to: number) => left.subarray(from * 1600, to * 1600).reduce((most, one, i) => Math.max(most, Math.abs(one), Math.abs(right[from * 1600 + i]!)), 0); // prettier-ignore
      return [most(0, 2), most(30, 60)];
    });
  const [first, rest] = await loud();
  expect(rest!).toBeGreaterThan(0.05);
  expect(first!).toBeLessThan(rest! / 3);

  await details(page).getByRole('button', { name: 'Take the sound off' }).click();
  expect((await laid(page)).map((all) => all.length > 0)).toEqual([true, true]);
  await expect(details(page).getByText('Sound 1')).toBeVisible();
  const [sound, video] = await itemsOf(page);
  expect([sound!.what.kind, sound!.lasts, sound!.fades, video!.volume, video!.fades]).toEqual(['sound', lasts, { in: 15, out: 1 }, 0, undefined]); // prettier-ignore
  await undo(page).click();
  await page.locator('.item').first().focus();
  await press(page, 'a');
  expect(await itemsOf(page)).toHaveLength(2);
  await expect(page.locator('#said')).toHaveText('Its sound is on a layer of its own');
  await page.locator('.item').first().click();
  await press(page, 'a');
  await expect(page.locator('#status')).toHaveText('This video says nothing already.');

  await go(page, 20);
  await press(page, 'p');
  const sizes = async () => (await project(page)).layers[1]!.items.map(({ at, place }) => [at, place.size]);
  expect(await sizes()).toEqual([[0, 1], [20, 1.2]]); // prettier-ignore
  await expect(page.locator('#status')).toBeEmpty();
  await go(page, 40);
  await press(page, 'Shift+p');
  expect(await sizes()).toEqual([[0, 1], [20, 1.2], [40, 1]]); // prettier-ignore
  await undo(page).click();
  await page.locator('.item').nth(1).click();
  await details(page).getByRole('button', { name: 'Punch out' }).click();
  expect(await sizes()).toHaveLength(3);
  await undo(page).click();
  await undo(page).click();
  expect(await sizes()).toEqual([[0, 1]]);
});
