/** Everything there is to do on the page, by the mouse and by the keyboard, as somebody does it. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
  BRICKS,
  colourAt,
  expect,
  go,
  item,
  lay,
  LEAVES,
  open,
  project,
  settings as apart,
  talk,
  test,
  video,
} from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
/** Three images on the timeline, each four seconds long and one second into the next. */
async function three(page: Page): Promise<void> {
  await page.getByLabel('Add files').setInputFiles([picture('Leaves.svg', LEAVES), picture('Bricks.svg', BRICKS), picture('Ferns.svg', LEAVES)]); // prettier-ignore
  await expect(page.locator('#time')).toHaveText('0:00.0 of 0:10.0');
  await expect(page.locator('#status')).toBeEmpty();
}
/** Where the items of each layer are, from the front layer to the back. */
const laid = async (page: Page) => {
  const { layers, media } = await project(page);
  return [...layers].reverse().map(({ items }) =>
    items.map(({ at, lasts, what }) => {
      const name = 'media' in what ? media.find(({ id }) => id === what.media)!.name.split('.')[0]! : '';
      return `${name} ${at}+${lasts}`;
    }).join(', ')); // prettier-ignore
};
const FIRST = 'Leaves 0+120, Bricks 90+120, Ferns 180+120';
const at = (page: Page, name: string) => page.locator('.item', { hasText: name });
const join = (page: Page, i: number) => page.locator('.join').nth(i);
/** How many pixels a frame takes. */
const scaleOf = async (page: Page) => (await at(page, 'Leaves').first().boundingBox())!.width / 120;
/** Drags from a place on something, in parts of it, by so many pixels. */
async function drag(
  page: Page,
  name: string,
  from: number,
  by: number,
  down = 0,
  more: () => Promise<void> = async () => {},
) {
  // prettier-ignore
  const box = (await at(page, name).first().boundingBox())!;
  const [x, y] = [box.x + (from < 0 ? box.width + from : from), box.y + 12];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by / 2, y + down / 2, { steps: 3 });
  await page.mouse.move(x + by, y + down, { steps: 3 });
  await more();
  await page.mouse.up();
}
const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const details = (page: Page) => page.getByRole('region', { name: 'Details' });

test('an item is moved by the mouse, and caught by the edge of another', async ({ page }) => {
  await three(page);
  const scale = await scaleOf(page);
  // Four pixels short of the end of Bricks.
  await drag(page, 'Ferns', 60, 30 * scale - 4);
  expect(await laid(page)).toEqual(['Leaves 0+120, Bricks 90+120, Ferns 210+120', '']);
  await expect(at(page, 'Ferns')).toHaveAttribute('aria-pressed', 'true');
  await undo(page).click();
  expect(await laid(page)).toEqual([FIRST, '']);
  await page.getByRole('button', { name: 'Redo' }).click();
  expect((await laid(page))[0]).toContain('Ferns 210+120');
  await undo(page).click();
  // It is let go of where it is, and by the frame, with nothing to catch it.
  await page.getByRole('button', { name: 'Snap' }).click();
  await drag(page, 'Ferns', 60, 30 * scale - 4);
  expect((await laid(page))[0]).toMatch(/Ferns 20[789]\+120/);
});

test('an item is moved to another layer by the mouse, and never to one of another kind', async ({ page }) => {
  await three(page);
  await page.getByRole('button', { name: 'Add picture layer' }).click();
  expect(await laid(page)).toEqual(['', FIRST, '']);
  const rise = (await page.locator('.lane').first().boundingBox())!.y - (await page.locator('.lane').nth(1).boundingBox())!.y; // prettier-ignore
  await drag(page, 'Bricks', 60, 0, rise);
  expect(await laid(page)).toEqual(['Bricks 90+120', 'Leaves 0+120, Ferns 180+120', '']);
  await expect(at(page, 'Bricks')).toHaveAttribute('aria-pressed', 'true');
  // Over the sounds it stays on its own layer, and goes along that.
  await drag(page, 'Bricks', 60, 90 * (await scaleOf(page)), -2 * rise);
  expect(await laid(page)).toEqual(['Bricks 180+120', 'Leaves 0+120, Ferns 180+120', '']);
});

test('both ends of an item are trimmed by the mouse', async ({ page }) => {
  await three(page);
  const scale = await scaleOf(page);
  await drag(page, 'Leaves', 3, 20 * scale);
  await drag(page, 'Ferns', -3, -40 * scale);
  expect((await laid(page))[0]).toMatch(/^Leaves (19|20|21)\+(99|100|101), Bricks 90\+120, Ferns 180\+(79|80|81)$/);
  // The end of one that has another over it, once it is chosen.
  await undo(page).click();
  await undo(page).click();
  expect((await laid(page))[0]).toBe(FIRST);
  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await drag(page, 'Leaves', -3, -30 * scale);
  expect((await laid(page))[0]).toBe('Leaves 0+90, Bricks 90+120, Ferns 180+120');
  await expect(page.locator('.join')).toHaveCount(1);
});

test('a drag is called off by Escape, and by undoing it half way', async ({ page }) => {
  await three(page);
  await drag(page, 'Ferns', 60, 150, 0, async () => {
    expect((await laid(page))[0]).not.toBe(FIRST);
    await press(page, 'Escape');
  });
  expect((await laid(page))[0]).toBe(FIRST);
  await drag(page, 'Ferns', 60, 150, 0, async () => {
    await press(page, 'ControlOrMeta+z');
    expect((await laid(page))[0]).toBe(FIRST);
    await page.mouse.move(900, 700);
  });
  expect((await laid(page))[0]).toBe(FIRST);
  // What was there before the drag is still there to undo.
  await undo(page).click();
  expect(await laid(page)).toEqual(['', '']);
});

