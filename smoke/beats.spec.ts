/** Where music changes, and its beats: found once it is on the timeline, marked there, and what is cut, trimmed and moved falls on them. */
import type { Page } from '@playwright/test';
import { arranged, evenly, played, wavOf } from '../test/beating';
import { BRICKS, expect, go, LEAVES, project, settings, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const HERTZ = 16_000;
/** Two beats a second from half a second on, the third of them the first of a bar. Its name is what it is known by on the timeline. */
const song = (name = 'Song.wav', at = evenly(120, 0.5, 19)) => ({ name, mimeType: 'audio/wav', buffer: wavOf(played({ at, bar: 2 }, 20, HERTZ), HERTZ) }); // prettier-ignore
/** Chords, with drums and a bass from 6 s on, at a beat every half second. */
const CHANGES = { name: 'Parts.wav', mimeType: 'audio/wav', buffer: wavOf(arranged([{ from: 0, has: ['chords'] }, { from: 6, has: ['chords', 'drums', 'bass'] }], 20, HERTZ), HERTZ) }; // prettier-ignore
const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const PICTURES = [picture('Leaves.svg', LEAVES), picture('Bricks.svg', BRICKS)];
const add = (page: Page, ...files: ReturnType<typeof picture>[]) => page.getByLabel('Add files').setInputFiles(files);
const on = (page: Page, name: string) => page.locator('.item', { hasText: name });
const beats = async (page: Page) => (await project(page)).media.find(({ kind }) => kind === 'sound')?.beats;
const heard = (page: Page) => expect.poll(async () => !!(await beats(page))).toBe(true);
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const line = (page: Page) => page.locator('#ruler').getAttribute('aria-valuenow').then(Number);
const Bricks = async (page: Page) => {
  const { media, layers } = await project(page);
  const { id } = media.find(({ name }) => name === 'Bricks.svg')!;
  return layers.flatMap(({ items }) => items).find(({ what }) => 'media' in what && what.media === id)!;
};
/** Two pictures of four seconds each, one becoming the other over the last of the first, with the song under them. */
async function begin(page: Page, music = song()) {
  await add(page, ...PICTURES);
  await expect(page.locator('.item')).toHaveCount(2);
  await add(page, music);
  await heard(page);
}
const steady = (page: Page) => details(page).getByRole('checkbox', { name: 'Show the steady beat too' });
/** With the beats on the timeline too. */
async function beginBeaten(page: Page) {
  await begin(page);
  await on(page, 'Song').click();
  await steady(page).check();
}
/** How many pixels a frame is, by how wide an item of so many is. */
const scale = async (page: Page) => (await on(page, 'Bricks').boundingBox())!.width / (await Bricks(page)).lasts;
/** Where a beat is, to the nearest frame, as one may be found a hundredth of a second off. */
const isBeat = (frame: number) => expect(Math.abs(frame / 15 - Math.round(frame / 15)) * 15).toBeLessThanOrEqual(1);

test('music is listened to as it comes, which is no step back', async ({ page }) => {
  await begin(page);
  await on(page, 'Song').click();
  await expect(details(page).getByRole('checkbox', { name: 'Show the steady beat too' })).not.toBeChecked();
  const its = (await beats(page))!;
  expect(its.at.length).toBeGreaterThan(30);
  expect(Math.abs(its.at[0]! - 1500)).toBeLessThan(40);
  expect(its.bar % 4).toBe(2);
  // Undone, the music is gone, and not what was found in it alone.
  await page.locator('#undo').click();
  await expect(page.locator('.item')).toHaveCount(2);
  await page.locator('#redo').click();
  await expect.poll(async () => (await beats(page))?.at.length).toBe(its.at.length);
});

test('they are counted otherwise on the page of settings, a step each', async ({ page }) => {
  await begin(page);
  await on(page, 'Song').click();
  const was = (await beats(page))!;
  await page.getByRole('button', { name: 'More settings' }).click();
  const rows = settings(page).getByRole('group', { name: 'Beats' });
  await rows.getByRole('button', { name: 'Half as many' }).click();
  await expect(rows).toContainText('60 a minute');
  await rows.getByRole('button', { name: 'Twice as many' }).click();
  await rows.getByRole('button', { name: 'Start bars a beat later' }).click();
  expect((await beats(page))!.bar % 4).toBe((was.bar + 1) % 4);
  for (let k = 0; k < 3; k++) await page.locator('#undo').click({ force: true });
  expect(await beats(page)).toEqual(was);
});

test('where music changes is what is marked and gone to, and a cut is caught there, with no beat shown', async ({
  page,
}) => {
  await begin(page, CHANGES);
  const its = (await project(page)).media.find(({ kind }) => kind === 'sound')!.turns!;
  expect(its.marked).toBe(1);
  await on(page, 'Parts').click();
  await expect(details(page)).toContainText('One change is marked');
  // What is said is of the part that is heard, and not of all of the file.
  await page.evaluate(() => {
    const { editor } = window.cutup;
    const sound = editor.project.layers.find(({ kind, items }) => kind === 'sound' && items.length)!.items[0]!;
    editor.edit((from) => ({ ...from, layers: from.layers.map((one) => ({ ...one, items: one.items.map((item) => (item.id === sound.id ? { ...item, lasts: 100 } : item)) })) })); // prettier-ignore
  });
  await expect(details(page)).toContainText('None of its changes are in this part');
  await page.locator('#undo').click();
  const by = await scale(page);
  await on(page, 'Bricks').click();
  await on(page, 'Bricks').focus();
  // The beats before it are passed over, as they are not shown.
  await go(page, 100);
  await expect.poll(() => line(page)).toBe(100);
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 180)).toBeLessThanOrEqual(1);
  await go(page, 0);
  // From seven pixels off, which is farther than a beat catches from.
  const drag = async (to: number, caught: boolean) => {
    const { x, y, width, height } = (await on(page, 'Bricks').boundingBox())!;
    const ends = (await Bricks(page)).at + (await Bricks(page)).lasts;
    await page.mouse.move(x + width - 3, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width - 3 + (to - ends) * by + 7, y + height / 2, { steps: 4 });
    await expect(page.locator('.pulse')).toBeVisible({ visible: caught });
    await page.mouse.up();
    return (await Bricks(page)).at + (await Bricks(page)).lasts;
  };
  expect(Math.abs((await drag(180, true)) - 180)).toBeLessThanOrEqual(1);
  // There is a beat at 150, and nothing catches there.
  expect((await drag(150, false)) - 150).toBeGreaterThan(1);
});

