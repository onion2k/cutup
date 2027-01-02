/** Arrows, circles, boxes and lines on a clip: drawn on the picture, changed there, in the details and on the timeline, by all that it can be done with. */
import type { Page } from '@playwright/test';
import { setMount } from '../src/core/mounting';
import type { FrameId, Mark } from '../src/core/project';
import { expect, go, item, lay, open, preview, project, svg, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

/** A picture with one thing in it that has its colour, and where that is in it. Nothing that is drawn has either. */
const [X, Y, W, H] = [0.5, 0.5, 0.25, 0.3333];
const ONE = svg(
  '<rect width="320" height="180" fill="#174"/><rect x="160" y="90" width="80" height="60" fill="#f0f"/>',
);
const MIDDLE = 0.6667;
async function begin(page: Page, frame: FrameId = 'wide', more = {}) {
  const [media] = (await open(page, ONE)) as [string];
  await lay(page, [item('n101', 30, 300, { kind: 'image', media }, more)]);
  if (frame !== 'wide') await page.evaluate((frame) => window.cutup.load({ ...window.cutup.project(), frame }), frame);
}
const its = (page: Page) => page.locator('#timeline .item');
const choose = (page: Page) => its(page).click({ position: { x: 200, y: 8 } });
const marks = async (page: Page) => (await project(page)).layers[0]!.items[0]!.marks ?? [];
const line = async (page: Page) => Number(await page.locator('#ruler').getAttribute('aria-valuenow'));
const begins = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Point at something' }).getByRole('button', { name, exact: true });
const layer = (page: Page) => page.locator('#drawing');
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true });
const rows = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
/** Where a spot of the clip is on the page, as it lies while something is drawn. */
async function spot(page: Page, x: number, y: number) {
  const on = (await layer(page).locator('.on').boundingBox())!;
  return [on.x + x * on.width, on.y + y * on.height] as const;
}
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number], up = true) {
  await page.mouse.move(...(await spot(page, ...from)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, ...to)), { steps: 5 });
  if (up) await page.mouse.up();
}
/** Where the thing in the picture is, and where what is drawn is, in parts of the frame: left, right, top, bottom, and how much there is. */
async function seen(page: Page, frame?: number) {
  const { width, height, data } = await preview(page, frame ?? (await line(page)));
  const about = (is: (r: number, g: number, b: number) => boolean) => {
    let [left, right, top, bottom, much] = [width, -1, height, -1, 0];
    const columns = Array.from({ length: width }, () => [] as number[]);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4;
        if (!is(data[at]!, data[at + 1]!, data[at + 2]!)) continue;
        [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x + 1), Math.min(top, y), Math.max(bottom, y + 1)];
        much++;
        columns[x]!.push(y + 0.5);
      }
    // How high it is at its very right, and how wide the line is halfway along.
    const last = columns.slice(Math.max(0, right - 3), Math.max(0, right)).flat();
    const tip = last.reduce((sum, y) => sum + y, 0) / last.length / height;
    return { tip, wide: columns[Math.round((left + right) / 2)]?.length, left: left / width, right: right / width, top: top / height, bottom: bottom / height, much };
  }; // prettier-ignore
  return { thing: about((r, g, b) => r > 200 && g < 60 && b > 200), drawn: about((r, g, b) => r > 200 && g > 200 && b > 200) }; // prettier-ignore
}
/** All of these are in paper, which is white, so as to be told from all else. */
const mark = (id: string, more: Partial<Mark> = {}): Mark => ({ id, at: 30, lasts: 200, kind: 'arrow', from: [0.1, MIDDLE], to: [X, MIDDLE], colour: 'paper', wide: 'thick', ...more }); // prettier-ignore
const near = async (page: Page, ends: readonly number[], nth = 0, by = 0.01) => {
  const { from, to } = (await marks(page))[nth]!;
  [...from, ...to].forEach((one, i) => expect(Math.abs(one - ends[i]!), `${[...from, ...to].join()} for ${ends.join()}`).toBeLessThan(by)); // prettier-ignore
};

