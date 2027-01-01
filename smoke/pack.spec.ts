/** Packs: opened, worn, changed and let go of by the controls that people have, and there again in another browser. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Packed } from '../src/core/pack';
import type { Media } from '../src/core/project';
import { writePackFile } from '../src/page/bundle';
import { BRICKS, expect, LEAVES, project, test } from './app';

const file = (id: string, kind: Media['kind'], name: string, lasts = 0): Media => ({ id, kind, name, lasts, width: 160, height: 96, heard: false }); // prettier-ignore
const FILES: Record<string, Blob> = {
  n1: new Blob([readFileSync('smoke/fonts/blocks.ttf')], { type: 'font/ttf' }),
  n2: new Blob([LEAVES], { type: 'image/svg+xml' }),
  n3: new Blob([BRICKS], { type: 'image/svg+xml' }),
  n4: new Blob([readFileSync('smoke/clips/thirty.mp4')], { type: 'video/mp4' }),
};
const PACK: Packed = {
  from: { id: 'guide', name: 'Field guide', made: 1, files: {} },
  colours: { paper: '#f3f3f2', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
  fonts: { heading: 'n1' },
  always: { series: 'The guide' },
  cards: { title: { text: 'What is it' }, credits: { text: 'Read it', picture: 'n2' } },
  transitions: [
    { id: 'WhipPan', settings: { blur: 0.3 } },
    { id: 'Fade', settings: {} },
  ],
  effects: [{ id: 'Duotone', settings: { odd: 0.3 } }],
  media: [file('n1', 'font', 'blocks.ttf'), file('n2', 'image', 'leaves.svg'), file('n3', 'image', 'bricks.svg'), file('n4', 'video', 'sting.mp4', 9000)], // prettier-ignore
};
const packed = async (more: Partial<Packed> = {}, without: string[] = []) => ({
  name: 'guide.cutuppack',
  mimeType: '',
  buffer: Buffer.from(
    await (
      await writePackFile({ ...PACK, ...more }, (id) => (without.includes(id) ? undefined : FILES[id]))
    ).arrayBuffer(),
  ),
});
const add = (page: Page, one: { name: string; mimeType: string; buffer: Buffer }) => page.getByLabel('Add files').setInputFiles(one); // prettier-ignore
const status = (page: Page) => page.locator('#status');
const worn = (page: Page) => page.locator('#worn');
const cards = (page: Page) => page.locator('#cards').getByRole('button');
const kept = (page: Page) => page.evaluate(() => window.cutup.keeping.flush());
const again = async (page: Page) => {
  await kept(page);
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
};
/** Opens it, and waits until it is on, as whoever presses Title sooner has the usual title. */
const wear = async (page: Page) => {
  await add(page, await packed());
  await expect(worn(page)).toHaveText('Field guide is on. Only what is in it is on show.');
};
const picture = (page: Page) => page.evaluate(() => window.cutup.go(0).then(() => window.cutup.pixels()).then(({ data }) => data.reduce((sum, one, i) => (sum * 31 + one * (i % 7)) % 1e9, 0))); // prettier-ignore

