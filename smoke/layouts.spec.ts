/** Clips that are laid out in one picture: each is cut off at its part of the frame, and nothing is seen where two meet. */
import type { Page } from '@playwright/test';
import { LAYOUTS } from '../src/core/panes';
import { FRAMES, type FrameId, type Pane } from '../src/core/project';
import { colourAt, expect, lay, open, PLACE, see, shown, svg, test, type Drawn } from './app';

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