for (const frame of ['wide', 'tall', 'square', 'portrait'] as const)
  test(`an arrow points at the same thing before, in and after a zoom, ${frame}`, async ({ page }) => {
    await begin(page, frame, { zooms: [{ id: 'n50', at: 90, lasts: 90, box: [0.3, 0.3, 0.5, 0.6] }], marks: [mark('n51')] }); // prettier-ignore
    const at = async (frame: number) => {
      const { thing, drawn } = await seen(page, frame);
      // Its tip is where the thing begins, but for the hand that drew it, as high as the middle of that.
      expect(Math.abs(drawn.right - thing.left), `${frame}`).toBeLessThan(0.02);
      expect(Math.abs(drawn.tip - (thing.top + thing.bottom) / 2), `${frame}`).toBeLessThan(0.02);
      return { thing: thing.bottom - thing.top, wide: drawn.wide! };
    };
    const before = await at(100);
    const inside = await at(165);
    expect(inside.thing).toBeGreaterThan(before.thing * 1.5);
    // The thing is larger there, and what is drawn by hand on it no wider.
    expect(Math.abs(inside.wide - before.wide)).toBeLessThanOrEqual(2);
    for (const one of [120, 200]) await at(one);
    expect(await at(222)).toEqual(before);
  });

test('each is drawn by one drag on the picture, and one press undoes it', async ({ page }) => {
  await begin(page);
  await go(page, 90);
  await choose(page);
  for (const [name, kind, from, to] of [
    ['Arrow', 'arrow', [0.2, 0.2], [X, MIDDLE]],
    ['Circle', 'circle', [X, Y], [X + W, Y + H]],
    ['Box', 'box', [X + W, Y + H], [X, Y]],
    ['Underline', 'underline', [X, 0.9], [X + W, 0.9]],
  ] as const) {
    const before = (await seen(page, 110)).thing.much;
    await go(page, 90);
    await begins(page, name).click();
    await expect(layer(page)).toBeFocused();
    await expect(begins(page, name)).toHaveAttribute('aria-pressed', 'true');
    await drag(page, from, to, false);
    // It is there as it is drawn, as it will be.
    await expect.poll(async () => JSON.stringify((await seen(page)).thing)).not.toBe(before);
    expect(await marks(page)).toEqual([]);
    await page.mouse.up();
    await expect(layer(page)).toHaveCount(0);
    expect(await marks(page)).toMatchObject([{ kind, at: 60, lasts: 90 }]);
    await near(page, [...from, ...to]);
    // The line goes to where all of it is there.
    await expect.poll(() => line(page)).toBe(104);
    await expect(rows(page, `${name} 1`)).toBeVisible();
    await undo(page).click();
    expect(await marks(page)).toEqual([]);
  }
  // A press alone draws nothing, and the same button puts it away.
  await begins(page, 'Arrow').click();
  await expect(layer(page)).toBeFocused();
  await page.mouse.click(...(await spot(page, 0.2, 0.2)));
  await expect(layer(page)).toHaveCount(1);
  await begins(page, 'Arrow').click();
  await expect(layer(page)).toHaveCount(0);
  expect(await marks(page)).toEqual([]);
});

test('it is drawn on over half a second and fades away', async ({ page }) => {
  await begin(page, 'wide', { marks: [mark('n51', { lasts: 60 })] });
  const much = async (frame: number) => (await seen(page, frame)).drawn;
  const [first, half, all, last, gone] = [await much(60), await much(63), await much(80), await much(118), await much(120)]; // prettier-ignore
  expect(first.much).toBeLessThan(half.much);
  expect(half.right).toBeLessThan(all.right - 0.05);
  expect(all.right).toBeCloseTo(0.5, 1);
  // Still in its place, and no longer white.
  expect(last.much).toBe(0);
  expect(gone.much).toBe(0);
  expect((await seen(page, 110)).drawn).toEqual(all);
});

