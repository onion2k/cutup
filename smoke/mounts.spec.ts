/** A frame round a clip: as it is drawn round one, and as it is put there by its controls. */
import type { Page } from '@playwright/test';
import { setAddress, setMount } from '../src/core/mounting';
import { NEUTRAL } from '../src/core/mounts';
import type { FrameId, Item, MountKind, Project } from '../src/core/project';
import { addZoom } from '../src/core/zoom';
import { apart, colourAt, expect, go, item, lay, open, preview, project, svg, test, type Drawn } from './app';

const RED = svg('<rect width="320" height="180" fill="#e02020"/><rect x="240" width="80" height="45" fill="#f0f"/>');
const ID = 'n101';
type Edit = (project: Project) => Project;
/** One picture on the timeline, as these edits leave it. */
async function begin(page: Page, picture: string, edit: Edit, more: Partial<Item> = {}, frame: FrameId = 'wide') {
  const [media] = (await open(page, picture)) as [string];
  await lay(page, [item(ID, 0, 120, { kind: 'image', media }, more)]);
  const next = edit({ ...(await project(page)), frame });
  await page.evaluate((next) => window.cutup.load(next), next);
}
const round =
  (kind: MountKind): Edit =>
  (from) =>
    setMount(from, ID, kind);
const rgb = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
const { paper, ink, second } = Object.fromEntries(Object.entries(NEUTRAL.colours).map(([name, one]) => [name, rgb(one)])) as Record<string, number[]>; // prettier-ignore
const [CLIP, GROUND] = [[224, 32, 32], [243, 243, 242]]; // prettier-ignore
/** In pixels of the whole frame, which is 1920 by 1080 unless another is said. */
const at = (drawn: Drawn, x: number, y: number, [wide, high] = [1920, 1080]) => colourAt(drawn, (x + 0.5) / wide, (y + 0.5) / high); // prettier-ignore
const is = (now: readonly number[], what: readonly number[] | undefined, by = 3) =>
  expect(Math.max(...now.map((one, i) => Math.abs(one - what![i]!))), `${now.join()} for ${what!.join()}`).toBeLessThanOrEqual(by); // prettier-ignore

test('a window has its bar over the clip, and is round at every corner, on the background of the pack', async ({ page }) => {
  await begin(page, RED, round('browser'));
  const drawn = await preview(page, 10);
  // It is from 210 to 1710 across and from 86 to 994 down, with a bar of 64.
  is(at(drawn, 340, 118), second);
  is(at(drawn, 960, 118), paper);
  is(at(drawn, 960, 600), CLIP);
  // The clip goes up to the bar and to both sides, and is square there.
  for (const x of [214, 1704]) is(at(drawn, x, 400), CLIP);
  is(at(drawn, 216, 156), CLIP);
  is(at(drawn, 960, 143), second);
  is(at(drawn, 960, 988), CLIP);
  // At the corners themselves neither is there, but only what is behind, in the shadow.
  for (const [x, y] of [[211, 87], [1708, 87], [211, 992], [1708, 992]] as const) expect(at(drawn, x, y)[0]).toBeGreaterThan(130); // prettier-ignore
  for (const [x, y] of [[211, 992], [1708, 992]] as const) expect(at(drawn, x, y)[1]).toBeGreaterThan(130);
  is(at(drawn, 60, 540), GROUND);
  expect(at(drawn, 960, 1000)[0]).toBeLessThan(225);
}); // prettier-ignore

test('the round corners of a clip are smooth, and what is in them goes evenly from it to what is behind', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await begin(page, svg('<rect width="320" height="180" fill="#000"/>'), round('plain'));
  const drawn = await preview(page, 10);
  const dot = 1920 / drawn.width;
  // From inside it out through the corner at the bottom left, a dot down and a dot across at a time.
  const all = Array.from({ length: Math.floor(28 / dot) }, (_, i) => at(drawn, 154 + 18 - i * dot, 994 - 18 + i * dot)[0]!);
  expect(all[0]).toBeLessThan(3);
  expect(all.at(-1)).toBeGreaterThan(150);
  for (let i = 1; i < all.length; i++) expect(all[i]! + 3, all.join()).toBeGreaterThan(all[i - 1]!);
  // Along its edge there are dots that are part of each. With none of them it would be a stair.
  const corner = Array.from({ length: 196 }, (_, i) => at(drawn, 154.5 + (i % 14) * dot, 993.5 - Math.floor(i / 14) * dot)[0]!);
  expect(new Set(corner.filter((one) => one > 15 && one < 190)).size, corner.join()).toBeGreaterThan(5);
}); // prettier-ignore

