/** Clips that are laid out in one picture: each is cut off at its part of the frame, and nothing is seen where two meet. */
import type { Page } from '@playwright/test';
import { LAYOUTS } from '../src/core/panes';
import { FRAMES, type FrameId, type Pane } from '../src/core/project';
import {
  colourAt,
  expect,
  further,
  go,
  item,
  lay,
  open,
  PLACE,
  preview,
  project,
  see,
  shown,
  svg,
  test,
  type Drawn,
} from './app';

const COLOURS = ['#e02020', '#20c020', '#2040e0', '#e0c020'];
const RGB = [
  [224, 32, 32],
  [32, 192, 32],
  [32, 64, 224],
  [224, 192, 32],
];
const plain = (colour: string) => svg(`<rect width="320" height="180" fill="${colour}"/>`);
const near = (a: readonly number[], b: readonly number[]) => a.every((one, i) => Math.abs(one - b[i]!) <= 3);
const dotAt = ({ width, data }: Drawn, x: number, y: number) => {
  const at = (y * width + x) * 4;
  return [data[at]!, data[at + 1]!, data[at + 2]!];
};

/** What is drawn of plain pictures, one in each of these parts. */
async function drawn(page: Page, media: readonly string[], panes: readonly Pane[], frame: FrameId, more = {}) {
  await page.evaluate((frame) => window.cutup.load({ ...window.cutup.project(), frame }), frame);
  const seen = panes.map((pane, i) => ({ layer: `l${i}`, one: shown(`i${i}`, { kind: 'image', media: media[i]! }, { pane, fit: 'cover', ...more }) })); // prettier-ignore
  return (await see(page, seen))[0]!;
}