test('by the keyboard alone: drawn, moved, and each of its ends', async ({ page }) => {
  await begin(page);
  await go(page, 90);
  await choose(page);
  await begins(page, 'Arrow').focus();
  await page.keyboard.press('Enter');
  await expect(layer(page)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(layer(page).locator('.box')).toBeVisible();
  await page.keyboard.press('Shift+ArrowRight');
  expect(await marks(page)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(layer(page)).toHaveCount(0);
  await expect(begins(page, 'Arrow')).toBeFocused();
  await near(page, [0.4, 0.7, 0.6, 0.5], 0, 0.001);
  await page.getByRole('button', { name: 'Arrow 1', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(layer(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await near(page, [0.4, 0.71, 0.6, 0.51], 0, 0.001);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^Where it comes from/ })).toBeFocused();
  await page.keyboard.press('Shift+ArrowLeft');
  await near(page, [0.3, 0.71, 0.6, 0.51], 0, 0.001);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^What it points at/ })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await near(page, [0.3, 0.71, 0.6, 0.5], 0, 0.001);
  await page.keyboard.press('Escape');
  await expect(layer(page)).toHaveCount(0);
});

test('one is pressed on the picture, and it and its ends are dragged there', async ({ page }) => {
  await begin(page, 'wide', { marks: [mark('n51'), mark('n52', { kind: 'circle', from: [0.5, 0.05], to: [0.8, 0.35] })] }); // prettier-ignore
  await go(page, 120);
  await choose(page);
  const handles = (await page.locator('#handles .box').boundingBox())!;
  const on = (x: number, y: number) => [handles.x + x * handles.width, handles.y + y * handles.height] as const;
  // Inside a circle is the clip, and not it.
  await page.mouse.click(...on(0.65, 0.2));
  await expect(layer(page)).toHaveCount(0);
  await page.mouse.click(...on(0.65, 0.05));
  await expect(page.getByRole('button', { name: 'Circle 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(layer(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  // It bows a little halfway, and not where it begins.
  await page.mouse.click(...on(0.11, MIDDLE));
  await expect(page.getByRole('button', { name: 'Arrow 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(layer(page)).toBeFocused();
  await drag(page, [X, MIDDLE], [0.6, 0.4]);
  await near(page, [0.1, MIDDLE, 0.6, 0.4]);
  await drag(page, [0.1, MIDDLE], [0.2, 0.9]);
  await near(page, [0.2, 0.9, 0.6, 0.4]);
  await undo(page).click();
  await near(page, [0.1, MIDDLE, 0.6, 0.4]);
  // The clip has not gone along.
  expect((await project(page)).layers[0]!.items[0]!.place).toEqual(item('n', 0, 1, { kind: 'image', media: '' }).place); // prettier-ignore
});

test('its time, its colour and how wide it is are set in its rows, and it is taken out there', async ({ page }) => {
  await begin(page, 'wide', { marks: [mark('n51'), mark('n52', { at: 60, lasts: 30, kind: 'box', from: [0.1, 0.1], to: [0.2, 0.3] })] }); // prettier-ignore
  await go(page, 120);
  await choose(page);
  await expect(rows(page, 'Arrow 1').getByRole('spinbutton')).toHaveCount(0);
  await rows(page, 'Box 2').getByRole('button', { name: 'Box 2' }).click();
  await expect(layer(page)).toHaveCount(1);
  const row = (name: string) => rows(page, 'Box 2').getByRole('spinbutton', { name });
  await expect(row('Comes at')).toHaveValue('3');
  await row('Comes at').fill('4');
  await row('Comes at').press('Enter');
  await row('For').fill('2');
  await row('For').press('Enter');
  for (const name of ['Accent', 'Thin']) await rows(page, 'Box 2').getByRole('button', { name, exact: true }).click();
  const { colour, ...rest } = mark('n52', { at: 90, lasts: 60, kind: 'box', from: [0.1, 0.1], to: [0.2, 0.3], wide: 'thin' }); // prettier-ignore
  expect([(await marks(page))[1], colour]).toEqual([rest, 'paper']);
  await rows(page, 'Box 2').getByRole('button', { name: 'Remove' }).click();
  expect(await marks(page)).toEqual([mark('n51')]);
  await undo(page).click();
  await expect(rows(page, 'Box 2')).toBeVisible();
  // Another one may begin while these are there.
  await go(page, 130);
  await begins(page, 'Circle').click();
  await expect(layer(page)).toBeFocused();
  await drag(page, [0.3, 0.1], [0.5, 0.4]);
  await expect(rows(page, 'Circle 3')).toBeVisible();
});

test('each is a bar on its clip in the timeline, moved and made longer there', async ({ page }) => {
  await begin(page, 'wide', { zooms: [{ id: 'n50', at: 90, lasts: 90, box: [0.3, 0.3, 0.5, 0.6] }], marks: [mark('n51', { at: 60, lasts: 90 })] }); // prettier-ignore
  const bar = page.locator('#timeline [data-drawn]');
  await expect(bar).toHaveCount(0);
  await choose(page);
  await expect(bar).toHaveCount(1);
  const wide = (await its(page).boundingBox())!.width / 300;
  const pull = async (part: 'middle' | 'end', by: number) => {
    const { x, y, width, height } = (await bar.boundingBox())!;
    const from = part === 'middle' ? x + width / 2 : x + width - 2;
    await page.mouse.move(from, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(from + by * wide, y + height / 2, { steps: 6 });
    await page.mouse.up();
  };
  await pull('middle', 30);
  expect(await marks(page)).toMatchObject([{ at: 90, lasts: 90 }]);
  await pull('end', 20);
  expect(await marks(page)).toMatchObject([{ at: 90, lasts: 110 }]);
  await undo(page).click();
  expect(await marks(page)).toMatchObject([{ at: 90, lasts: 90 }]);
  await bar.click();
  await expect(layer(page).locator('.box')).toBeVisible();
  // Both kinds lie in the lane of the clip, and not one on the other.
  const [lane, one, other] = await Promise.all([its(page), bar, page.locator('#timeline [data-zoom]')].map(async (at) => (await at.boundingBox())!)); // prettier-ignore
  for (const { y, height } of [one!, other!]) expect(y >= lane!.y && y + height <= lane!.y + lane!.height).toBe(true);
  expect(one!.y >= other!.y + other!.height || other!.y >= one!.y + one!.height).toBe(true);
});

test('one on a clip in a part of the picture is cut off there, and is pressed there alone', async ({ page }) => {
  await begin(page, 'wide', { marks: [mark('n51', { kind: 'underline', from: [0.3, 0.3], to: [1, 0.3] })] });
  const half = (x: number) => ({ x, y: 0, wide: 0.5, high: 1 });
  const all = (one: ReturnType<typeof half>) => ({ wide: one, tall: one, square: one, portrait: one });
  const [media] = (await project(page)).media;
  const on = await marks(page);
  await lay(
    page,
    [item('n101', 30, 300, { kind: 'image', media: media!.id }, { panes: all(half(0)), fit: 'cover', marks: on })],
    [item('n102', 30, 300, { kind: 'image', media: media!.id }, { panes: all(half(0.5)), fit: 'cover' })],
  );
  const { drawn } = await seen(page, 120);
  // Of a clip twice as wide as its part the line begins at 0.05 of the frame, and would go on to 0.75.
  expect(drawn.left).toBeCloseTo(0.05, 1);
  expect(drawn.right).toBeGreaterThan(0.48);
  expect(drawn.right).toBeLessThan(0.502);
  const picture = (await page.locator('#handles').boundingBox())!;
  const press = (x: number) => page.mouse.click(picture.x + x * picture.width, picture.y + 0.3 * picture.height);
  await press(0.6);
  await expect(layer(page)).toHaveCount(0);
  await press(0.4);
  await expect(layer(page)).toHaveCount(1);
});

/** The same with something else said of each picture, seen at a frame. */
async function having(page: Page, frame: number, more: object) {
  await page.evaluate((more) => {
    const now = window.cutup.project();
    return window.cutup.load({ ...now, layers: now.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, ...more })) })) }); // prettier-ignore
  }, more);
  return preview(page, frame);
}

test('one on a clip with a frame round it is cut off at the screen, over the frame, and is half gone as one picture', async ({
  page,
}) => {
  // From corner to corner of the clip, and far over what is seen of it in a phone.
  const all = [mark('n51', { kind: 'box', from: [0, 0], to: [1, 1] }), mark('n52', { kind: 'underline', from: [0, 0.5], to: [1, 0.5] }), mark('n53', { from: [0.1, 0.9], to: [0.5, 0.25] })]; // prettier-ignore
  for (const [kind, frame, [left, right, top, low]] of [
    ['phone', 'tall', [181, 900, 181, 1739]],
    ['browser', 'wide', [209, 1711, 149, 995]],
  ] as const) {
    await begin(page, frame, { marks: all });
    const next = setMount(await project(page), 'n101', kind);
    expect(next.layers[0]!.items[0]!.mount).toEqual({ kind });
    await page.evaluate((next) => window.cutup.load(next), next);
    const [on, off] = [await having(page, 120, { marks: all }), await having(page, 120, { marks: undefined })];
    const by = on.width / (frame === 'tall' ? 1080 : 1920);
    const dot = 1 / by;
    let [much, corners] = [0, 0];
    for (let y = 0; y < on.height; y++)
      for (let x = 0; x < on.width; x++) {
        const at = (y * on.width + x) * 4;
        if (Math.max(...[0, 1, 2].map((i) => Math.abs(on.data[at + i]! - off.data[at + i]!))) < 8) continue;
        much++;
        const [u, v] = [(x + 0.5) / by, (y + 0.5) / by];
        expect(u > left - dot && u < right + dot && v > top - dot && v < low + dot, `${kind} at ${u}, ${v}`).toBe(true);
        // In a corner of the screen of a phone there is its black, and nothing of what is drawn on the clip.
        if (kind === 'phone' && Math.min(u - left, right - u) < 12 && Math.min(v - top, low - v) < 12) corners++;
      }
    expect(much).toBeGreaterThan(200);
    expect(corners).toBe(0);
    const [half, none] = [await having(page, 120, { marks: all, opacity: 0.5 }), await having(page, 120, { marks: all, opacity: 0 })]; // prettier-ignore
    let most = 0;
    for (let i = 0; i < half.data.length; i++) most = Math.max(most, Math.abs(half.data[i]! - (on.data[i]! + none.data[i]!) / 2)); // prettier-ignore
    expect(most, kind).toBeLessThanOrEqual(3);
  }
});

test('a clip that becomes the next goes on being seen with what is drawn on it', async ({ page }) => {
  const [media] = (await open(page, ONE)) as [string];
  const drawn = [mark('n51', { at: 0, lasts: 100 })];
  await lay(page, [item('n101', 0, 60, { kind: 'image', media }, { marks: drawn }), item('n102', 39, 60, { kind: 'image', media }, { transition: { id: 'Fade', settings: {} }, marks: drawn })]); // prettier-ignore
  // Both are the same picture, which is then as it is by itself all the way.
  const [alone, between] = [await preview(page, 30), await preview(page, 49)];
  expect((await seen(page, 49)).thing).toEqual((await seen(page, 30)).thing);
  const far = [0.3, 0.9].map((x) => Math.round(0.2 * alone.height) * alone.width + Math.round(x * alone.width));
  for (const at of far) for (let i = 0; i < 3; i++) expect(Math.abs(alone.data[at * 4 + i]! - between.data[at * 4 + i]!)).toBeLessThan(4); // prettier-ignore
  expect((await seen(page, 58)).drawn.much).toBeGreaterThan(100);
});

test('a card has none of it, and of 12 there can be no more', async ({ page }) => {
  await begin(page, 'wide', { marks: Array.from({ length: 12 }, (_, i) => mark(`n${51 + i}`)) });
  await go(page, 90);
  await choose(page);
  await begins(page, 'Box').click();
  await expect(page.getByText('One clip can have no more than 12. Remove one first.')).toBeVisible();
  await expect(layer(page)).toHaveCount(0);
  await page.evaluate(() => window.cutup.load({ ...window.cutup.project(), layers: [{ id: 'n1', kind: 'picture', items: [{ id: 'n2', at: 0, lasts: 90, what: { kind: 'title', card: 'title', text: 'Hello' } as never, place: { x: 0.5, y: 0.5, size: 1, turn: 0 }, opacity: 1, volume: 1, effects: [] }] }] })); // prettier-ignore
  await its(page).click();
  await expect(begins(page, 'Box')).toHaveCount(0);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });
  test('a circle is drawn and the page stays where it is', async ({ page }) => {
    await begin(page);
    await go(page, 90);
    await its(page).tap({ position: { x: 150, y: 8 } });
    await page.getByRole('tab', { name: 'Details' }).tap();
    await begins(page, 'Circle').tap();
    await expect(layer(page)).toBeInViewport({ ratio: 0.9 });
    const client = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', [x, y] = [0, 0]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const was = await page.evaluate(() => scrollY);
    const [from, to] = [await spot(page, X, Y), await spot(page, X + W, Y + H)];
    await touch('touchStart', [...from]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5]); // prettier-ignore
    await touch('touchEnd');
    await expect(layer(page)).toHaveCount(0);
    await near(page, [X, Y, X + W, Y + H], 0, 0.02);
    expect(await page.evaluate(() => scrollY)).toBe(was);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
