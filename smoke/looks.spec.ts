/** The looks that come with Cutup: put on by whoever has nothing yet, and from then on packs as all others are. */
import type { Page } from '@playwright/test';
import { apart, expect, preview, project, test } from './app';

const start = (page: Page) => page.locator('#start');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Packs' });
const looks = (page: Page) => dialog(page).getByRole('region', { name: 'Ready-made looks' }).getByRole('button');
/** All there are, in the order they are offered. */
const NAMES = ['Playbill', 'Blueprint', 'Margin', 'Front page', 'Receipt', 'Departures', 'Comic', 'Whiteboard', 'Silent film', 'Groove', 'Gallery', 'Terminal', 'Neon', 'Case file', 'Playground', 'Keynote']; // prettier-ignore
const called = (names: readonly string[]) => names.map((name) => new RegExp(`^${name}`));
const worn = (page: Page) => page.locator('#worn');
/** How many colours there are in the picture of each, of which there is one where nothing is drawn. */
const drawn = (page: Page) => page.locator('#looks canvas').evaluateAll((all) => all.map((one) => {
  const canvas = one as HTMLCanvasElement;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  return new Set(new Uint32Array(data.buffer)).size;
})); // prettier-ignore
/** What the title looks like. Letters drawn again on another page can be off by one of 255 in a dot or two, as Chrome rounds on a Mac. */
const titled = (page: Page) => preview(page, 20);
const ROUNDED = 2;
const again = async (page: Page) => {
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
};