test('everything on the timeline is done by the keyboard', async ({ page }) => {
  await three(page);
  await at(page, 'Leaves').focus();
  await press(page, 'ArrowRight');
  await expect(join(page, 0)).toBeFocused();
  await press(page, 'ArrowRight');
  await expect(at(page, 'Bricks')).toBeFocused();
  await expect(at(page, 'Bricks')).toHaveAttribute('aria-pressed', 'true');
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Bricks');
  await press(page, 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowLeft');
  expect((await laid(page))[0]).toContain('Bricks 91+120');
  await expect(page.locator('#said')).toHaveText(/^Main video, from/);
  await press(page, 'ControlOrMeta+z', 'ControlOrMeta+z', 'ControlOrMeta+z');
  expect((await laid(page))[0]).toBe(FIRST);
  await press(page, 'ControlOrMeta+Shift+z');
  expect((await laid(page))[0]).toContain('Bricks 91+120');
  await press(page, 'ControlOrMeta+z');
  await expect(at(page, 'Bricks')).toBeFocused();

  await go(page, 130);
  await press(page, 's');
  expect((await laid(page))[0]).toBe('Leaves 0+120, Bricks 90+40, Bricks 130+80, Ferns 180+120');
  await expect(at(page, 'Bricks').nth(1)).toBeFocused();
  await go(page, 140);
  await press(page, '[');
  expect((await laid(page))[0]).toContain('Bricks 140+70');
  await go(page, 170);
  await press(page, ']');
  expect((await laid(page))[0]).toContain('Bricks 140+30, Ferns 180+120');
  await press(page, 'Delete');
  expect((await laid(page))[0]).toBe('Leaves 0+120, Bricks 90+40, Ferns 180+120');
  await expect(at(page, 'Ferns')).toBeFocused();
  await press(page, 'ArrowLeft', 'Shift+Delete');
  expect((await laid(page))[0]).toBe('Leaves 0+120, Ferns 120+120');

  await press(page, 'Space');
  expect(await page.evaluate(() => window.cutup.playing.on)).toBe(true);
  await press(page, 'Space');
  expect(await page.evaluate(() => window.cutup.playing.on)).toBe(false);
});

test('an item goes to another layer by the keyboard, which stays with it', async ({ page }) => {
  await three(page);
  await page.getByRole('button', { name: 'Add picture layer' }).focus();
  await press(page, 'Enter');
  await at(page, 'Bricks').focus();
  await press(page, 'Shift+ArrowUp');
  expect(await laid(page)).toEqual(['Bricks 90+120', 'Leaves 0+120, Ferns 180+120', '']);
  await expect(at(page, 'Bricks')).toBeFocused();
  await press(page, 'Shift+ArrowUp');
  await expect(page.locator('#said')).toHaveText('There is no layer there that it can be on.');
  await press(page, 'ArrowDown');
  await expect(at(page, 'Leaves')).toBeFocused();
  await press(page, 'ArrowUp');
  await expect(at(page, 'Bricks')).toBeFocused();
  await press(page, 'ControlOrMeta+z');
  expect(await laid(page)).toEqual(['', FIRST, '']);
  await expect(at(page, 'Bricks')).toBeFocused();
});

test('it is split and deleted by the buttons', async ({ page }) => {
  await three(page);
  await go(page, 60);
  await page.getByRole('button', { name: 'Split' }).click();
  expect((await laid(page))[0]).toBe('Leaves 0+60, Leaves 60+60, Bricks 90+120, Ferns 180+120');
  await page.getByRole('toolbar', { name: 'Timeline' }).getByRole('button', { name: 'Delete' }).click();
  expect((await laid(page))[0]).toBe('Leaves 0+60, Bricks 90+120, Ferns 180+120');
  await details(page).getByRole('button', { name: 'Delete and close the gap' }).click();
  expect((await laid(page))[0]).toMatch(/^Leaves 0\+60, Ferns/);
});

test('a transition is picked, set, made longer and taken away', async ({ page }) => {
  await three(page);
  await join(page, 0).click();
  await details(page).getByRole('button', { name: 'Pick another' }).click();
  await expect(details(page)).toBeHidden();
  await expect(page.locator('#for')).toHaveText('Leaves into Bricks');
  await expect(page.locator('#picks').getByRole('button')).toHaveCount(80);
  // They are in groups, and one is found by its name, or by that of its group.
  const seen = page.locator('#picks').locator('button, h3, p').filter({ visible: true });
  await page.getByRole('textbox', { name: 'Find a transition' }).focus();
  await page.keyboard.type('Illusions tu');
  await expect(seen).toHaveText(['Space and illusions', 'Tunnel']);
  await page.keyboard.type('x');
  await expect(seen).toHaveText(['None is called that.']);
  await page.keyboard.press('Escape');
  await expect(page.locator('#picks').getByRole('button')).toHaveCount(80);
  await expect(page.locator('#picks h3').filter({ visible: true })).toHaveCount(8);
  // Each has the picture of its own, whatever the order.
  const drawn = (name: string) =>
    page.getByRole('button', { name, exact: true }).locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const copy = new OffscreenCanvas(9, 9).getContext('2d')!;
      copy.drawImage(canvas, 0, 0, 9, 9);
      return [...copy.getImageData(0, 0, 9, 9).data];
    }); // prettier-ignore
  await expect.poll(async () => Math.max(...(await drawn('Fade through colour')).filter((_, i) => i % 4 < 3))).toBeLessThan(40); // prettier-ignore
  await expect.poll(async () => Math.max(...(await drawn('Push')).filter((_, i) => i % 4 < 3))).toBeGreaterThan(90);
  await page.getByRole('button', { name: 'Soft wipe', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Soft wipe', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#time')).toHaveText('0:03.5 of 0:10.0');
  const looks = async () => (await project(page)).layers[1]!.items.map(({ transition }) => transition);
  expect((await looks())[1]!.id).toBe('DirectionalWipe');
  await page.getByRole('button', { name: 'Back to the details' }).click();
  await expect(details(page).getByRole('button', { name: 'Pick another' })).toBeFocused();
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Soft wipe');
  await details(page).getByRole('button', { name: 'Settings' }).click();
  await apart(page).getByRole('button', { name: 'Right', exact: true }).click();
  await expect(apart(page).getByRole('button', { name: 'Right', exact: true })).toHaveAttribute('aria-pressed', 'true'); // prettier-ignore
  const [x, y] = Object.entries((await looks())[1]!.settings).sort().map(([, value]) => value); // prettier-ignore
  expect([x, y]).toEqual([1, 0]);
  await page.getByRole('button', { name: 'Back to editing' }).click();

  const length = details(page).getByRole('spinbutton', { name: 'Length' });
  await length.fill('0.5');
  await press(page, 'Tab');
  expect((await laid(page))[0]).toBe('Leaves 0+120, Bricks 105+120, Ferns 195+120');
  await details(page).getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('.join')).toHaveCount(1);
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Bricks');
  // And one is put at a cut by the keyboard.
  await details(page).getByRole('button', { name: 'Add a transition before it' }).focus();
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: 'Back to the details' })).toBeFocused();
  await page.getByRole('button', { name: 'Whip pan', exact: true }).focus();
  await press(page, 'Enter');
  await expect(page.locator('.join')).toHaveCount(2);
  expect((await looks()).map((look) => look?.id)).toEqual([undefined, expect.stringMatching(/pan/i), 'Fade']);
  // They go with what they were for, and Escape leads back.
  await at(page, 'Bricks').click({ position: { x: 60, y: 12 } });
  await expect(page.locator('#picks')).toBeVisible();
  await at(page, 'Ferns').click({ position: { x: 140, y: 12 } });
  await expect(page.locator('#picks')).toBeHidden();
  await details(page).getByRole('button', { name: 'Change the transition before it' }).click();
  await expect(page.locator('#for')).toHaveText('Bricks into Ferns');
  await expect(page.locator('#picks [aria-pressed="true"]')).toHaveText('Fade');
  await press(page, 'Escape');
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Fade');
});

