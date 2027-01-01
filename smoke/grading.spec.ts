/** The colours of a video: what the grading shader makes of them, a look over all of it, and clips that are evened out. */
import { evenable, GRADE, gradeBy, NEUTRAL } from '../src/core/grading';
import { curveAt } from '../src/draw/curve';
import { apart, chooser, colourAt, expect, go, item, lay, LEAVES, open, project, see, settings, shown, svg, test, video } from './app'; // prettier-ignore
import type { Page } from '@playwright/test';

const image = (media: string) => ({ kind: 'image', media }) as const;
/** Bars from black to white. */
const GREYS = svg(Array.from({ length: 16 }, (_, i) => `<rect x="${i * 20}" width="20" height="180" fill="rgb(${i * 17},${i * 17},${i * 17})"/>`).join('')); // prettier-ignore
const on = (media: string, settings: Record<string, number>) => [
  { layer: 'a', one: shown('n1', image(media), { effects: [{ id: GRADE, settings: { ...NEUTRAL, ...settings }, strength: 1 }] }) }, // prettier-ignore
];
const seenAt = (page: Page, frame: number, ...places: [number, number][]) =>
  page.evaluate(async ([frame, places]) => {
    await window.cutup.go(frame);
    const { data, width, height } = await window.cutup.pixels();
    return places.map(([x, y]) => [...data.slice((Math.floor(y * height) * width + Math.floor(x * width)) * 4)].slice(0, 3)); // prettier-ignore
  }, [frame, places] as const); // prettier-ignore
const wheel = (page: Page, name: string) => settings(page).getByRole('slider', { name, exact: true });

test('grading does nothing where nothing is set, and each part of it does what it says', async ({ page }) => {
  const [greys, leaves] = (await open(page, GREYS, LEAVES)) as [string, string];
  const curve = [0.1, -0.1, 0.08, -0.05];
  const [plain, same, lighter, warm, bent, dark, mid, light] = await see(
    page,
    [{ layer: 'a', one: shown('n1', image(leaves)) }],
    on(leaves, {}),
    on(greys, { exposure: 1 }),
    on(greys, { warmth: 0.5 }),
    on(greys, { curve_black: curve[0]!, curve_dark: curve[1]!, curve_light: curve[2]!, curve_white: curve[3]! }),
    ...['shadows', 'midtones', 'highlights'].map((part) => on(greys, { [`${part}_x`]: 1 })),
  );
  expect(apart(plain!, same!).most).toBeLessThanOrEqual(1);
  const bar = (i: number) => (i + 0.5) / 16;
  const near = (got: number, want: number) => expect(Math.abs(got - want), `${got} for ${want}`).toBeLessThanOrEqual(2);
  for (let i = 0; i < 16; i++) {
    // Twice the light, held under white: 2x / (1 + x), as light and not as it is written.
    const x = (i / 15) ** 2.2;
    near(colourAt(lighter!, bar(i), 0.5)[1]!, 255 * ((2 * x) / (1 + x)) ** (1 / 2.2));
    near(colourAt(bent!, bar(i), 0.5)[0]!, 255 * Math.max(0, Math.min(1, curveAt(curve, i / 15))));
  }
  const [r, g, b] = colourAt(warm!, bar(8), 0.5) as [number, number, number];
  expect(r > g && g > b).toBe(true);
  // Each wheel is strongest in its own part. Red, by how much more of it there is than of green.
  const red = (seen: typeof dark, i: number) => { const [r, g] = colourAt(seen!, bar(i), 0.5); return r! - g!; }; // prettier-ignore
  expect(red(dark, 2)).toBeGreaterThan(red(dark, 12) + 20);
  expect(red(mid, 7)).toBeGreaterThan(Math.max(red(mid, 1), red(mid, 14)) + 20);
  expect(red(light, 12)).toBeGreaterThan(red(light, 3) + 20);
});

test('a look goes over all of a video but its cards, is set by hand, and is undone', async ({ page }) => {
  const [greys] = (await open(page, GREYS)) as [string];
  const card = { kind: 'title', text: 'Hello', style: 'title' } as const;
  await lay(page, [item('n10', 0, 60, image(greys)), item('n11', 60, 60, card)]);
  const [[before], [paper]] = [await seenAt(page, 5, [0.53, 0.5]), await seenAt(page, 90, [0.01, 0.01])];
  await page.locator('#timeline .item').first().click();
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('button', { name: 'Add an effect' }).click();
  await page.getByRole('button', { name: 'Look of the whole video' }).click();
  await chooser(page, 'Look of the whole video').selectOption('Golden hour');
  expect((await project(page)).grade).toEqual(gradeBy('golden'));
  const [golden] = await seenAt(page, 5, [0.53, 0.5]);
  expect(golden![0]! - golden![2]!).toBeGreaterThan(before![0]! - before![2]! + 30);
  expect(await seenAt(page, 90, [0.01, 0.01])).toEqual([paper]);
  await settings(page).getByRole('spinbutton', { name: 'How strong' }).fill('0');
  await settings(page).getByRole('spinbutton', { name: 'How strong' }).press('Enter');
  expect(await seenAt(page, 5, [0.53, 0.5])).toEqual([before]);
  await page.getByRole('button', { name: 'Undo' }).click();

  // By the wheel, with the mouse and by the keyboard, it is one of one's own.
  await settings(page).getByText('Set it yourself').click();
  await wheel(page, 'Shadows').scrollIntoViewIfNeeded();
  const box = (await wheel(page, 'Shadows').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  const near = async () => { const { shadows_x, shadows_y } = (await project(page)).grade!.settings; return [shadows_x, shadows_y]; }; // prettier-ignore
  const [x, y] = await near();
  expect(Math.abs(x! + 0.5)).toBeLessThan(0.03);
  expect(Math.abs(y!)).toBeLessThan(0.03);
  await expect(wheel(page, 'Shadows')).toHaveAttribute('aria-valuetext', /% towards cyan$/);
  expect(await chooser(page, 'Look of the whole video').locator('option:checked').textContent()).toBe('Your own');
  await wheel(page, 'Shadows').press('Shift+ArrowUp');
  expect((await near())[1]! - y!).toBeCloseTo(0.1, 2);
  await settings(page).getByRole('button', { name: 'Reset shadows' }).click();
  expect(await near()).toEqual([0, 0]);
  await expect(settings(page).getByRole('button', { name: 'Reset shadows' })).toBeHidden();
  // Golden hour has it at 0.03 already.
  const black = wheel(page, 'Curve: black');
  await black.press('ArrowUp');
  await black.press('ArrowUp');
  expect((await project(page)).grade!.settings.curve_black).toBeCloseTo(0.07, 5);
  const at = (await black.locator('circle').last().boundingBox())!;
  const whole = (await settings(page).locator('.curve').boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2 - whole.height, { steps: 3 });
  await page.mouse.up();
  expect((await project(page)).grade!.settings.curve_black).toBe(0.3);
  // The whole of that drag is one step back, and then each press before it.
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await project(page)).grade!.settings.curve_black).toBeCloseTo(0.07, 5);
  await chooser(page, 'Look of the whole video').selectOption('None');
  expect(await seenAt(page, 5, [0.53, 0.5])).toEqual([before]);
});