test('fewer and more changes are marked by two buttons, a step each, and the beat is remembered', async ({ page }) => {
  await begin(page, CHANGES);
  await on(page, 'Parts').click();
  const marked = async () => (await project(page)).media.find(({ kind }) => kind === 'sound')!.turns!.marked;
  await details(page).getByRole('button', { name: 'Fewer marks' }).click();
  await expect.poll(marked).toBe(0);
  await expect(details(page)).toContainText('so none is marked');
  await details(page).getByRole('button', { name: 'More marks' }).click();
  await expect.poll(marked).toBe(1);
  for (let k = 0; k < 2; k++) await page.locator('#undo').click();
  await expect.poll(marked).toBe(1);
  await steady(page).check();
  // What `app.ts` has unfolded is put back as the page is loaded again, so it is looked for where it is kept.
  expect(await page.evaluate(() => localStorage.getItem('cutup folds'))).toContain('"beat"');
});

test('an end that is dragged falls on a beat, which a line shows, and does not with Snap off', async ({ page }) => {
  await beginBeaten(page);
  const by = await scale(page);
  const drag = async (frames: number, held: () => Promise<void>) => {
    const { x, y, width, height } = (await on(page, 'Bricks').boundingBox())!;
    await page.mouse.move(x + width - 3, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width - 3 + frames * by, y + height / 2, { steps: 4 });
    await held();
    await page.mouse.up();
  };
  const ends = async () => (await Bricks(page)).at + (await Bricks(page)).lasts;
  const was = await ends();
  // To a frame past a beat, which is nearer than it catches from.
  const beat = Math.floor((was - 40) / 15) * 15;
  const pulse = page.locator('.pulse');
  await drag(beat + 1 - was, async () => {
    await expect(pulse).toBeVisible();
    const [at, song] = [(await pulse.boundingBox())!.x, (await on(page, 'Song').boundingBox())!.x];
    expect(Math.abs((at - song) / by - beat)).toBeLessThanOrEqual(1.5);
  });
  isBeat(await ends());
  expect(Math.abs((await ends()) - beat)).toBeLessThanOrEqual(1);
  await expect(pulse).toBeHidden();
  await page.locator('#undo').click();
  await page.getByRole('button', { name: 'Snap' }).click();
  await drag(beat + 4 - was, () => expect(pulse).toBeHidden());
  expect(Math.abs((await ends()) - beat - 4)).toBeLessThanOrEqual(1);
});