test('effects are put on, set, put in another order and taken off, by mouse and by keyboard', async ({ page }) => {
  await three(page);
  const effects = async () => (await project(page)).layers[1]!.items[0]!.effects.map(({ id }) => id).join();
  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await details(page).getByRole('button', { name: 'Add an effect' }).click();
  await expect(page.locator('#on')).toHaveText('On Leaves');
  await go(page, 10);
  const colour = async () => {
    const seen = await page.evaluate(() => window.cutup.pixels());
    return colourAt({ ...seen, data: Buffer.from(Object.values(seen.data)) }, 0.1, 0.9);
  };
  const before = await colour();
  const pick = (name: string) => page.locator('#effects').getByRole('button', { name, exact: true });
  await pick('Duotone').click();
  await expect(pick('Duotone')).toHaveAttribute('aria-pressed', 'true');
  await pick('Blur').focus();
  await press(page, 'Enter');
  expect(await effects()).toBe('Duotone,Blur');
  await page.getByRole('button', { name: 'Back to the details' }).click();
  await expect(details(page).getByRole('button', { name: 'Remove Blur' })).toBeInViewport();
  const after = await colour();
  expect(Math.max(...after.map((value, i) => Math.abs(value - before[i]!)))).toBeGreaterThan(30);

  const part = details(page).getByRole('group', { name: 'Duotone' });
  const strength = part.getByRole('spinbutton', { name: 'Strength' });
  await strength.fill('0');
  await press(page, 'Tab');
  await details(page).getByRole('button', { name: 'Remove Blur' }).click();
  expect(await colour()).toEqual(before);
  await undo(page).click();
  await undo(page).click();
  await expect(strength).toHaveValue('100');
  await details(page).getByRole('button', { name: 'Blur earlier' }).focus();
  await press(page, 'Enter');
  expect(await effects()).toBe('Blur,Duotone');
  await expect(details(page).locator('.part.effect')).toHaveCount(2);
  await details(page).getByRole('button', { name: 'Settings of Duotone' }).click();
  await expect(apart(page).getByRole('group', { name: 'Duotone' })).toBeInViewport();
  await apart(page).getByRole('group', { name: 'Duotone' }).getByLabel('Highlights').fill('#00ff00');
  await page.getByRole('button', { name: 'Back to editing' }).click();
  const { settings } = (await project(page)).layers[1]!.items[0]!.effects[1]!;
  expect(settings).toEqual({ highlights_r: 0, highlights_g: 1, highlights_b: 0 });
  // With three, only the two beside each other change places.
  await details(page).getByRole('button', { name: 'Add an effect' }).click();
  await pick('Grain').click();
  await page.getByRole('button', { name: 'Back to the details' }).click();
  await details(page).getByRole('button', { name: 'Grain earlier' }).click();
  expect(await effects()).toBe('Blur,Grain,Duotone');
  await undo(page).click();
  await undo(page).click();
  await details(page).getByRole('button', { name: 'Add an effect' }).click();
  // A press on one that is on takes it off, and all of it can be had back.
  await pick('Blur').click();
  expect(await effects()).toBe('Duotone');
  await undo(page).click();
  expect(await effects()).toBe('Blur,Duotone');
});