test('a phone has a wide recording cover its screen, and its black over that', async ({ page }) => {
  await begin(page, RED, round('phone'), {}, 'tall');
  const drawn = await preview(page, 10);
  const tall = [1080, 1920] as [number, number];
  // From 154 to 927 across and from 154 to 1766 down, with an edge of 27, which is four dots of what is drawn here.
  for (const [x, y] of [[165, 900], [916, 900], [540, 165], [540, 1755]] as const) is(at(drawn, x, y, tall), ink, 6);
  for (const [x, y] of [[190, 900], [890, 900], [540, 1700], [540, 190], [300, 220]] as const) is(at(drawn, x, y, tall), CLIP); // prettier-ignore
  // What lies over the clip is some 200 wide.
  for (const x of [460, 540, 620]) is(at(drawn, x, 225, tall), ink);
  is(at(drawn, 540, 260, tall), CLIP);
  is(at(drawn, 20, 900, tall), GROUND);
}); // prettier-ignore

test('the frame stays where it is as a zoom goes on inside it', async ({ page }) => {
  // To the corner that is of another colour.
  await begin(page, RED, (from) => addZoom(round('browser')(from), ID, 0, [0.75, 0, 0.25, 0.25]));
  const [before, during] = [await preview(page, 0), await preview(page, 45)];
  for (const [x, y] of [
    [230, 980],
    [960, 600],
    [1690, 170],
  ] as const)
    is(at(during, x, y), [255, 0, 255]);
  // All but the clip itself is the same to the last dot.
  const without = (drawn: Drawn) => {
    const data = Buffer.from(drawn.data);
    const by = drawn.width / 1920;
    for (let y = Math.floor(149 * by); y < 995 * by; y++) for (let x = Math.floor(209 * by); x < 1711 * by; x++) data.writeUInt32LE(0, (y * drawn.width + x) * 4); // prettier-ignore
    return { ...drawn, data };
  };
  expect(apart(without(before), without(during)).most).toBe(0);
});

test('one that is half gone is so as one picture, with nothing of its frame seen through the clip', async ({ page }) => {
  for (const kind of ['browser', 'phone'] as const) {
    await begin(page, RED, round(kind));
    const whole = await preview(page, 10);
    await page.evaluate(() => window.cutup.load({ ...window.cutup.project(), layers: window.cutup.project().layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, opacity: 0.5 })) })) })); // prettier-ignore
    const half = await preview(page, 10);
    await page.evaluate(() => window.cutup.load({ ...window.cutup.project(), layers: window.cutup.project().layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, opacity: 0 })) })) })); // prettier-ignore
    const none = await preview(page, 10);
    let most = 0;
    for (let i = 0; i < half.data.length; i++) most = Math.max(most, Math.abs(half.data[i]! - (whole.data[i]! + none.data[i]!) / 2)); // prettier-ignore
    expect(most).toBeLessThanOrEqual(2);
    is(at(half, 960, 600), CLIP.map((one, i) => (one + GROUND[i]!) / 2)); // prettier-ignore
  }
}); // prettier-ignore

test('one on its way to another has its frame go with it, faded or not', async ({ page }) => {
  const [red, blue] = (await open(page, RED, svg('<rect width="320" height="180" fill="#2040e0"/>'))) as [string, string]; // prettier-ignore
  const transition = { id: 'Fade', settings: {} };
  for (const opacity of [1, 0.5]) {
    await lay(page, [item(ID, 0, 60, { kind: 'image', media: red }, { opacity }), item('n102', 39, 60, { kind: 'image', media: blue }, { transition })]); // prettier-ignore
    const next = round('browser')(await project(page));
    await page.evaluate((next) => window.cutup.load(next), next);
    // The tenth of 21 frames is 10 of 22 through.
    const drawn = await preview(page, 48);
    const by = 10 / 22;
    const mixed = (under: readonly number[] | undefined) => under!.map((one, i) => {
      const was = one * opacity * (1 - by) + [32, 64, 224][i]! * by;
      // What is behind both is seen by as much as is left.
      return was + GROUND[i]! * (1 - opacity) * (1 - by);
    }); // prettier-ignore
    is(at(drawn, 960, 600), mixed(CLIP), 4);
    is(at(drawn, 340, 118), mixed(second), 4);
  }
});

