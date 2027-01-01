/** What moves and changes as it plays, by the controls that somebody has for it. */
import type { Page } from '@playwright/test';
import { BRICKS, expect, further, go, item, lay, open, project, settings, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const RED = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#f00"/></svg>'; // prettier-ignore
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const press = (page: Page, name: string) => details(page).getByRole('button', { name, exact: true });
const box = (page: Page, name: string) => details(page).getByRole('spinbutton', { name, exact: true });
/** What is on the page of settings, which knows it also while it is out of sight. */
const far = (page: Page, name: string) =>
  settings(page)
    .locator('input[type=number]')
    .and(settings(page).getByLabel(name, { exact: true }));
const typeFar = (page: Page, name: string, value: string) =>
  further(page, async () => {
    await far(page, name).fill(value);
    await page.keyboard.press('Tab');
  });
const first = async (page: Page) => (await project(page)).layers.flatMap(({ items }) => items)[0]!;
const type = async (page: Page, name: string, value: string) => {
  await box(page, name).fill(value);
  await page.keyboard.press('Tab');
};
/** How red the picture is there, in parts of it. */
const redAt = (page: Page, x: number, y: number) =>
  page.evaluate(async ([x, y]) => {
    const { width, height, data } = await window.cutup.pixels();
    return data[(Math.floor(y! * height) * width + Math.floor(x! * width)) * 4]!;
  }, [x, y]); // prettier-ignore
async function put(page: Page, picture: string, place = { x: 0.5, y: 0.5, size: 1, turn: 0 }) {
  const [id] = (await open(page, picture)) as [string];
  await lay(page, [item('n101', 30, 90, { kind: 'image', media: id }, { place })]);
  await go(page, 30);
  await page.locator('.item').click();
}

test('a picture moves by one press, as far as is said, and shows nothing beside itself', async ({ page }) => {
  await put(page, RED);
  await expect(details(page).getByLabel('How far').first()).toBeHidden();
  await expect(details(page).getByRole('group', { name: 'Points of movement' })).toHaveCount(0);
  await press(page, 'Slow zoom in').click();
  await expect(press(page, 'Slow zoom in')).toHaveAttribute('aria-pressed', 'true');
  await go(page, 30);
  await expect(far(page, 'Size')).toHaveValue('100');
  await go(page, 75);
  await expect(far(page, 'Size')).toHaveValue('108');
  await type(page, 'How far', '40');
  await expect(far(page, 'Size')).toHaveValue('120');
  // Longer, it goes on zooming all through.
  await type(page, 'Length', '6');
  await expect(far(page, 'Size')).toHaveValue('110');
  for (const way of ['Left', 'Right', 'Up', 'Down']) {
    await press(page, way).click();
    for (const frame of [30, 209]) {
      await go(page, frame);
      for (const [x, y] of [
        [0.01, 0.02],
        [0.99, 0.98],
      ] as const)
        // prettier-ignore
        expect(await redAt(page, x, y), `${way} at ${frame}`).toBeGreaterThan(200);
    }
  }
  await press(page, 'None').click();
  expect((await first(page)).place).toEqual({ x: 0.5, y: 0.5, size: 1, turn: 0 });
});

test('what moves by points of its own is set for the moment the line is at, and is one step back', async ({ page }) => {
  await put(page, BRICKS, { x: 0.5, y: 0.5, size: 0.3, turn: 0 });
  await press(page, 'My own points').click();
  await expect(details(page).getByText('Go to another moment', { exact: false })).toBeVisible();
  await go(page, 90);
  // Dragged on the picture itself.
  const whole = (await page.locator('#handles').boundingBox())!;
  await page.mouse.move(whole.x + whole.width / 2, whole.y + whole.height / 2);
  await page.mouse.down();
  await page.mouse.move(whole.x + whole.width * 0.8, whole.y + whole.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(far(page, 'Across')).toHaveValue('80');
  await go(page, 60);
  await expect(far(page, 'Across')).toHaveValue('65');
  await typeFar(page, 'Opacity', '50');
  await expect(details(page).getByText('3 points.', { exact: false })).toBeVisible();
  await press(page, 'Previous point of movement').click();
  await expect(far(page, 'Across')).toHaveValue('50');
  await expect(far(page, 'Opacity')).toHaveValue('100');
  await expect(press(page, 'Previous point of movement')).toBeDisabled();
  // The keyboard stays where it was, though there is nowhere to go.
  await expect(press(page, 'Previous point of movement')).toBeFocused();
  await press(page, 'All at once').click();
  await go(page, 59);
  await expect(far(page, 'Across')).toHaveValue('50');
  await press(page, 'Next point of movement').click();
  await expect(far(page, 'Across')).toHaveValue('65');
  await press(page, 'Remove the point').click();
  await expect(press(page, 'Add a point')).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(press(page, 'Remove the point')).toBeVisible();
  // Past its end there is nothing to put one at.
  await go(page, 10);
  await expect(press(page, 'Add a point')).toBeDisabled();
});

test('an effect comes on by one press, and its settings go from point to point', async ({ page }) => {
  await put(page, BRICKS);
  await page.evaluate(() =>
    window.cutup.editor.edit((from) => ({
      ...from,
      layers: from.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, effects: [{ id: 'Bend', settings: {}, strength: 0.8 }] })) })), // prettier-ignore
    })),
  );
  const part = details(page).getByRole('group', { name: 'Bend' });
  const plain = (name: string) => part.getByRole('button', { name, exact: true });
  await plain('Comes on').click();
  await expect(part.getByRole('spinbutton', { name: 'Strength' })).toHaveValue('80');
  expect((await first(page)).effects[0]!.strength).toMatchObject([{ at: 0, value: 0 }, { at: 90, value: 0.8 }]); // prettier-ignore
  await plain('Stays the same').click();
  await go(page, 30);
  await plain('My own points').click();
  await go(page, 90);
  await part.getByRole('button', { name: 'Settings of Bend' }).click();
  const slider = settings(page).getByRole('group', { name: 'Bend' }).getByRole('spinbutton').last();
  const was = Number(await slider.inputValue());
  await slider.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  const now = Number(await slider.inputValue());
  expect(now).not.toBe(was);
  await go(page, 30);
  await expect(slider).toHaveValue(String(was));
  await go(page, 100);
  await expect(slider).toHaveValue(String(now));
});