test('dragging a slider is one step back, and shows as it goes', async ({ page }) => {
  await three(page);
  await go(page, 30);
  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await page.getByRole('button', { name: 'More settings' }).click();
  const slider = apart(page).getByRole('slider', { name: 'Opacity' });
  await slider.scrollIntoViewIfNeeded();
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width - 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  const seen = await page.evaluate(() => window.cutup.pixels());
  expect(colourAt({ ...seen, data: Buffer.from(Object.values(seen.data)) }, 0.1, 0.9)[1]).toBeLessThan(90);
  await page.mouse.up();
  const opacity = async () => (await project(page)).layers[1]!.items[0]!.opacity;
  expect(await opacity()).toBeCloseTo(0.5, 1);
  await undo(page).click();
  expect(await opacity()).toBe(1);
  expect(await laid(page)).toEqual([FIRST, '']);
});

test('what is typed is left alone until it is finished, and kept within its limits', async ({ page }) => {
  await three(page);
  await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
  await page.getByRole('button', { name: 'More settings' }).click();
  const size = apart(page).getByRole('spinbutton', { name: 'Size' });
  await size.click({ clickCount: 3 });
  await page.keyboard.type('1');
  expect((await project(page)).layers[1]!.items[0]!.place.size).toBe(1);
  await page.keyboard.type('50');
  await press(page, 'Enter');
  expect((await project(page)).layers[1]!.items[0]!.place.size).toBe(1.5);
  await size.fill('99999');
  await press(page, 'Enter');
  await expect(size).toHaveValue('300');
  // What is typed has its own way back, and the video keeps its own.
  await press(page, 'ControlOrMeta+z');
  expect((await laid(page))[0]).toBe(FIRST);
});

test('an item is placed on the picture itself, by the mouse and by the keyboard', async ({ page }) => {
  await three(page);
  await go(page, 30);
  const over = page.locator('#handles');
  const whole = (await over.boundingBox())!;
  await over.click({ position: { x: whole.width / 2, y: whole.height / 2 } });
  await expect(at(page, 'Leaves')).toHaveAttribute('aria-pressed', 'true');
  const place = async () => (await project(page)).layers[1]!.items[0]!.place;
  const box = page.getByRole('button', { name: /^Place of Leaves/ });
  await expect(box).toBeFocused();
  await press(page, 'ArrowRight', 'ArrowDown', '-', '-');
  expect(await place()).toMatchObject({ x: 0.51, y: 0.51, size: expect.closeTo(0.98, 5) });
  await undo(page).click();
  expect(await place()).toMatchObject({ x: 0.5, y: 0.5, size: 1 });

  const pull = async (from: [number, number], to: [number, number]) => {
    const at = ([x, y]: [number, number]) => [whole.x + x * whole.width, whole.y + y * whole.height] as const;
    await page.mouse.move(...at(from));
    await page.mouse.down();
    await page.mouse.move(...at(to), { steps: 5 });
    await page.mouse.up();
  };
  await pull([0.995, 0.995], [0.75, 0.75]);
  expect((await place()).size).toBeCloseTo(0.5, 1);
  await pull([0.5, 0.5], [0.3, 0.6]);
  expect(await place()).toMatchObject({ x: expect.closeTo(0.3, 2), y: expect.closeTo(0.6, 2) });
  // The knob is at the middle of the top, and goes round to the right.
  const size = (await project(page)).layers[1]!.items[0]!.place.size as number;
  await pull([0.3, 0.6 - size / 2], [0.3 + (size / 2) * (9 / 16), 0.6]);
  expect((await place()).turn).toBeCloseTo(90, -1);
  await details(page).getByRole('button', { name: 'Show all of it' }).click();
  expect(await place()).toEqual({ x: 0.5, y: 0.5, size: 1, turn: 0 });
});

test('the front one of two layers is the one that is pressed', async ({ page }) => {
  const [a, b] = await open(page, LEAVES, BRICKS);
  const small = { place: { x: 0.25, y: 0.25, size: 0.4, turn: 0 } };
  await lay(page, [item('n1', 0, 60, { kind: 'image', media: a! })], [item('n2', 0, 60, { kind: 'image', media: b! }, small)]); // prettier-ignore
  const over = page.locator('#handles');
  const { width, height } = (await over.boundingBox())!;
  const chosen = () => page.evaluate(() => window.cutup.editor.chosen?.id);
  await over.click({ position: { x: width / 4, y: height / 4 } });
  expect(await chosen()).toBe('n2');
  await over.click({ position: { x: width * 0.8, y: height * 0.8 } });
  expect(await chosen()).toBe('n1');
});