// Of an odd size, so that some of the sides are half way through a dot of the preview.
for (const size of [{ width: 420, height: 560 }, { width: 701, height: 533 }])
  test(`the parts of every layout meet with nothing seen between them, in ${size.width} by ${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    const media = await open(page, ...COLOURS.map(plain));
    await lay(page, []);
    for (const frame of Object.keys(FRAMES) as FrameId[])
      for (const [id, { places }] of Object.entries(LAYOUTS)) {
        const panes = places[frame] as readonly Pane[];
        const picture = await drawn(page, media, panes, frame);
        const { width, height } = picture;
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const [u, v] = [(x + 0.5) / width, (y + 0.5) / height];
            const i = panes.findLastIndex((one) => one.x <= u + 1e-9 && u < one.x + one.wide + 1e-9 && one.y <= v + 1e-9 && v < one.y + one.high + 1e-9); // prettier-ignore
            const its = dotAt(picture, x, y);
            // Right at a side it is the one or the other, and the small one has a white edge.
            const fine = near(its, RGB[i]!) || RGB.some((one, k) => k < panes.length && near(its, one) && [1, -1].some((by) => near(dotAt(picture, x + by, y), one) || near(dotAt(picture, x, Math.max(0, Math.min(height - 1, y + by))), one)) && beside(panes[k]!, u, v, 1.01 / width, 1.01 / height)); // prettier-ignore
            const edge = id === 'corner' && near(its, [255, 255, 255]);
            if (!fine && !edge) throw new Error(`${id} in ${frame}: ${its.join()} at ${x}, ${y} of ${width} by ${height}`);
          }
      }
  }); // prettier-ignore
const beside = (one: Pane, u: number, v: number, a: number, b: number) =>
  one.x - a <= u && u <= one.x + one.wide + a && one.y - b <= v && v <= one.y + one.high + b;

test('a small one in the corner has a white edge, whole, and one that is turned or moved is cut off at its part', async ({
  page,
}) => {
  const media = await open(page, ...COLOURS.map(plain));
  await lay(page, []);
  const small = LAYOUTS.corner.places.wide as unknown as readonly [Pane, Pane];
  const picture = await drawn(page, media, small, 'wide');
  const white = (x: number, y: number) => near(colourAt(picture, x, y), [255, 255, 255]);
  const { x, y, wide, high } = small[1];
  const half = 0.5 / picture.width;
  expect([white(x + half, y + high / 2), white(x + wide - 2 * half, y + high / 2), white(x + wide / 2, y + high - 2 * half)]).toEqual([true, true, true]); // prettier-ignore
  expect(white(x + wide / 2, y + high / 2)).toBe(false);

  const half2 = { x: 0.5, y: 0, wide: 0.5, high: 1 };
  for (const more of [{ place: { ...PLACE, turn: 30, size: 2 } }, { place: { ...PLACE, x: -0.5, size: 2 } }, { place: { ...PLACE, size: 3 }, effects: [{ id: 'Blur', settings: {}, strength: 1 }] }]) {
    const one = await drawn(page, media, [half2], 'wide', more);
    // In its own part it is there, and right beside it there is nothing of it.
    expect(near(colourAt(one, 0.52, 0.5), RGB[0]!)).toBe(true);
    for (const at of [0.49, 0.25, 0.01]) expect(colourAt(one, at, 0.5)).toEqual([0, 0, 0]);
  }
}); // prettier-ignore
test('one whose edges go on round it stays in its part, as it does on its way to another', async ({ page }) => {
  const [a, b] = (await open(page, 'thirty.mp4', plain(COLOURS[1]!))) as [string, string];
  await lay(page, []);
  const pane = { x: 0.25, y: 0, wide: 0.25, high: 1 };
  const clip = shown('v', { kind: 'video', media: a, from: 0, speed: 100 }, { pane, fit: 'fill', seconds: 0.5 });
  const [one] = await see(page, [{ layer: 'l', one: clip }]);
  // Above it, where the clip itself does not reach.
  expect(colourAt(one!, 0.37, 0.05)).not.toEqual([0, 0, 0]);
  for (const at of [0.1, 0.24, 0.51, 0.9]) expect(colourAt(one!, at, 0.05)).toEqual([0, 0, 0]);
  const to = shown('i', { kind: 'image', media: b }, { pane: { x: 0.5, y: 0, wide: 0.5, high: 1 }, fit: 'cover' });
  const [both] = await see(page, [
    { layer: 'l', from: clip, to, transition: { id: 'Fade', settings: {} }, progress: 0.5 },
  ]);
  const half = colourAt(both!, 0.75, 0.5);
  expect(half[1]).toBeGreaterThan(80);
  expect(half[1]).toBeLessThan(112);
  expect(colourAt(both!, 0.1, 0.5)).toEqual([0, 0, 0]);
});

// By the controls themselves.

const its = (page: Page, nth = 0) => page.locator('#timeline .item').nth(nth);
const choice = (page: Page, name: string) => page.getByRole('group', { name: 'Layout' }).getByRole('button', { name, exact: true }); // prettier-ignore
const undo = (page: Page) => page.locator('#undo');
const panes = async (page: Page) => {
  const { layers, frame } = await project(page);
  return layers.flatMap(({ items }) => items.map((one) => one.panes?.[frame]));
};
async function begin(page: Page, frame: FrameId = 'wide') {
  await page.setViewportSize({ width: 1280, height: 800 });
  const [a, b] = (await open(page, ...COLOURS.slice(0, 2).map(plain))) as [string, string];
  await lay(page, [item('n101', 0, 300, { kind: 'image', media: a })]);
  await page.evaluate((frame) => window.cutup.load({ ...window.cutup.project(), frame }), frame);
  await go(page, 60);
  await its(page).click();
  return [a, b] as const;
}
const spot = async (page: Page, x: number, y: number) => {
  const on = (await page.locator('#picture').boundingBox())!;
  return [on.x + x * on.width, on.y + y * on.height] as const;
};
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number]) {
  await page.mouse.move(...(await spot(page, ...from)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, ...to)), { steps: 4 });
  await page.mouse.up();
}
const at = async (page: Page, x: number, y: number) => colourAt(await preview(page, 60), x, y);

for (const [name, id, many] of [['Side by side', 'beside', 2], ['One over the other', 'over', 2], ['Small in the corner', 'corner', 2], ['Three', 'three', 3], ['Four', 'four', 4], ['Before and after', 'reveal', 2]] as const)
  test(`one press and a file lay two clips out: ${name}`, async ({ page }) => {
    await begin(page);
    await choice(page, name).click();
    await expect(choice(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#waiting div')).toHaveCount(many - 1);
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#waiting').getByRole('button').first().click();
    await (await chooser).setFiles({ name: 'next.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(plain('#e0c020')) });
    await expect(page.locator('#waiting div')).toHaveCount(many - 2);
    const [x, y] = id === 'reveal' ? [0.9, 0.5] : [LAYOUTS[id].places.wide[1]!.x + 0.06, LAYOUTS[id].places.wide[1]!.y + 0.06];
    await go(page, 200);
    const seen = await preview(page, 200);
    expect(near(colourAt(seen, x, y), RGB[3]!), colourAt(seen, x, y).join()).toBe(true);
    expect(near(colourAt(seen, 0.2, 0.2), RGB[0]!)).toBe(true);
    // The file is one step back, and the layout another.
    await undo(page).click();
    await expect(page.locator('#waiting div')).toHaveCount(many - 1);
    await undo(page).click();
    await expect(page.locator('#waiting')).toBeHidden();
    expect(await panes(page)).toEqual([undefined]);
  }); // prettier-ignore

test('the side between two is dragged for both, in the format on show alone, and is one step back', async ({
  page,
}) => {
  await begin(page);
  await choice(page, 'Side by side').click();
  await drag(page, [0.5, 0.3], [0.7, 0.3]);
  const [first, second] = await panes(page);
  expect([first!.wide, second!.x, second!.x + second!.wide]).toEqual([first!.wide, first!.wide, 1]);
  expect(first!.wide).toBeCloseTo(0.7, 1);
  const { layers } = await project(page);
  expect(layers[0]!.items[0]!.panes!.square.wide).toBe(0.5);
  await expect(page.getByRole('group', { name: 'Layout' }).locator('[aria-pressed="true"]')).toHaveCount(0);
  await undo(page).click();
  expect((await panes(page))[0]!.wide).toBe(0.5);
  // It is caught by a third.
  await drag(page, [0.5, 0.3], [0.336, 0.3]);
  expect((await panes(page))[0]!.wide).toBeCloseTo(1 / 3, 6);
});

test('the small one is moved and made larger, and its clip is moved inside it', async ({ page }) => {
  await begin(page);
  await choice(page, 'Small in the corner').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add the next clip' }).click();
  await (await chooser).setFiles({ name: 'next.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(plain('#e0c020')) }); // prettier-ignore
  await expect(page.locator('#waiting')).toBeHidden();
  const where = async () => (await panes(page))[1]!;
  const was = await where();
  // Pressed on the picture it is what is chosen, and is dragged from there at once.
  await drag(page, [0.85, 0.15], [0.45, 0.55]);
  expect((await where()).x).toBeCloseTo(was.x - 0.4, 1);
  expect((await where()).y).toBeCloseTo(was.y + 0.4, 1);
  const moved = await where();
  await drag(page, [moved.x + moved.wide, moved.y + 0.03], [moved.x + moved.wide + 0.1, moved.y + 0.03]);
  expect((await where()).wide).toBeGreaterThan(was.wide + 0.05);
  // By the keyboard too.
  const box = page.getByRole('button', { name: /^The part of the picture/ });
  await box.focus();
  await page.keyboard.press('ArrowDown');
  expect((await where()).y).toBeCloseTo(moved.y + 0.01, 5);
  const place = async () => (await project(page)).layers.flatMap(({ items }) => items)[1]!.place;
  expect(await place()).toMatchObject({ x: 0.5, y: 0.5 });
  const { x, y, wide, high } = await where();
  await page.getByRole('button', { name: 'Move the clip inside its part' }).click();
  await drag(page, [x + wide / 2, y + high / 2], [x + wide / 2, y + high * 0.75]);
  // By a part of its own part, and not of the frame.
  expect((await place()).y).toBeCloseTo(0.75, 1);
  expect(await where()).toEqual({ x, y, wide, high });
  expect(near(await at(page, x + wide / 2, y + high * 1.1), RGB[0]!)).toBe(true);
});

test('its sides are numbers in the settings, and None waits until one clip is left', async ({ page }) => {
  await begin(page);
  await choice(page, 'Side by side').click();
  await further(page, async () => {
    const right = page.getByRole('group', { name: 'Its part of the picture' }).getByRole('spinbutton', { name: 'Right side' }); // prettier-ignore
    await right.fill('60');
    await right.press('Enter');
  });
  expect((await panes(page)).map((one) => one!.x)).toEqual([0, 0.6]);
  const [, other] = (await project(page)).media;
  await page.evaluate((media) => {
    const { editor } = window.cutup;
    const place = editor.project.layers[1]!.items[0]!.id;
    editor.load({ ...editor.project, layers: editor.project.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === place ? { ...one, what: { kind: 'image' as const, media } } : one)) })) }); // prettier-ignore
  }, other!.id);
  await its(page).click();
  await choice(page, 'One clip').click();
  await expect(page.getByText('There are 2 clips in this layout. Delete one of them first.')).toBeVisible();
  expect((await panes(page)).filter(Boolean)).toHaveLength(2);
});

test('one that is dragged or trimmed on the timeline takes the other along, but not with Alt held', async ({
  page,
}) => {
  await begin(page);
  await choice(page, 'Side by side').click();
  const spans = async () =>
    (await project(page)).layers.flatMap(({ items }) => items.map(({ at, lasts }) => [at, lasts]));
  const drag = async (from: number, by: number) => {
    const on = (await its(page, 1).boundingBox())!;
    const y = on.y + on.height / 2;
    await page.mouse.move(on.x + (from < 0 ? on.width + from : from), y);
    await page.mouse.down();
    await page.mouse.move(on.x + (from < 0 ? on.width + from : from) + by, y, { steps: 5 });
    await page.mouse.up();
  };
  await expect(page.locator('#timeline .item')).toHaveCount(2);
  const [was] = await spans();
  await drag(60, 90);
  let [a, b] = await spans();
  expect(a).toEqual(b);
  expect(a![0]).toBeGreaterThan(was![0]!);
  await undo(page).click();
  expect(await spans()).toEqual([was, was]);
  await drag(-3, -90);
  [a, b] = await spans();
  expect(a).toEqual(b);
  expect(a![1]).toBeLessThan(was![1]!);
  await undo(page).click();
  await page.keyboard.down('Alt');
  await drag(60, 90);
  await page.keyboard.up('Alt');
  [a, b] = await spans();
  expect(a).not.toEqual(b);
});