test('a picture that is clear in places has the background there in a plain one, and the window in a window', async ({ page }) => {
  const clear = svg('<rect x="0" width="160" height="180" fill="#e02020"/>');
  await begin(page, clear, round('plain'));
  // Right up to the edge there is no shadow in it.
  const plain = await preview(page, 10);
  for (const x of [1200, 1755]) is(at(plain, x, 540), GROUND);
  expect(at(plain, 1772, 560)[0]).toBeLessThan(225);
  await begin(page, clear, round('browser'));
  is(at(await preview(page, 10), 1200, 540), paper);
}); // prettier-ignore

test('the address is on it, in one line, and is drawn again with the graphics card back', async ({ page }) => {
  await begin(page, RED, round('browser'));
  const without = await preview(page, 10);
  const long = 'x'.repeat(39) + ' ' + 'y'.repeat(40);
  const words = async (text: string) => {
    await page.evaluate((next) => window.cutup.load(next), setAddress(await project(page), ID, text));
    const drawn = await preview(page, 10);
    let [left, right, top, bottom] = [1920, 0, 1080, 0];
    const by = 1920 / drawn.width;
    for (let y = 90; y < 148; y += by) for (let x = 300; x < 1650; x += by) if (at(drawn, x, y)[0]! < at(without, x, y)[0]! - 30) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)]; // prettier-ignore
    return { left, right, top, bottom, drawn };
  };
  const { drawn, ...short } = await words('bakery.example/orders');
  expect(Math.abs((short.left + short.right) / 2 - 960)).toBeLessThan(8);
  expect([short.top > 98, short.bottom < 138]).toEqual([true, true]);
  const most = await words(long);
  expect([most.left > 585, most.right < 1335, most.bottom - most.top < 30]).toEqual([true, true, true]);
  await words('bakery.example/orders');
  await page.evaluate(() => window.cutup.stage.lose(50));
  await expect.poll(async () => apart(await preview(page, 10), drawn).most, { timeout: 20_000 }).toBeLessThanOrEqual(1);
});

test('it is put on by its controls, by the keyboard too, and each is one step back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await begin(page, RED, (from) => from);
  await go(page, 10);
  await page.locator('#timeline .item').click({ position: { x: 60, y: 10 } });
  const choice = page.getByRole('group', { name: 'Frame round it' });
  const address = page.getByRole('textbox', { name: 'Address' });
  const mount = async () => (await project(page)).layers[0]!.items[0]!.mount;
  await expect(choice.getByRole('button', { name: 'No frame' })).toHaveAttribute('aria-pressed', 'true');
  await expect(address).toBeHidden();
  await choice.getByRole('button', { name: 'Browser' }).click();
  await expect(address).toBeVisible();
  await address.fill('bakery.example');
  await address.press('Tab');
  expect(await mount()).toEqual({ kind: 'browser', says: 'bakery.example' });
  is(at(await preview(page, 10), 340, 118), second);
  await choice.getByRole('button', { name: 'Phone' }).focus();
  await page.keyboard.press('Enter');
  expect((await mount())!.kind).toBe('phone');
  await expect(address).toBeHidden();
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await undo.click();
  await expect(address).toHaveValue('bakery.example');
  await undo.click();
  expect(await mount()).toEqual({ kind: 'browser' });
  await undo.click();
  expect(await mount()).toBeUndefined();
  await choice.getByRole('button', { name: 'Plain' }).click();
  await choice.getByRole('button', { name: 'No frame' }).click();
  // All of it is moved on the picture, the frame with its clip, and stays there as another is put on.
  await choice.getByRole('button', { name: 'Browser' }).click();
  await page.getByRole('button', { name: /^The part of the picture/ }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  const moved = await preview(page, 10);
  is(at(moved, 340 - 77, 118), second);
  is(at(moved, 1700, 600), GROUND);
  const x = async () => (await project(page)).layers[0]!.items[0]!.panes!.wide.x;
  const was = await x();
  await choice.getByRole('button', { name: 'Phone' }).click();
  expect(await x()).toBe(was);
  for (let i = 0; i < 3; i++) await undo.click();
  expect((await project(page)).layers[0]!.items[0]).not.toHaveProperty('panes');
});