test('layers are added, moved and taken away, up to as many as there can be', async ({ page }) => {
  await three(page);
  const more = page.getByRole('button', { name: 'Add picture layer' });
  for (let i = 0; i < 3; i++) await more.click();
  await expect(more).toBeDisabled();
  await page.getByRole('button', { name: 'Main video, layer' }).click();
  await expect(details(page).getByRole('button', { name: 'Move down' })).toBeDisabled();
  await details(page).getByRole('button', { name: 'Move up' }).click();
  expect(await laid(page)).toEqual(['', '', FIRST, '', '']);
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Main video');
  await details(page).getByRole('button', { name: 'Delete the layer' }).click();
  expect(await laid(page)).toEqual(['', '', '', '']);
  await page.getByRole('button', { name: 'Sound, layer' }).focus();
  await press(page, 'Enter');
  await expect(details(page).getByRole('button', { name: 'Delete the layer' })).toBeDisabled();
});

test('the shape of the video is chosen', async ({ page }) => {
  await three(page);
  await page.getByLabel('Aspect ratio').selectOption('tall');
  expect((await project(page)).frame).toBe('tall');
  await expect.poll(() => page.evaluate(async () => { const { width, height } = await window.cutup.pixels(); return width < height; })).toBe(true); // prettier-ignore
  const { width, height } = (await page.locator('#stage').boundingBox())!;
  expect(width / height).toBeCloseTo(9 / 16, 1);
  await undo(page).click();
  await expect(page.getByLabel('Aspect ratio')).toHaveValue('wide');
});

test('a picture fills the frame, and goes on filling it in every other shape', async ({ page }) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await lay(page, [item('n1', 0, 60, { kind: 'image', media: leaves })]);
  const shape = page.getByLabel('Aspect ratio');
  /** What is at the top and at the bottom, where one that goes in whole leaves the frame empty. */
  const edges = () => page.evaluate(async () => {
    const { data, width, height } = await window.cutup.pixels();
    const at = (y: number) => [...data.subarray((Math.floor(y * height) * width + Math.floor(width / 2)) * 4)].slice(0, 3).reduce((sum, one) => sum + one, 0);
    return { ratio: Math.round((width / height) * 100) / 100, top: at(0.03) > 30, bottom: at(0.97) > 30 };
  }); // prettier-ignore
  await shape.selectOption('portrait');
  await expect.poll(edges).toEqual({ ratio: 0.8, top: false, bottom: false });
  await page.locator('.item').first().click();
  const fill = details(page).getByRole('button', { name: 'Fill the frame' });
  const all = details(page).getByRole('button', { name: 'Show all of it' });
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await fill.focus();
  await press(page, 'Enter');
  await expect(fill).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(edges).toEqual({ ratio: 0.8, top: true, bottom: true });
  for (const [to, ratio] of [
    ['tall', 0.56],
    ['square', 1],
    ['wide', 1.78],
  ] as const) {
    await shape.selectOption(to);
    await expect.poll(edges).toEqual({ ratio, top: true, bottom: true });
  }
  for (let i = 0; i < 4; i++) await undo(page).click();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(edges).toEqual({ ratio: 0.8, top: false, bottom: false });
});

test('what phones lay over a tall video is shown on the picture, and is in no way of it', async ({ page }) => {
  await three(page);
  const guide = page.getByRole('button', { name: 'Safe areas' });
  await expect(guide).toBeHidden();
  await page.getByLabel('Aspect ratio').selectOption('tall');
  await guide.focus();
  await press(page, 'Enter');
  await expect(guide).toHaveAttribute('aria-pressed', 'true');
  const [whole, clear] = [(await page.locator('#handles').boundingBox())!, (await page.locator('.covered div').boundingBox())!]; // prettier-ignore
  expect((clear.x - whole.x) / whole.width).toBeCloseTo(0.06, 2);
  expect((clear.y - whole.y) / whole.height).toBeCloseTo(0.14, 2);
  expect(clear.width / whole.width).toBeCloseTo(0.88, 2);
  expect(clear.height / whole.height).toBeCloseTo(0.51, 2);
  await page.locator('#handles').click({ position: { x: whole.width / 2, y: whole.height / 2 } });
  await expect(page.getByRole('button', { name: /^Place of/ })).toBeFocused();
  await page.getByLabel('Aspect ratio').selectOption('portrait');
  await expect(page.locator('.covered')).toHaveCount(0);
  await expect(guide).toBeHidden();
});

test('a file is put on the timeline by its button and by dragging it, and taken away', async ({ page }) => {
  await three(page);
  await page.getByRole('button', { name: 'Add Bricks.svg to the timeline' }).click();
  expect((await laid(page))[0]).toBe(`${FIRST}, Bricks 270+120`);
  await undo(page).click();
  await page.getByRole('button', { name: 'Add picture layer' }).click();
  const from = (await page.locator('#bin canvas').nth(1).boundingBox())!;
  const to = (await page.locator('.lane').first().boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 200, to.y + 20, { steps: 8 });
  await page.mouse.move(to.x + 3, to.y + 20, { steps: 8 });
  await page.mouse.up();
  expect(await laid(page)).toEqual(['Bricks 0+120', FIRST, '']);
  await page.getByRole('button', { name: 'Remove Bricks.svg' }).focus();
  await press(page, 'Enter');
  expect(await laid(page)).toEqual(['', 'Leaves 0+120, Ferns 180+120', '']);
  await press(page, 'ControlOrMeta+z');
  expect(await laid(page)).toEqual(['Bricks 0+120', FIRST, '']);
  // The file itself is still here, and is drawn.
  await go(page, 30);
  const seen = await page.evaluate(() => window.cutup.pixels());
  expect(colourAt({ ...seen, data: Buffer.from(Object.values(seen.data)) }, 0.5, 0.95)[0]).toBeGreaterThan(150);
});