test('a pack is opened, has only what is in it on show, and is one step back', async ({ page }) => {
  await expect(worn(page)).toHaveText('No pack, so all there is is on show.');
  await expect(cards(page)).toHaveText(['Title', 'Credits', 'Name strip', 'Rolling credits', 'Running line']);
  await page.locator('#wearing').click();
  await page
    .getByRole('dialog', { name: 'Packs' })
    .getByLabel('Open a pack file')
    .setInputFiles(await packed());
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(status(page)).toHaveText('Field guide is on.');
  await expect(worn(page)).toHaveText('Field guide is on. Only what is in it is on show.');
  await expect(cards(page).filter({ visible: true })).toHaveText([
    'Title',
    'Credits',
    'Rolling credits',
    'Running line',
  ]);
  await expect(page.locator('#clips button')).toHaveText(['leaves', 'bricks', 'sting.mp4, 3.0 s']);
  // Its font is no clip, and is not among the files either.
  await expect(page.locator('#bin li')).toHaveCount(0);

  await cards(page)
    .filter({ hasText: /^Credits$/ })
    .click();
  const { layers, pack, media } = await project(page);
  expect(layers[1]!.items[0]!.what).toEqual({ kind: 'title', text: 'Read it', style: 'credits', picture: pack!.from!.files.n2 }); // prettier-ignore
  expect(media.map(({ name }) => name)).toEqual(['blocks.ttf', 'leaves.svg']);
  await page.getByRole('tab', { name: 'Transitions' }).click();
  await expect(page.locator('#picks button').filter({ visible: true })).toHaveText(['Fade', 'Whip pan']);

  await page.getByRole('tab', { name: 'Effects' }).click();
  const effects = page.locator('#effects button').filter({ visible: true });
  await expect(effects).toHaveText(['Duotone']);
  await effects.click();
  expect((await project(page)).layers[1]!.items[0]!.effects).toEqual([
    { id: 'Duotone', settings: { odd: 0.3 }, strength: 1 },
  ]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('tab', { name: 'Files' }).click();
  await expect(worn(page)).toHaveText('No pack, so all there is is on show.');
  expect((await project(page)).media).toEqual([]);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(worn(page)).toHaveText(/^Field guide is on/);
});

test('its clips go on the timeline, become each other by its transition, and are pictures for its cards', async ({
  page,
}) => {
  // prettier-ignore
  await wear(page);
  await page.getByRole('button', { name: 'Add bricks.svg to the timeline' }).click();
  await expect(page.locator('#time')).toContainText('of 0:04.00');
  await page.getByRole('button', { name: 'Add sting.mp4 to the timeline' }).click();
  await expect(page.locator('#time')).toContainText('of 0:06.00');
  const items = (await project(page)).layers[1]!.items;
  expect(items.map(({ what }) => what.kind)).toEqual(['image', 'video']);
  expect(items[1]!.transition).toEqual({ id: 'WhipPan', settings: { blur: 0.3 } });
  // The same once more is the same file.
  await page.getByRole('button', { name: 'Add bricks.svg to the timeline' }).click();
  await expect.poll(async () => (await project(page)).layers[1]!.items.length).toBe(3);
  expect((await project(page)).media).toHaveLength(4);

  await cards(page).filter({ hasText: 'Title' }).click();
  const choice = page.getByRole('combobox', { name: 'Picture' });
  await choice.selectOption('leaves.svg');
  await expect.poll(async () => (await project(page)).layers[1]!.items[0]!.what).toMatchObject({ text: 'What is it', picture: expect.stringMatching(/^n\d+$/) }); // prettier-ignore
});

test('a picture that only the pack has is brought for a card', async ({ page }) => {
  await wear(page);
  await cards(page).filter({ hasText: 'Title' }).click();
  const before = await picture(page);
  await page.getByRole('combobox', { name: 'Picture' }).selectOption('bricks.svg');
  await expect.poll(async () => (await project(page)).media.length).toBe(3);
  await expect(page.getByRole('combobox', { name: 'Picture' }).locator('option:checked')).toHaveText('bricks.svg');
  expect(await picture(page)).not.toBe(before);
});

test('it is there once the page is loaded again, its files with it, though no project had them', async ({ page }) => {
  await wear(page);
  await cards(page).filter({ hasText: 'Title' }).click();
  const before = await picture(page);
  // Twice, as files that nothing names are let go of as the page comes back.
  await again(page);
  await again(page);
  await expect(worn(page)).toHaveText('Field guide is on. Only what is in it is on show.');
  expect(await picture(page)).toBe(before);
  await page.getByRole('button', { name: 'Add sting.mp4 to the timeline' }).click();
  await expect.poll(async () => (await project(page)).layers[1]!.items.length).toBe(2);
  // Nor do they go with a project that had them.
  await page.getByRole('button', { name: 'Projects' }).click();
  const projects = page.getByRole('dialog', { name: 'Projects' });
  await kept(page);
  await projects.getByRole('button', { name: /^Delete/ }).click();
  await Promise.all([page.waitForEvent('load'), projects.getByRole('button', { name: /for good$/ }).click()]);
  await page.waitForFunction(() => 'cutup' in window);
  // What comes next begins with it.
  await expect(worn(page)).toHaveText('Field guide is on. Only what is in it is on show.');
  await cards(page).filter({ hasText: 'Title' }).click();
  expect(await picture(page)).toBe(before);
});

test('one that has changed changes nothing until Update is pressed, which is one step back', async ({ page }) => {
  await wear(page);
  await cards(page).filter({ hasText: 'Title' }).click();
  const before = await picture(page);
  // It is changed from another project, with this one as it is.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Your name').blur();
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: /^Keep the words/ }).click();
  await expect(page.locator('#packs-said')).toHaveText(/has the words, colours, fonts and plan of this project now/);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  const update = page.getByRole('button', { name: 'Update to what the pack is now' });
  await expect(update).toBeHidden();
  const [mine] = [await project(page)];
  expect(mine.pack!.from!.made).toBe(2);
  await page.evaluate((pack) => window.cutup.load({ ...window.cutup.project(), pack }), { ...mine.pack!, always: { series: 'The guide' }, from: { ...mine.pack!.from!, made: 1 } }); // prettier-ignore
  await expect(update).toBeVisible();
  await page.getByRole('button', { name: 'Back to editing' }).click();
  expect(await picture(page)).toBe(before);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await update.click();
  await expect(update).toBeHidden();
  await page.getByRole('button', { name: 'Back to editing' }).click();
  expect((await project(page)).pack!.always).toEqual({ series: 'The guide', name: 'Ada' });
  expect(await picture(page)).not.toBe(before);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await picture(page)).toBe(before);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(update).toBeVisible();
  await page.getByRole('button', { name: 'Back to editing' }).click();
  // The file it came as is older than what is kept by now, which is what is used.
  await page.getByRole('tab', { name: 'Files' }).click();
  await add(page, await packed());
  await expect(status(page)).toHaveText(
    'Field guide is on. The one kept here is newer than that file, so it was used.',
  );
  expect((await project(page)).pack!.from!.made).toBe(2);
});