test('a clip that was filmed darker and warmer is evened out with another, and one of a screen is left alone', async ({
  page,
}) => {
  const [day, dusk] = (await open(page, 'day.mp4', 'dusk.mp4')) as [string, string];
  await lay(page, [item('n10', 0, 30, video(day)), item('n11', 30, 30, video(dusk))]);
  // A grey in the middle of each, and one that is lighter.
  const places: [number, number][] = [[0.5, 0.5], [0.2, 0.15]]; // prettier-ignore
  const both = async () => [await seenAt(page, 10, ...places), await seenAt(page, 40, ...places)] as const;
  const off = ([a, b]: Awaited<ReturnType<typeof both>>) => Math.max(...a.flatMap((one, i) => one.map((value, j) => Math.abs(value - b[i]![j]!)))); // prettier-ignore
  const before = await both();
  expect(off(before)).toBeGreaterThan(35);
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('button', { name: 'Even out the clips' }).click();
  await expect.poll(async () => evenable(await project(page)).every(({ tone }) => tone)).toBe(true);
  await expect(page.getByRole('button', { name: 'Even out the clips' })).toBeHidden();
  const after = await both();
  // The grey in the middle is as good as the same, and the lighter one, on which the light fell otherwise, far nearer.
  expect(off([[after[0][0]!], [after[1][0]!]])).toBeLessThan(6);
  expect(off(after)).toBeLessThan(off(before) / 3);
  // To look like the first it is brought all of the way, and the first is as it was.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await chooser(page, 'Even out the clips').selectOption('To look like day.mp4');
  const like = await both();
  expect(like[0]).toEqual(before[0]);
  expect(off(like)).toBeLessThan(off(before) / 3);
  // What was measured is no step, so undoing goes right back.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Undo' }).click();
  expect((await project(page)).evened).toBeUndefined();
  expect(await both()).toEqual(before);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect.poll(async () => evenable(await project(page)).every(({ tone }) => tone)).toBe(true);
  expect(off(await both())).toBeLessThan(off(before) / 3);
  expect(await page.getByRole('button', { name: 'Redo' }).isEnabled()).toBe(true);

  // One that comes later is measured as it comes, and named where it is another kind of picture.
  const [screen] = (await open(page, 'screen.mp4')) as [string];
  await page.evaluate(async (media) => {
    const its = window.cutup.project();
    const [layer] = its.layers;
    const more = { ...layer!.items[0]!, id: 'n12', at: 60, what: { kind: 'video', media, from: 0, speed: 100 } };
    await window.cutup.load({ ...its, layers: [{ ...layer!, items: [...layer!.items, more] }] });
  }, screen);
  await expect(settings(page).getByText('“screen.mp4” is too unlike the others, and is left as it was filmed.')).toBeVisible(); // prettier-ignore
  await go(page, 70);
});

test('one clip keeps its own colours', async ({ page }) => {
  const [greys] = (await open(page, GREYS)) as [string];
  await lay(page, [item('n10', 0, 60, image(greys)), item('n11', 60, 60, image(greys))]);
  const before = await seenAt(page, 5, [0.53, 0.5]);
  await page.evaluate(() => window.cutup.editor.choose({ kind: 'item', id: 'n10' }));
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('button', { name: 'More settings', exact: true }).click();
  await settings(page).getByLabel('Keep its own colours').check();
  await chooser(page, 'Look of the whole video').selectOption('Night');
  expect(await seenAt(page, 5, [0.53, 0.5])).toEqual(before);
  expect(await seenAt(page, 70, [0.53, 0.5])).not.toEqual(before);
});

test('a pack says how its videos look, in the page it is made on', async ({ page }) => {
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'New pack' }).click();
  const maker = page.locator('#making');
  await maker.getByLabel('Look of the video').selectOption('Faded');
  await maker.getByRole('spinbutton', { name: 'How strong' }).fill('60');
  await maker.getByRole('spinbutton', { name: 'How strong' }).press('Enter');
  await maker.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.getByRole('button', { name: /^Put My pack on|^Use/ }).first().click(); // prettier-ignore
  await expect.poll(async () => (await project(page)).pack?.grade).toEqual(gradeBy('faded', 0.6));
});