test('the line is put somewhere on the ruler, and what is typed is for where it was', async ({ page }) => {
  await put(page, BRICKS);
  await press(page, 'My own points').click();
  const ruler = page.locator('#ruler');
  const { width } = (await page.locator('.item').boundingBox())!;
  const at = (frame: number) => ruler.click({ position: { x: ((frame + 0.5) * width) / 90, y: 8 } });
  await at(60);
  await expect(press(page, 'My own points')).toBeVisible();
  await further(page, async () => {
    await far(page, 'Across').click({ clickCount: 3 });
    await page.keyboard.type('80');
  });
  await at(107);
  await expect(ruler).toHaveAttribute('aria-valuenow', '107');
  expect((await first(page)).place.x).toMatchObject([{ at: 0, value: 0.5 }, { at: 30, value: 0.8 }]); // prettier-ignore
});

test('a point is moved, and the last one taken out, by the keyboard alone', async ({ page }) => {
  await put(page, BRICKS);
  await press(page, 'My own points').click();
  await go(page, 60);
  await typeFar(page, 'Across', '80');
  const when = box(page, 'Point is at');
  await expect(when).toHaveValue('2');
  await when.fill('3');
  await page.keyboard.press('Enter');
  expect((await first(page)).place.x).toMatchObject([{ at: 0 }, { at: 60, value: 0.8 }]);
  await expect(page.locator('#ruler')).toHaveAttribute('aria-valuenow', '90');
  await when.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect((await first(page)).place.x).toMatchObject([{ at: 0 }, { at: 62 }]);
  await expect(when).toBeFocused();
  await press(page, 'Remove the point').press('Enter');
  await press(page, 'Previous point of movement').press('Enter');
  await press(page, 'Remove the point').press('Enter');
  await expect(press(page, 'None')).toBeFocused();
  expect((await first(page)).place.x).toBe(0.5);
});