test('exported and opened in a fresh browser it gives the same cards', async ({ page, browser }) => {
  await wear(page);
  await cards(page)
    .filter({ hasText: /^Credits$/ })
    .click();
  const before = await picture(page);
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.locator('#wearing').click();
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Field guide' }).click();
  const down = await coming;
  expect(down.suggestedFilename()).toBe('Field guide.cutuppack');
  const buffer = readFileSync(await down.path());
  const other = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  // Not by the address of the project, which is not there.
  await other.goto(new URL('/', page.url()).href);
  await other.waitForFunction(() => 'cutup' in window);
  await add(other, { name: 'x.cutuppack', mimeType: '', buffer });
  await expect(worn(other)).toHaveText(/^Field guide is on/);
  await cards(other)
    .filter({ hasText: /^Credits$/ })
    .click();
  expect(await picture(other)).toBe(before);
  await expect(other.locator('#clips button')).toHaveCount(3);
  await other.context().close();
});

test('one that is damaged, newer or short of something is named, and what there is of it opens', async ({ page }) => {
  await add(page, { name: 'odd.cutuppack', mimeType: '', buffer: Buffer.from('no') });
  await expect(status(page)).toHaveText('It is not a Cutup pack, or part of it is missing.');
  const newer = await packed();
  newer.buffer = Buffer.from(newer.buffer.toString('latin1').replace('"version":1', '"version":2'), 'latin1');
  await add(page, newer);
  await expect(status(page)).toHaveText('It is not a Cutup pack, or it is damaged.');
  expect((await project(page)).pack).toBeUndefined();
  await add(page, await packed({ transitions: [{ id: 'Unheard', settings: {} }, { id: 'Fade', settings: {} }] }, ['n1'])); // prettier-ignore
  await expect(status(page)).toHaveText('Field guide is on. blocks.ttf is not in it. Unheard is not known here.');
});

test('what is said of a pack stays there as the files that came with it are opened after it', async ({ page }) => {
  // The picture takes until it is let go on.
  await page.evaluate(() => {
    const waits = new Promise<void>((done) => Object.assign(window, { goOn: done }));
    const its = HTMLImageElement.prototype as unknown as { decode: (this: void) => Promise<void> };
    its.decode = new Proxy(its.decode, {
      apply: (decode, image) => waits.then(() => Reflect.apply(decode, image, []) as Promise<void>),
    });
  });
  const bricks = { name: 'mine.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(BRICKS) };
  await page.getByLabel('Add files').setInputFiles([await packed(), bricks]);
  await expect(status(page)).toHaveText('Field guide is on.');
  await page.evaluate(() => (window as unknown as { goOn: () => void }).goOn());
  await expect.poll(async () => (await project(page)).media.map(({ name }) => name)).toContain('mine.svg');
  await expect(page.locator('.item')).toHaveCount(1);
  await expect(status(page)).toHaveText('Field guide is on.');
});

test('what is shown again meanwhile takes neither the keyboard from a button nor a question away', async ({ page }) => {
  await wear(page);
  await page.locator('#wearing').click();
  const dialog = page.getByRole('dialog', { name: 'Packs' });
  // All of the page is shown again with each change, and also as a picture comes that was being made.
  const change = () => page.evaluate(() => void window.cutup.editor.edit((project) => ({ ...project })));
  const exports = dialog.getByRole('button', { name: 'Export Field guide' });
  await exports.focus();
  await change();
  await expect(exports).toBeFocused();
  await dialog.getByRole('button', { name: 'Delete Field guide' }).click();
  await change();
  await expect(dialog.getByRole('button', { name: 'Keep Field guide' })).toBeFocused();
  // Opened again, nothing is asked any more.
  await page.locator('#packs-close').click();
  await page.locator('#wearing').click();
  await expect(dialog.getByRole('button', { name: 'Delete Field guide', exact: true })).toBeVisible();
  // What is so no longer is shown, and the other way round.
  await dialog.getByRole('button', { name: 'Take off Field guide' }).click();
  await expect(dialog.getByRole('button', { name: 'Use Field guide' })).toBeVisible();
});

test('it is taken off, and deleted for good, with videos made by it as they were', async ({ page }) => {
  await wear(page);
  await cards(page).filter({ hasText: 'Title' }).click();
  const before = await picture(page);
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.locator('#wearing').click();
  const dialog = page.getByRole('dialog', { name: 'Packs' });
  await dialog.getByRole('button', { name: 'Delete Field guide' }).click();
  await dialog.getByRole('button', { name: 'Delete Field guide for good' }).click();
  await expect(dialog.locator('li')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(worn(page)).toHaveText(/is not kept in this browser/);
  await again(page);
  await again(page);
  await expect(worn(page)).toHaveText(/is not kept in this browser/);
  expect(await picture(page)).toBe(before);
  await wear(page);
  await expect(worn(page)).toHaveText('Field guide is on. Only what is in it is on show.');
  await page.locator('#wearing').click();
  await dialog.getByRole('button', { name: 'Take off Field guide' }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(cards(page).filter({ visible: true })).toHaveCount(5);
  expect(await picture(page)).toBe(before);
});