test('files are dropped anywhere, and all of a lot is one step back', async ({ page }) => {
  const dropped = await page.evaluateHandle((texts) => {
    const all = new DataTransfer();
    texts.forEach((text, i) => all.items.add(new File([text], `${i}.svg`, { type: 'image/svg+xml' })));
    return all;
  }, [LEAVES, BRICKS]); // prettier-ignore
  await page.locator('body').dispatchEvent('drop', { dataTransfer: dropped });
  await expect(page.locator('.item')).toHaveCount(2);
  await undo(page).click();
  expect((await project(page)).media).toEqual([]);
  await expect(page.getByRole('heading', { name: 'Make a video' })).toBeVisible();
});

test('the files of a video are listed one kind at a time', async ({ page }) => {
  const kinds = page.getByRole('group', { name: 'Kind of file' });
  const names = () => page.locator('#bin li:visible .name').allTextContents();
  const on = kinds.locator('[aria-pressed="true"]');
  const add = page.getByLabel('Add files');
  await add.setInputFiles([picture('Leaves.svg', LEAVES), picture('Bricks.svg', BRICKS)]);
  await expect.poll(names).toEqual(['Leaves.svg', 'Bricks.svg']);
  // Sound has its place before there is any, and a way to have some made.
  await expect(kinds.getByRole('button')).toHaveText(['Pictures', 'Sound']);
  const create = page.locator('#this-video').getByRole('button', { name: 'Create sounds' });
  await expect(create).toBeHidden();
  await kinds.getByRole('button', { name: 'Sound' }).click();
  await expect(create).toBeVisible();
  await expect(page.locator('#no-sound')).toBeVisible();
  expect(await names()).toEqual([]);
  await kinds.getByRole('button', { name: 'Pictures' }).click();

  // What was just added is what is on show, and of several kinds in one lot that which is on show already.
  await add.setInputFiles(['smoke/clips/thirty.mp4', 'smoke/fonts/blocks.ttf']);
  await expect(kinds.getByRole('button')).toHaveText(['Video', 'Pictures', 'Sound', 'Fonts']);
  await expect(on).toHaveText('Video');
  expect(await names()).toEqual(['thirty.mp4']);
  await add.setInputFiles([{ ...talk('88'), name: 'Song.wav' }, picture('Ferns.svg', LEAVES)]);
  await expect(on).toHaveText('Pictures');
  await expect.poll(names).toEqual(['Leaves.svg', 'Bricks.svg', 'Ferns.svg']);
  await add.setInputFiles([{ ...talk('88'), name: 'Hum.wav' }, picture('Moss.svg', LEAVES)]);
  await expect.poll(names).toEqual(['Leaves.svg', 'Bricks.svg', 'Ferns.svg', 'Moss.svg']);

  await kinds.getByRole('button', { name: 'Sound' }).focus();
  await press(page, 'Enter');
  // One of a lot may be read after the others.
  await expect.poll(names).toEqual(['Song.wav', 'Hum.wav']);
  await expect(kinds.getByRole('button', { name: 'Sound' })).toBeFocused();
  await add.setInputFiles([picture('Reeds.svg', LEAVES), { ...talk('88'), name: 'Bell.wav' }]);
  await expect.poll(names).toEqual(['Song.wav', 'Hum.wav', 'Bell.wav']);
  // How loud each is is drawn in the place of a picture.
  const drawn = () => page.locator('#bin li:visible canvas').first().evaluate((canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(0, 0, 192, 108).data.some((one) => one)); // prettier-ignore
  await expect.poll(drawn).toBe(true);
  await page.getByRole('button', { name: 'Remove Bell.wav' }).click();
  // A change elsewhere leaves it where it is.
  await page.getByRole('button', { name: 'Add Hum.wav to the timeline' }).click();
  await expect(on).toHaveText('Sound');

  // As the last sound goes its place stays, with the way to another.
  await page.getByRole('button', { name: 'Remove Song.wav' }).click();
  await page.getByRole('button', { name: 'Remove Hum.wav' }).click();
  await expect(on).toHaveText('Sound');
  await expect(create).toBeFocused();
  await undo(page).click();
  await expect(page.locator('#no-sound')).toBeHidden();
  expect(await names()).toEqual(['Hum.wav']);
  // As the last of another kind goes another is on show, and undoing brings back the kind that was.
  await kinds.getByRole('button', { name: 'Fonts' }).click();
  await page.getByRole('button', { name: 'Remove blocks.ttf' }).click();
  await expect(on).toHaveText('Video');
  expect(await names()).toEqual(['thirty.mp4']);
  await expect(page.getByRole('button', { name: 'Add thirty.mp4 to the timeline' })).toBeFocused();
  await undo(page).click();
  await expect(on).toHaveText('Fonts');
});

test('either side is made wider, narrower or hidden, and stays so', async ({ page }) => {
  const edge = (side: string) => page.getByRole('separator', { name: `Width of the ${side} side` });
  const button = (side: string) => page.getByRole('button', { name: `The ${side} side` });
  const panels = { left: page.locator('#files-panel'), right: details(page) };
  const wide = async (side: 'left' | 'right' = 'left') => Math.round((await panels[side].boundingBox())?.width ?? 0);
  const drag = async (side: string, by: number, back = 0) => {
    const { x, y } = (await edge(side).boundingBox())!;
    await page.mouse.move(x + 4, y + 100);
    await page.mouse.down();
    await page.mouse.move(x + 4 + by, y + 120, { steps: 4 });
    if (back) await page.mouse.move(x + 4 + by + back, y + 120, { steps: 4 });
    await page.mouse.up();
  };
  const again = async () => {
    await page.reload();
    await page.waitForFunction(() => 'cutup' in window);
  };
  // By the window, 29 parts of a hundred.
  expect([await wide(), await wide('right')]).toEqual([371, 280]);
  await drag('left', 100);
  await drag('right', -60);
  await page.mouse.move(700, 300);
  expect([await wide(), await wide('right')]).toEqual([471, 340]);
  await again();
  await expect(edge('left')).toHaveAttribute('aria-valuenow', '471');
  await edge('left').focus();
  await press(page, 'ArrowLeft');
  await edge('right').focus();
  await press(page, 'ArrowRight');
  expect([await wide(), await wide('right')]).toEqual([447, 316]);
  // The picture keeps what it needs, and so does the other side.
  await drag('left', 700);
  expect([await wide(), await wide('right')]).toEqual([604, 316]);
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect.poll(() => wide()).toBe(330);
  expect(await wide('right')).toBe(310);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => wide()).toBe(604);

  // To the edge of the window it is hidden, and back from there it is not. A little past the least it is only that.
  await drag('left', -310);
  expect(await wide()).toBe(330);
  await drag('left', -310);
  await expect(panels.left).toBeHidden();
  await expect(page.getByRole('tablist', { name: 'Panels' })).toBeHidden();
  await again();
  await expect(panels.left).toBeHidden();
  await drag('left', 400);
  expect(await wide()).toBe(400);
  await drag('right', 250, -240);
  expect(await wide('right')).toBe(306);

  // By its button it comes back as wide as it was, and by the keyboard as well.
  await button('left').click();
  await button('right').click();
  await expect(panels.left).toBeHidden();
  await expect(panels.right).toBeHidden();
  await expect(button('right')).toHaveAttribute('aria-expanded', 'false');
  expect(Math.round((await page.locator('#view').boundingBox())!.width)).toBe(1280);
  await button('left').click();
  await edge('right').focus();
  await press(page, 'Enter');
  expect([await wide(), await wide('right')]).toEqual([400, 306]);

  // Whoever is led to something in one that is hidden sees it.
  await button('left').click();
  await details(page).getByRole('button', { name: 'Write a script' }).click();
  await expect(page.locator('#script-panel')).toBeVisible();
  await button('right').click();
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  // What a card says is typed there.
  await expect(panels.right).toBeVisible();

  await edge('left').dblclick();
  await edge('right').dblclick();
  expect([await wide(), await wide('right')]).toEqual([371, 280]);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect.poll(() => wide()).toBe(540);
  // On a phone all of it is there, and nothing of this.
  await button('left').click();
  await page.setViewportSize({ width: 800, height: 800 });
  await expect(panels.left).toBeVisible();
  await expect(edge('left')).toBeHidden();
  await expect(button('left')).toBeHidden();
});

