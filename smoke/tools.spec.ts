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

/** A sound of so many tenths of a second, each as loud as is said, from 0 to 9. */
function talk(loud: string): ReturnType<typeof picture> {
  const each = 4800;
  const bytes = Buffer.alloc(44 + loud.length * each * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(48000, 24);
  bytes.writeUInt32LE(96000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let i = 0; i < loud.length * each; i++)
    bytes.writeInt16LE(Math.round(Number(loud[Math.floor(i / each)]) * 3000 * Math.sin(i / 20)), 44 + i * 2);
  return { name: 'Talk.wav', mimeType: 'audio/wav', buffer: bytes };
}

test('silences are shown on a sound, and cut out by the button and by the key', async ({ page }) => {
  // Two seconds of talk, one of none, one of talk, half a second of none and one of talk.
  await put(page, talk('88888888889999999999000000000088888888880000088888888889'));
  await at(page, 'Talk').click();
  const was = await laid(page);
  expect(was.at(-1)).toBe('Talk 0+168');
  /** How much of the middle of the item is a line right across, which is there only through what is to be cut. */
  const struck = () =>
    at(page, 'Talk').locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
      const solid = (x: number, y: number) => data[(y * width + x) * 4 + 3]! > 250;
      let many = 0;
      for (let x = 0; x < width; x++) if (solid(x, height / 2) && !solid(x, height / 2 - 6)) many++;
      return many / width;
    }); // prettier-ignore
  expect(await struck()).toBe(0);
  await details(page).getByRole('button', { name: 'Find the silences' }).click();
  const part = details(page).getByRole('group', { name: 'Silences' });
  await expect(part.getByRole('status')).toHaveText('2 silences, 1.0 s in all');
  await expect.poll(struck).toBeCloseTo((22 + 7) / 168, 1);
  await part.getByRole('spinbutton', { name: 'Longer than' }).fill('0.8');
  await press(page, 'Tab');
  await expect(part.getByRole('status')).toHaveText('1 silence, 0.7 s in all');
  expect(await laid(page)).toEqual(was);
  await part.getByRole('button', { name: 'Leave them' }).click();
  await expect(part).toHaveCount(0);
  await expect.poll(struck).toBe(0);
  await at(page, 'Talk').focus();
  await press(page, 'q');
  await part.getByRole('spinbutton', { name: 'Longer than' }).fill('0.5');
  await press(page, 'Tab');
  await part.getByRole('spinbutton', { name: 'Left at each end' }).fill('0');
  await press(page, 'Tab');
  await expect(part.getByRole('status')).toHaveText('2 silences, 1.5 s in all');
  await at(page, 'Talk').focus();
  await press(page, 'q');
  expect((await laid(page)).at(-1)).toBe('Talk 0+60, Talk 60+30, Talk 90+33');
  await expect(page.locator('#said')).toHaveText('2 silences, 1.5 s in all, cut');
  await undo(page).click();
  expect(await laid(page)).toEqual(was);
  await at(page, 'Talk').click();
  await press(page, 'q');
  await part.getByRole('button', { name: 'Cut them out' }).click();
  expect((await laid(page)).at(-1)).toMatch(/^Talk 0\+60, Talk 60/);
  await details(page).getByRole('button', { name: 'Find the silences' }).click();
  await expect(part.getByRole('status')).toHaveText('There are none like this.');
  await expect(part.getByRole('button', { name: 'Cut them out' })).toBeDisabled();
});

test('a sound layer goes quieter under what is said on another', async ({ page }) => {
  await put(page, talk('55555555555555555555555555555555555555555555555555'));
  await tool(page, 'Add sound layer').click();
  const { name, mimeType, buffer } = talk('0000000000000000000000000999990000000000000000000');
  await page.getByLabel('Add files').setInputFiles({ name: `Voice ${name}`, mimeType, buffer });
  await expect(page.locator('.item')).toHaveCount(2);
  // It is put after the other, and goes under it on the layer that was added.
  await at(page, 'Voice').click();
  await press(page, 'Shift+ArrowDown');
  await details(page).getByRole('spinbutton', { name: 'Start' }).fill('0');
  await press(page, 'Tab');
  expect((await project(page)).layers.map(({ items }) => items.map(({ at }) => at))).toEqual([[0], [], [0]]);
  /** How loud it is in the first second, and in the last half of the one after the voice. */
  const loud = async () => {
    await page.waitForFunction(() => window.cutup.playing.heard);
    return page.evaluate(() => {
      const { left } = window.cutup.playing.mix!;
      const most = (from: number, to: number) => left.subarray(from * 1600, to * 1600).reduce((most, one) => Math.max(most, Math.abs(one)), 0); // prettier-ignore
      return most(92, 104) / most(10, 30);
    });
  };
  expect(await loud()).toBeCloseTo(1, 1);
  await page.locator('.head', { hasText: 'Sound 1' }).click();
  const box = details(page).getByRole('checkbox', { name: 'Quieter under speech' });
  const down = details(page).getByRole('spinbutton', { name: 'Goes down to' });
  await expect(down).toBeHidden();
  await box.check();
  await expect.poll(loud).toBeCloseTo(0.25, 1);
  await down.fill('50');
  await press(page, 'Tab');
  await expect.poll(loud).toBeCloseTo(0.5, 1);
  await undo(page).click();
  await undo(page).click();
  await expect(box).not.toBeChecked();
  // And from the item, by the key.
  await at(page, 'Talk').first().click();
  await press(page, 'u');
  await expect(details(page).getByRole('checkbox', { name: 'Quieter under speech' })).toBeChecked();
  await press(page, 'u');
  expect((await project(page)).layers.every((layer) => !('under' in layer))).toBe(true);
});