for (const [width, height] of [
  [1280, 800],
  [375, 667],
  [320, 568],
] as const)
  // prettier-ignore
  test(`one is chosen before there is anything else, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page).getByRole('button', { name: 'Choose a look' }).click();
    await expect(looks(page)).toHaveText(called(NAMES));
    await expect.poll(async () => Math.min(...(await drawn(page)))).toBeGreaterThan(8);
    expect(await dialog(page).evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/looks-${width}.png` });
    await page.keyboard.press('Tab');
    await looks(page).nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeHidden();
    await expect(page.locator('#status')).toHaveText('Blueprint is on.');
    await expect(start(page).getByRole('button', { name: 'Choose a look' })).toHaveCount(0);
    await expect(start(page).getByRole('button', { name: 'Write a script' })).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/looks-on-${width}.png` });
  });

test('a new project that begins with the look of the last has its fonts after a reload, and has them back if they are gone', async ({
  page,
}) => {
  await page.locator('#wearing').click();
  await looks(page).filter({ hasText: 'Playbill' }).click();
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.getByRole('button', { name: 'Projects' }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'New project' }).click()]);
  await page.waitForFunction(() => 'cutup' in window);
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  const before = await titled(page);
  const copies = () => page.evaluate(() => Promise.all(window.cutup.project().media.map(async ({ id }) => !!(await window.cutup.keeping.copyOf(id))))); // prettier-ignore
  expect(await copies()).toEqual([true, true]);
  const same = async () => {
    await again(page);
    await expect(page.locator('#status')).not.toContainText('is not here');
    expect(await copies()).toEqual([true, true]);
    expect(apart(await titled(page), before).most).toBeLessThanOrEqual(ROUNDED);
  };
  await same();
  // One that was kept before this was put right names none of them.
  await page.evaluate(async () => {
    const { id } = window.cutup.keeping;
    await window.cutup.keeping.flush();
    window.cutup.keeping.stop();
    const database = await new Promise<IDBDatabase>((resolve) => {
      const asked = indexedDB.open('cutup');
      asked.onsuccess = () => resolve(asked.result);
    });
    const all = database.transaction('projects', 'readwrite').objectStore('projects');
    await new Promise<void>((resolve) => {
      const asked = all.get(id);
      asked.onsuccess = () => (all.put({ ...asked.result, files: {} }).onsuccess = () => resolve());
    });
    database.close();
  });
  await same();
  // And it was written down, and does not have to be found each time.
  await same();
});

test('a title is in it with its fonts, which are there after a reload, and what is typed goes along to another', async ({
  page,
}) => {
  await page.locator('#wearing').click();
  await looks(page).filter({ hasText: 'Playbill' }).click();
  await expect(worn(page)).toHaveText('Playbill is on. Only what is in it is on show.');
  expect((await project(page)).media.map(({ name }) => name)).toEqual(['Ultra.woff2', 'RobotoCondensed-Bold.woff2']);
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  const before = await titled(page);
  await again(page);
  await expect(worn(page)).toHaveText('Playbill is on. Only what is in it is on show.');
  expect(apart(await titled(page), before).most).toBeLessThanOrEqual(ROUNDED);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Your name').blur();
  await page.locator('#packs').click();
  await expect(looks(page).filter({ hasText: 'Playbill' })).toHaveAttribute('aria-pressed', 'true');
  await looks(page).filter({ hasText: 'Margin' }).click();
  await expect(worn(page)).toHaveText('Margin is on. Only what is in it is on show.');
  const { pack, media } = await project(page);
  expect(pack!.always).toEqual({ name: 'Ada' });
  expect(media.map(({ name }) => name)).toEqual(['RobotoSlab-SemiBold.woff2', 'RobotoCondensed-Bold.woff2']);
  await page.getByRole('button', { name: 'Back to editing' }).click();
  expect(apart(await titled(page), before).most).toBeGreaterThan(100);
  // Both are kept by now, each once.
  await page.locator('#wearing').click();
  await expect(dialog(page).locator('li .name')).toHaveText(['Playbill', 'Margin']);
});

test('one that is changed is changed on its picture too, and is as it came once it is deleted', async ({ page }) => {
  await page.locator('#wearing').click();
  await looks(page).filter({ hasText: 'Margin' }).click();
  await page.locator('#wearing').click();
  await expect.poll(async () => Math.min(...(await drawn(page)))).toBeGreaterThan(8);
  await dialog(page).getByRole('button', { name: 'Edit Margin' }).click();
  await page.getByLabel('Name of the pack').fill('Mine');
  await page.getByLabel('Name of the pack').blur();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(looks(page)).toHaveText(called(NAMES.map((name) => (name === 'Margin' ? 'Mine' : name))));
  await dialog(page).getByRole('button', { name: 'Delete Mine' }).click();
  await dialog(page).getByRole('button', { name: 'Delete Mine for good' }).click();
  await expect(looks(page)).toHaveText(called(NAMES));
});

test('an assistant finds them among the packs, and puts one on by its name', async ({ page }) => {
  const call = (name: string, input: unknown) => page.evaluate(async ([name, input]) => (await window.cutup.assistant()).call(name as string, input), [name, input]); // prettier-ignore
  const { packs } = (await call('choices', { of: 'packs' })) as unknown as { packs: { name: string }[] };
  expect(packs.map(({ name }) => name)).toEqual(NAMES);
  expect(await call('pack', { pack: 'Blueprint' })).toMatchObject({ done: 'Blueprint is on.' });
  expect((await project(page)).pack!.from!.id).toBe('ready-blueprint');
});

test('a picture comes with its title card and is there after a reload, and so does a card that no other look has', async ({
  page,
}) => {
  await page.locator('#wearing').click();
  await looks(page).filter({ hasText: 'Gallery' }).click();
  await expect(worn(page)).toHaveText('Gallery is on. Only what is in it is on show.');
  await page.locator('#cards').getByRole('button', { name: 'Title', exact: true }).click();
  /** How much of the frame is as blue as the sea in the painting. */
  const blue = () => page.evaluate(async () => {
    await window.cutup.go(20);
    const { data } = await window.cutup.pixels();
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 60 && data[i + 1]! < 100 && data[i + 2]! > 110) count++;
    return count / (data.length / 4);
  }); // prettier-ignore
  expect(await blue()).toBeGreaterThan(0.03);
  await again(page);
  expect(await blue()).toBeGreaterThan(0.03);
  const { media, layers } = await project(page);
  const titles = (from: typeof layers) => from.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'title' ? [what] : []))); // prettier-ignore
  const [title] = titles(layers);
  expect(media.find(({ id }) => id === title!.picture)).toMatchObject({ name: 'Painting.svg', kind: 'image' });
  // A card that is only in this look goes over the video like all others.
  await page.locator('#cards').getByRole('button', { name: 'Plaque', exact: true }).click();
  expect(titles((await project(page)).layers).map(({ style }) => style)).toEqual(
    expect.arrayContaining(['title', 'plaque']),
  );
});

test('once the page is ready it draws as large as it is shown, however late it is told of that', async ({ page }) => {
  const size = () => page.evaluate(() => window.cutup.pixels().then(({ width, height }) => [width, height]));
  await expect.poll(size).toEqual([420, 236]);
  await page.addInitScript(() => {
    // As on a busy machine, which draws the page for the first time only after all of it has begun.
    window.ResizeObserver = class extends ResizeObserver {
      constructor(tell: ResizeObserverCallback) {
        super((...all) => setTimeout(() => tell(...all), 3000));
      }
    };
  });
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect(await size()).toEqual([420, 236]);
});