test('a video is no longer than what is left of it, and a waveform and small pictures are shown', async ({ page }) => {
  const files = ['thirty.mp4', 'sound.mp4'].map((name) => ({ name, mimeType: 'video/mp4', buffer: readFileSync(`smoke/clips/${name}`) })); // prettier-ignore
  await page.getByLabel('Add files').setInputFiles(files);
  await expect(page.locator('.item')).toHaveCount(2);
  const inked = (name: string) => at(page, name).locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    if (!canvas.width) return 0;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i]! / 255;
    return sum / (data.length / 4);
  }); // prettier-ignore
  await expect.poll(() => inked('thirty')).toBeGreaterThan(0.95);
  await expect.poll(() => inked('sound')).toBeGreaterThan(0.04);
  expect(await inked('sound')).toBeLessThan(0.6);
  await at(page, 'thirty').click();
  await page.getByRole('button', { name: 'More settings' }).click();
  const length = apart(page).getByRole('spinbutton', { name: 'Length' });
  await length.fill('60');
  await press(page, 'Enter');
  await expect(length).toHaveValue('3');
});

test('it comes closer by the buttons and the wheel, and the line stays in sight as it plays', async ({ page }) => {
  await three(page);
  const wide = await scaleOf(page);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  expect((await scaleOf(page)) / wide).toBeCloseTo(1.5 ** 2, 1);
  await go(page, 295);
  const inSight = () => page.evaluate(() => {
    const [line, all] = ['line', 'scroll'].map((id) => document.getElementById(id)!.getBoundingClientRect());
    return line!.left >= all!.left + 90 && line!.right <= all!.right;
  }); // prettier-ignore
  expect(await inSight()).toBe(true);
  await page.getByRole('button', { name: 'Fit' }).click();
  expect(await scaleOf(page)).toBeCloseTo(wide, 2);
  await page.locator('.lane').first().hover();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -200);
  await page.keyboard.up('Control');
  await expect.poll(() => scaleOf(page)).toBeGreaterThan(wide * 2);
});