test('the line goes from beat to beat by a key, for a cut to be made there', async ({ page }) => {
  await beginBeaten(page);
  const by = await scale(page);
  await on(page, 'Bricks').click();
  await go(page, 100);
  await expect.poll(() => line(page)).toBe(100);
  await on(page, 'Bricks').focus();
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 105)).toBeLessThanOrEqual(1);
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 120)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Shift+B');
  await expect.poll(async () => Math.abs((await line(page)) - 105)).toBeLessThanOrEqual(1);
  await page.keyboard.press('b');
  await expect.poll(async () => Math.abs((await line(page)) - 120)).toBeLessThanOrEqual(1);
  await page.keyboard.press('s');
  await expect(on(page, 'Bricks')).toHaveCount(2);
  isBeat((await Bricks(page)).at + (await Bricks(page)).lasts);
  // And by a press on the times, beside one.
  const { x, y, height } = (await page.locator('#ruler').boundingBox())!;
  const left = (await on(page, 'Song').boundingBox())!.x;
  expect(x).toBeCloseTo(left, 0);
  await page.mouse.click(x + 61.5 * by, y + height / 2);
  await expect.poll(async () => Math.abs((await line(page)) - 60)).toBeLessThanOrEqual(1);
});

test('music with no beat has none marked, and says so', async ({ page }) => {
  await add(page, ...PICTURES);
  await expect(page.locator('.item')).toHaveCount(2);
  await add(page, song('Hum.wav', [0]));
  await heard(page);
  expect(await beats(page)).toEqual({ at: [], bar: 0 });
  await on(page, 'Hum').click();
  await expect(details(page)).toContainText('No clear change was heard');
  await expect(steady(page)).toBeHidden();
  await page.getByRole('button', { name: 'More settings' }).click();
  await expect(settings(page)).toContainText('No clear beat was found');
  await expect(settings(page).getByRole('button', { name: 'Twice as many' })).toBeHidden();
});

test('all cuts go to the changes by one button, which says first what it will do, and back by Undo', async ({
  page,
}) => {
  await begin(page, CHANGES);
  await on(page, 'Parts').click();
  const fit = details(page).getByRole('button', { name: 'Fit cuts to the music' });
  const asks = page.getByRole('dialog', { name: 'Fit cuts to the music' });
  const go = asks.getByRole('button', { name: 'Move the cuts' });
  // The pictures become each other at 105, by the middle of it, and the music changes at 180.
  const { id } = await Bricks(page);
  await page.evaluate((id) => {
    const { editor } = window.cutup;
    editor.edit((from) => ({ ...from, layers: from.layers.map((one) => ({ ...one, items: one.items.map((item) => (item.id === id ? { ...item, lasts: 240 } : item)) })) })); // prettier-ignore
  }, id);
  const was = await Bricks(page);
  await fit.click();
  await expect(asks.getByRole('status')).toContainText('1 cut has no change near enough');
  await expect(go).toBeDisabled();
  await asks.getByRole('spinbutton', { name: 'Move a cut by up to' }).fill('3');
  await page.keyboard.press('Tab');
  await expect(asks.getByRole('status')).toContainText('1 cut goes to a change in the music, by 2.5 s.');
  await expect(asks.getByRole('checkbox')).toBeHidden();
  await go.click();
  await expect(asks).toBeHidden();
  const is = await Bricks(page);
  expect(Math.abs(is.at + 15 - 180)).toBeLessThanOrEqual(1);
  expect(is.at + is.lasts).toBe(was.at + was.lasts);
  await expect(page.locator('#status')).toContainText('1 cut went to a change in the music');
  await page.locator('#told').getByRole('button', { name: 'Undo' }).click();
  expect(await Bricks(page)).toEqual(was);
});