test('the line is put anywhere by the mouse and by the keyboard', async ({ page }) => {
  await three(page);
  const scale = await scaleOf(page);
  const place = page.getByRole('slider', { name: 'Place in the video' });
  await place.click({ position: { x: 150.5 * scale, y: 20 } });
  await expect(page.locator('#time')).toHaveText('0:05.0 of 0:10.0');
  await place.focus();
  await press(page, 'ArrowLeft');
  await expect(place).toHaveAttribute('aria-valuenow', '149');
  await press(page, 'Shift+ArrowRight');
  await expect(place).toHaveAttribute('aria-valuenow', '179');
  await press(page, 'End');
  await expect(place).toHaveAttribute('aria-valuenow', '299');
  await press(page, 'Home');
  await expect(place).toHaveAttribute('aria-valuenow', '0');
});

test('a transition moves while it is pointed at, and for nobody who asked for less motion', async ({ page }) => {
  await three(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await join(page, 0).click();
  await details(page).getByRole('button', { name: 'Pick another' }).click();
  const wipe = page.locator('#picks button', { hasText: 'Soft wipe' }).locator('canvas');
  const looks = async (times: number) => {
    const all = new Set<string>();
    for (let i = 0; i < times; i++) {
      all.add((await wipe.screenshot()).toString('base64'));
      await page.waitForTimeout(120);
    }
    return all.size;
  };
  // Until it is drawn of the two shots that it is between, which are green and red, and no more of the grey ones before them.
  const both = () => wipe.evaluate((canvas: HTMLCanvasElement) => {
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d')!;
    copy.drawImage(canvas, 0, 0);
    const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
    const some = (is: (red: number, green: number) => boolean) => data.some((red, i) => i % 4 === 0 && is(red, data[i + 1]!));
    return [some((red, green) => green > red + 60), some((red, green) => red > green + 60)];
  }); // prettier-ignore
  await expect.poll(both, { timeout: 60_000 }).toEqual([true, true]);
  expect(await looks(3)).toBe(1);
  await wipe.hover();
  expect(await looks(4)).toBe(1);
  await page.mouse.move(700, 300);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await wipe.hover();
  expect(await looks(6)).toBeGreaterThan(2);
});

test('a transition from elsewhere that is not known is named', async ({ page }) => {
  const [a, b] = await open(page, 'thirty.mp4', LEAVES);
  await lay(page, [item('n1', 0, 60, video(a!)), item('n2', 30, 60, { kind: 'image', media: b! }, { transition: { id: 'Nowhere', settings: {} } })]); // prettier-ignore
  await expect(page.locator('#status')).toHaveText('Nowhere is not known here, so there is a fade in its place.');
  await join(page, 0).click();
  await expect(details(page)).toContainText('Nowhere is not known here');
});

test('all of it is named, and nothing but the timeline scrolls sideways', async ({ page }) => {
  await three(page);
  for (const opens of [undefined, 'Change the transition before it', 'Add an effect']) {
    await at(page, 'Leaves').click({ position: { x: 40, y: 12 } });
    await at(page, 'Bricks').click({ position: { x: 120, y: 12 } });
    if (opens) await details(page).getByRole('button', { name: opens }).click();
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, input, select, [role="slider"]')].filter((one) => {
        const labels = 'labels' in one ? [...((one.labels as NodeListOf<HTMLElement> | null) ?? [])] : [];
        return one.checkVisibility() && ![one.getAttribute('aria-label'), one.textContent, ...labels.map((label) => label.textContent)].some((name) => name?.trim()); // prettier-ignore
      }).map((one) => one.outerHTML)); // prettier-ignore
    expect(unnamed).toEqual([]);
    // Two of one kind and one name could not be told apart by someone who hears them.
    const names = await page.locator('button:visible').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label') ?? one.textContent.trim())); // prettier-ignore
    expect(names.filter((name, i) => names.indexOf(name) !== i && name !== 'Delete')).toEqual([]);
  }
});

test.describe('by a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });
  test('the first touch chooses, and what is chosen is dragged', async ({ page }) => {
    await three(page);
    const client = await page.context().newCDPSession(page);
    // By its start, as near the edge of the page the timeline goes along for as long as the finger is there.
    const swipe = async (by: number) => {
      const { x, y } = (await at(page, 'Ferns').boundingBox())!;
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', to?: number) =>
        client.send('Input.dispatchTouchEvent', { type, touchPoints: to === undefined ? [] : [{ x: x + 20 + to, y: y + 12 }] }); // prettier-ignore
      await touch('touchStart', 0);
      for (let i = 1; i <= 6; i++) await touch('touchMove', (by * i) / 6);
      await touch('touchEnd');
    };
    await swipe(30);
    expect((await laid(page))[0]).toBe(FIRST);
    const { x, y } = (await at(page, 'Ferns').boundingBox())!;
    await page.touchscreen.tap(x + 60, y + 12);
    await expect(at(page, 'Ferns')).toHaveAttribute('aria-pressed', 'true');
    await swipe(30);
    await expect.poll(async () => (await laid(page))[0]).not.toBe(FIRST);
    expect((await laid(page))[0]).toMatch(/^Leaves 0\+120, Bricks 90\+120, Ferns 2\d\d\+120$/);
  });
});
