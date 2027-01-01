/** One pack on many videos: chosen, put on and put back by the controls that people have, and as they are kept. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Packed } from '../src/core/pack';
import type { Media } from '../src/core/project';
import { writePackFile } from '../src/page/bundle';
import type { Kept } from '../src/page/kept';
import { BRICKS, expect, LEAVES, project, talk, test } from './app';

const file = (id: string, kind: Media['kind'], name: string): Media => ({ id, kind, name, lasts: 0, width: 160, height: 96, heard: false }); // prettier-ignore
const FILES: Record<string, Blob> = {
  n1: new Blob([readFileSync('smoke/fonts/blocks.ttf')], { type: 'font/ttf' }),
  n2: new Blob([LEAVES], { type: 'image/svg+xml' }),
};
const PACK: Packed = {
  from: { id: 'guide', name: 'Field guide', made: 1, files: {} },
  colours: { paper: '#f3f3f2', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
  fonts: { heading: 'n1' },
  always: { series: 'The guide' },
  cards: { title: { text: 'What is it' }, credits: { text: 'Read it', picture: 'n2' } },
  media: [file('n1', 'font', 'blocks.ttf'), file('n2', 'image', 'leaves.svg')],
};
const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const add = (page: Page, ...files: { name: string; mimeType: string; buffer: Buffer }[]) => page.getByLabel('Add files').setInputFiles(files); // prettier-ignore
/** Has it kept, and worn by what is open. */
async function bring(page: Page, more: Partial<Packed['from']> = {}, without: string[] = []): Promise<void> {
  const pack = { ...PACK, from: { ...PACK.from, ...more } };
  const written = await writePackFile(pack, (id) => (without.includes(id) ? undefined : FILES[id]));
  await add(page, { name: 'a.cutuppack', mimeType: '', buffer: Buffer.from(await written.arrayBuffer()) });
  await expect(page.locator('#worn')).toHaveText(`${pack.from.name} is on. Only what is in it is on show.`);
}
const ready = (page: Page) => page.waitForFunction(() => 'cutup' in window);
const flush = (page: Page) => page.evaluate(() => window.cutup.keeping.flush());
/** Closed for good and come back to, so that it is the first tab there is, which lets go of files that nobody names. */
const back = async (page: Page) => {
  await flush(page);
  const address = page.url();
  await page.goto('about:blank');
  await page.goto(address);
  await ready(page);
};
/** Projects of one picture each, by these names. The last of them is open. */
async function make(page: Page, ...names: string[]): Promise<void> {
  for (const [i, name] of names.entries()) {
    if (i) {
      await page.getByRole('button', { name: 'Projects' }).click();
      const load = page.waitForEvent('load');
      await page.getByRole('button', { name: 'New project' }).click();
      await load;
      await ready(page);
    }
    await add(page, picture('bricks.svg', BRICKS));
    await expect(page.locator('#bin li')).toHaveCount(1);
    await page.getByLabel('Name of the project').fill(name);
    // What it looks like is made in its own time, and would come in the middle of something else.
    await page.evaluate(() => window.cutup.keeping.flush());
  }
}
/** All that is kept, by its name, as it lies there. */
const kept = async (page: Page): Promise<Record<string, Kept>> => {
  const all = await page.evaluate(async () => {
    const asked = indexedDB.open('cutup');
    const database = await new Promise<IDBDatabase>((resolve) => (asked.onsuccess = () => resolve(asked.result)));
    const got = database.transaction('projects').objectStore('projects').getAll();
    await new Promise((resolve) => (got.onsuccess = resolve));
    database.close();
    return got.result as Kept[];
  });
  return Object.fromEntries(all.map((one) => [one.name, one]));
};
/** Writes one over, as nothing on the page would. */
const change = (page: Page, one: unknown) =>
  page.evaluate(async (one) => {
    const asked = indexedDB.open('cutup');
    const database = await new Promise<IDBDatabase>((resolve) => (asked.onsuccess = () => resolve(asked.result)));
    const work = database.transaction('projects', 'readwrite');
    work.objectStore('projects').put(one);
    await new Promise((resolve) => (work.oncomplete = resolve));
    database.close();
  }, one);
/** Which of the files that are named by one of these are there. */
const whole = (page: Page, { files, before }: Kept) =>
  page.evaluate(
    async (keys) => {
      const all = await (await navigator.storage.getDirectory()).getDirectoryHandle('files');
      const sizes = keys.map(({ key, size }) => all.getFileHandle(key).then((one) => one.getFile()).then((one) => one.size === size, () => false)); // prettier-ignore
      return (await Promise.all(sizes)).every(Boolean);
    },
    [...Object.values(files), ...Object.values(before?.files ?? {})],
  );

const dialog = (page: Page) => page.locator('#across');
const rows = (page: Page) => dialog(page).getByRole('listitem');
const row = (page: Page, title: string) => rows(page).filter({ has: page.getByRole('checkbox', { name: title, exact: true, includeHidden: true }) }); // prettier-ignore
const box = (page: Page, title: string) => dialog(page).getByRole('checkbox', { name: title, exact: true });
const press = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true }).click();
const said = (page: Page) => dialog(page).getByRole('status');
const spread = async (page: Page, name = 'Field guide') => {
  if (!(await page.locator('#packing').isVisible())) {
    await page.getByRole('tab', { name: 'Files' }).click();
    await page.locator('#wearing').click();
  }
  await page.getByRole('button', { name: `Put ${name} on many videos` }).click();
  await expect(page.getByRole('dialog', { name: `${name} on many videos` })).toBeVisible();
  await expect(rows(page)).not.toHaveCount(0);
};
const leave = async (page: Page) => {
  await press(page, 'Close');
  await page.locator('#packs-close').click();
};

test('one pack is put on three videos, one of them open, and each is put back, also after a reload', async ({
  page,
}) => {
  await make(page, 'One', 'Two', 'Three');
  await bring(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await flush(page);
  const before = await kept(page);
  await spread(page);
  // What is open comes first, and nothing is chosen that nobody asked for.
  await expect(rows(page).locator('.name')).toHaveText(['Three', 'Two', 'One']);
  await expect(row(page, 'Three')).toContainText('Open now. Gets this pack.');
  await expect(row(page, 'One')).toContainText('No pack');
  for (const name of ['One', 'Two', 'Three']) await expect(box(page, name)).not.toBeChecked();
  await expect(dialog(page).getByRole('button', { name: 'Put it on' })).toBeDisabled();
  await press(page, 'Choose all');
  await press(page, 'Put it on 3 videos');
  await expect(said(page)).toHaveText('Field guide is on 3 videos.');
  for (const name of ['One', 'Two', 'Three']) {
    await expect(row(page, name)).toContainText('Done. Has it as it is.');
    await expect(row(page, name).locator('.worn')).toContainText('Field guide');
    await expect(box(page, name)).toBeDisabled();
  }
  let now = await kept(page);
  for (const name of ['One', 'Two', 'Three']) {
    const { project, files, before: was, changed } = now[name]!;
    expect(project.pack!.from).toMatchObject({ id: 'guide', made: 1 });
    expect(project.media.map(({ name }) => name)).toEqual(['bricks.svg', 'blocks.ttf', 'leaves.svg']);
    expect(Object.keys(files)).toEqual(project.media.map(({ id }) => id));
    expect(was).toEqual({ project: before[name]!.project, files: before[name]!.files, changed: before[name]!.changed });
    expect(changed).toBeGreaterThan(before[name]!.changed);
  }
  // The files of the pack are the very same ones for all of them.
  const keys = ({ files }: Kept) => Object.values(files).map(({ key }) => key).slice(1); // prettier-ignore
  expect(keys(now.One!)).toEqual(keys(now.Two!));

  // The one that is open goes back by Undo as well.
  await leave(page);
  await expect(page.locator('#worn')).toHaveText(/^Field guide is on/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#worn')).toHaveText('No pack, so all there is is on show.');
  await page.getByRole('button', { name: 'Redo' }).click();
  await flush(page);

  // And all of them are put back by one page after another.
  await back(page);
  await back(page);
  for (const one of Object.values(await kept(page))) expect(await whole(page, one)).toBe(true);
  await spread(page);
  for (const name of ['Two', 'Three']) {
    await press(page, `Put back ${name}`);
    await expect(said(page)).toHaveText(`${name} is as it was before.`);
    await expect(row(page, name)).toContainText('Put back. Gets this pack.');
    await expect(row(page, name).getByRole('button')).toHaveCount(0);
    await expect(box(page, name)).toBeEnabled();
  }
  now = await kept(page);
  for (const name of ['Two', 'Three']) {
    // The picture it is listed with is made in its own time, and is no part of what it is.
    const is = { ...now[name]!, picture: undefined };
    expect(is).toEqual({ ...before[name]!, picture: undefined });
    expect(await whole(page, is)).toBe(true);
  }
  expect(now.One!.before).toBeDefined();
  expect((await project(page)).pack).toEqual(before.Three!.project.pack);
});

test('those that were just done are put back all at once, and only up to the next change', async ({ page }) => {
  await make(page, 'One', 'Two');
  await bring(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await flush(page);
  const before = await kept(page);
  await spread(page);
  await press(page, 'Choose all');
  await press(page, 'Put it on 2 videos');
  await expect(said(page)).toHaveText('Field guide is on 2 videos.');
  await press(page, 'Put them all back');
  await expect(said(page)).toHaveText('2 videos are as they were before.');
  await expect(dialog(page).getByRole('button', { name: 'Put them all back' })).toBeHidden();
  const now = await kept(page);
  for (const name of ['One', 'Two']) expect([now[name]!.project, now[name]!.changed, now[name]!.before]).toEqual([before[name]!.project, before[name]!.changed, undefined]); // prettier-ignore

  // Once more, and then something else is done to the one that is open.
  await press(page, 'Choose all');
  await press(page, 'Put it on 2 videos');
  await expect(said(page)).toHaveText('Field guide is on 2 videos.');
  await leave(page);
  await page.getByLabel('Shape of the video').selectOption('tall');
  await flush(page);
  await spread(page);
  await expect(row(page, 'One').getByRole('button', { name: 'Put back One' })).toBeVisible();
  await expect(row(page, 'Two').getByRole('button')).toHaveCount(0);
});

test('files that went with the pack before are there again as it is put back, though nothing else names them', async ({
  page,
}) => {
  await make(page, 'One');
  await bring(page, { id: 'old', name: 'Old look' });
  await flush(page);
  // It is gone about in as a copy as well, which is not open.
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Copy One' }).click();
  await expect(page.locator('#all li')).toHaveCount(2);
  await page.locator('#kept-close').click();
  const first = await kept(page);
  await bring(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  // The pack may have been kept before that, and then it was changed twice since.
  await flush(page);
  const before = await kept(page);
  for (const name of ['One', 'One copy'])
    expect([before[name]!.project, before[name]!.files]).toEqual([first[name]!.project, first[name]!.files]);
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'Delete Old look' }).click();
  await page.getByRole('button', { name: 'Delete Old look for good' }).click();
  await spread(page);
  await press(page, 'Choose all');
  await press(page, 'Put it on 2 videos');
  await expect(said(page)).toHaveText('Field guide is on 2 videos.');
  const now = await kept(page);
  for (const name of ['One', 'One copy']) {
    expect(now[name]!.project.media).toHaveLength(3);
    // Those of the old one are named by how it was, and by nothing else.
    const [, ...old] = Object.values(before[name]!.files).map(({ key }) => key);
    expect(Object.values(now[name]!.files).filter(({ key }) => old.includes(key))).toEqual([]);
    expect(Object.values(now[name]!.before!.files).filter(({ key }) => old.includes(key))).toHaveLength(2);
  }
  await back(page);
  await back(page);
  await spread(page);
  for (const name of ['One', 'One copy']) {
    await press(page, `Put back ${name}`);
    await expect(said(page)).toHaveText(`${name} is as it was before.`);
    const { project, files, changed } = (await kept(page))[name]!;
    expect({ project, files, changed }).toEqual({ project: before[name]!.project, files: before[name]!.files, changed: before[name]!.changed }); // prettier-ignore
  }
  await leave(page);
  // The page has them at hand at once, and again once it is loaded.
  const face = () => page.evaluate(() => window.cutup.keeping.copyOf(window.cutup.project().pack!.fonts.heading!));
  expect(await face()).toMatchObject({ type: 'font/ttf' });
  await back(page);
  await expect(page.locator('#status')).toHaveText('');
  await expect(page.locator('#worn')).toHaveText('Old look is on, but is not kept in this browser, so its clips are not here.'); // prettier-ignore
});

test('only those that go by an older copy are chosen, and what was right before the last pack is what comes back', async ({
  page,
}) => {
  await make(page, 'One', 'Two', 'Three');
  await bring(page, { made: 2 });
  await flush(page);
  const { One, Two, Three } = await kept(page);
  const older = (one: Kept): Kept => ({ ...one, project: { ...one.project, made: Three!.project.made, media: Three!.project.media, pack: { ...Three!.project.pack!, always: {}, from: { ...Three!.project.pack!.from!, made: 1 } } }, files: Three!.files }); // prettier-ignore
  await change(page, { ...older(One!), before: { project: Two!.project, files: Two!.files, changed: 3 } });
  await spread(page);
  await expect(box(page, 'One')).toBeChecked();
  await expect(row(page, 'One')).toContainText('Goes by an older copy of it.');
  await expect(box(page, 'Two')).not.toBeChecked();
  // One that has it as it is can not be chosen at all, and is no part of all there are.
  await expect(row(page, 'Three')).toContainText('Open now. Has it as it is.');
  await expect(box(page, 'Three')).toBeDisabled();
  await press(page, 'Choose all');
  await expect(dialog(page).getByRole('button', { name: 'Put it on 2 videos' })).toBeEnabled();
  await press(page, 'Choose none');
  await expect(dialog(page).getByRole('button', { name: 'Put it on' })).toBeDisabled();
  await box(page, 'One').check();
  // Without the cuts and the transitions it is the same choice, and is put on all the same.
  const joins = dialog(page).getByRole('checkbox', { name: 'Cuts and transitions too' });
  await expect(joins).toBeChecked();
  await joins.uncheck();
  await expect(box(page, 'One')).toBeChecked();
  await press(page, 'Put it on 1 video');
  await expect(said(page)).toHaveText('Field guide is on One.');
  const now = await kept(page);
  expect(now.One!.project.pack!.from!.made).toBe(2);
  expect(now.One!.before!.project).toEqual(older(One!).project);
  // Nothing was done to the others, which are as they lay there.
  expect(now.Two).toEqual(Two);
  // What the open one looks like may have been drawn meanwhile, in its own time.
  expect({ ...now.Three, picture: undefined }).toEqual({ ...Three, picture: undefined });
  await press(page, 'Put it back');
  await expect(said(page)).toHaveText('One is as it was before.');
  expect((await kept(page)).One!.project.pack!.from!.made).toBe(1);
});

test('one that is open in another tab, of a newer version or not to be read is left alone, and named', async ({
  page,
  context,
}) => {
  await make(page, 'One', 'Two', 'Three', 'Four', 'Five');
  await bring(page);
  await flush(page);
  const { One, Two, Three, Four } = await kept(page);
  const odd: unknown[] = [{ ...Two, project: { ...Two!.project, version: 2 } }, { ...Three, project: 7 }, { ...Four, project: { ...Four!.project, media: [...Four!.project.media, 7] } }]; // prettier-ignore
  for (const one of odd) await change(page, one);
  const other = await context.newPage();
  await other.goto(new URL(`/#project=${One!.id}`, page.url()).href);
  await ready(other);
  await spread(page);
  await expect(row(page, 'Two')).toContainText('Made by a newer version of Cutup, so it is left alone.');
  await expect(row(page, 'Three')).toContainText('It cannot be read, so it is left alone.');
  await expect(row(page, 'Four')).toContainText('Part of it cannot be read, so it is left alone.');
  for (const name of ['Two', 'Three', 'Four']) await expect(box(page, name)).toBeDisabled();
  await box(page, 'One').check();
  await press(page, 'Put it on 1 video');
  await expect(said(page)).toHaveText('It was put on none. One is open in another tab, so it was left alone.');
  await expect(box(page, 'One')).toBeChecked();
  const now = await kept(page);
  expect([now.One!.project, now.Two, now.Three, now.Four]).toEqual([One!.project, ...odd]);
  // Once that is closed it can be done, and it is let go of again after it.
  await other.close();
  await press(page, 'Put it on 1 video');
  await expect(said(page)).toHaveText('Field guide is on One.');
  const third = await context.newPage();
  await third.goto(new URL(`/#project=${One!.id}`, page.url()).href);
  await ready(third);
  await expect(third.locator('#worn')).toHaveText(/^Field guide is on/);
  await third.close();
});

test('a file of the pack that is not here is gone on without, and named', async ({ page }) => {
  await make(page, 'One', 'Two');
  await bring(page, {}, ['n1']);
  await spread(page);
  await expect(said(page)).toHaveText('blocks.ttf of the pack is not here, and is gone on without.');
  await box(page, 'One').check();
  await press(page, 'Put it on 1 video');
  await expect(said(page)).toHaveText('Field guide is on One. blocks.ttf of the pack is not here, and is gone on without.'); // prettier-ignore
  const { project, files } = (await kept(page)).One!;
  expect(project.media.map(({ name }) => name)).toEqual(['bricks.svg', 'leaves.svg']);
  expect([Object.keys(files).length, project.pack!.fonts]).toEqual([2, {}]);
});

test('where there is no room part of the way, it says which were done, and the rest are as they were', async ({
  page,
}) => {
  await make(page, 'One', 'Two', 'Three', 'Four');
  await bring(page);
  await flush(page);
  const before = await kept(page);
  await spread(page);
  await press(page, 'Choose all');
  // The second of them is one too many.
  await page.evaluate(() => {
    let count = 0;
    const its = IDBObjectStore.prototype as unknown as { put: (this: void) => void };
    its.put = new Proxy(its.put, {
      apply(put, store: IDBObjectStore, given: [unknown]) {
        if (++count === 2) throw new DOMException('Full.', 'QuotaExceededError');
        return Reflect.apply(put, store, given) as unknown;
      },
    });
  });
  await press(page, 'Put it on 3 videos');
  await expect(said(page)).toHaveText('Field guide is on Three. There may be no room: Two, One are as they were.');
  await expect(row(page, 'Three')).toContainText('Done. Has it as it is.');
  const now = await kept(page);
  expect([now.One, now.Two]).toEqual([before.One, before.Two]);
  // Those are still chosen, and none of them is held.
  await press(page, 'Put it on 2 videos');
  await expect(said(page)).toHaveText('Field guide is on 2 videos.');
});

test('all of it is done by the keyboard, pressed twice or not, and has a name for whoever hears it', async ({
  page,
}) => {
  await make(page, 'One', 'Two');
  await bring(page);
  await page.locator('#wearing').click();
  const opens = page.getByRole('button', { name: 'Put Field guide on many videos' });
  await opens.focus();
  await page.keyboard.press('Enter');
  await expect(rows(page)).toHaveCount(2);
  await expect(dialog(page).getByRole('list', { name: 'Your videos' })).toBeVisible();
  await expect(box(page, 'One')).toHaveAccessibleDescription('Gets this pack.');
  await page.keyboard.press('Tab');
  await expect(dialog(page).getByRole('checkbox', { name: 'Cuts and transitions too' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog(page).getByRole('button', { name: 'Choose all' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box(page, 'One')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(dialog(page).getByRole('button', { name: 'Put it on 1 video' })).toBeFocused();
  // Two at once, as fast as they come.
  await page.evaluate(() => {
    const go = document.getElementById('across-go')!;
    go.click();
    go.click();
  });
  await expect(said(page)).toHaveText('Field guide is on One.');
  await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeFocused();
  await dialog(page).getByRole('button', { name: 'Put back One' }).focus();
  await page.keyboard.press('Enter');
  await expect(said(page)).toHaveText('One is as it was before.');
  await expect(box(page, 'One')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(opens).toBeFocused();
});

test('a browser that keeps nothing has no videos to put it on, and does not offer it', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL: baseURL! })).newPage();
  await page.addInitScript(() => {
    StorageManager.prototype.getDirectory = () => Promise.reject(new DOMException('No.', 'SecurityError'));
  });
  await page.goto('/');
  await ready(page);
  await bring(page);
  await page.locator('#wearing').click();
  await expect(page.getByRole('button', { name: 'Edit Field guide' })).toBeVisible();
  await expect(page.getByRole('button', { name: /on many videos/ })).toHaveCount(0);
  await page.context().close();
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`the window fits, and is reached by a finger, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await make(page, 'A walk by the river in the last week of the year, and what we saw', 'Averyveryveryverylongnamewithnospacesinitatallwhichgoeson', 'Three', 'Four'); // prettier-ignore
    await bring(page);
    await expect.poll(async () => (await kept(page)).Four!.picture, { timeout: 15_000 }).toBeDefined();
    await spread(page);
    await box(page, 'Three').check();
    const shot = async (name: string) => {
      if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/${name}-${width}.png`, await page.screenshot());
    };
    const fits = async () => {
      const wrong = await page.evaluate(
        (least) => {
          const dialog = document.getElementById('across')!;
          const wide = [document.documentElement, dialog, document.getElementById('across-all')!].filter((one) => one.scrollWidth > one.clientWidth); // prettier-ignore
          const all = [...dialog.querySelectorAll<HTMLElement>('button, label')].filter((one) => one.checkVisibility());
          return [...wide, ...all.filter((one) => one.offsetHeight < least || one.offsetWidth < least)].map((one) => one.outerHTML.slice(0, 90)); // prettier-ignore
        },
        width < 900 ? 44 : 24,
      );
      expect(wrong).toEqual([]);
    };
    await fits();
    await shot('before');
    await press(page, 'Put it on 1 video');
    await expect(said(page)).toHaveText('Field guide is on Three.');
    await fits();
    await shot('after');
    // Whatever the keyboard comes to is in sight, and not behind what stands at the top and at the bottom.
    await dialog(page).getByRole('button', { name: 'Close' }).focus();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const seen = await page.evaluate(() => {
        const one = document.activeElement!;
        const { left, top, width, height } = one.getBoundingClientRect();
        return one.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      });
      expect(seen, `${i}`).toBe(true);
    }
    await page.locator('#across').evaluate((one) => one.scrollTo(0, one.scrollHeight));
    await shot('end');
    await press(page, 'Close');
    await page.locator('#all-packs').scrollIntoViewIfNeeded();
    await shot('packs');
  });

test('its transitions and cuts are said beforehand and are what is done, with the music ending as the picture does', async ({
  page,
}) => {
  /** Two pictures that fade into each other over a second, and ten seconds of music, which is cut off with them. */
  const fill = async (name: string) => {
    await add(page, picture('bricks.svg', BRICKS), picture('leaves.svg', LEAVES), talk('#'.repeat(100)));
    await expect(page.locator('#bin li')).toHaveCount(3);
    await expect(page.locator('#time')).toContainText('of 0:07.00');
    await page.getByLabel('Name of the project').fill(name);
    await flush(page);
  };
  await fill('One');
  await page.getByRole('button', { name: 'Projects' }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'New project' }).click()]);
  await ready(page);
  await fill('Two');
  const before = await kept(page);
  const spans = ({ project }: Pick<Kept, 'project'>) => project.layers.flatMap(({ items }) => items.map(({ at, lasts }) => `${at}-${at + lasts}`)); // prettier-ignore
  expect(spans(before.One!).sort()).toEqual(['0-120', '0-210', '90-210']);
  const written = await writePackFile({ ...PACK, transitions: [{ id: 'WhipPan', settings: { blur: 0.3 } }], joins: { shots: 6 } }, (id) => FILES[id]); // prettier-ignore
  await add(page, { name: 'a.cutuppack', mimeType: '', buffer: Buffer.from(await written.arrayBuffer()) });
  await expect(page.locator('#worn')).toHaveText(/^Field guide is on/);

  await spread(page);
  // The one that is open has the pack on, as any video has, but its cuts are still its own.
  await expect(row(page, 'Two')).toContainText('Has it already. 1 transition and 1 cut change, 0.8 s longer.');
  await expect(row(page, 'One')).toContainText('Gets this pack. 1 transition and 1 cut change, 0.8 s longer.');
  const joins = dialog(page).getByRole('checkbox', { name: 'Cuts and transitions too' });
  await joins.uncheck();
  await expect(row(page, 'One').locator('p')).toHaveText('Gets this pack.');
  await expect(row(page, 'Two').locator('p')).toHaveText('Open now. Has it as it is.');
  await expect(box(page, 'Two')).toBeDisabled();
  await joins.check();
  await press(page, 'Choose all');
  await press(page, 'Put it on 2 videos');
  await expect(said(page)).toHaveText('Field guide is on 2 videos.');
  for (const name of ['One', 'Two']) await expect(row(page, name)).toContainText('Done. Has it as it is.');
  const now = await kept(page);
  for (const name of ['One', 'Two']) {
    expect(spans(now[name]!).sort(), name).toEqual(['0-120', '0-234', '114-234']);
    const looks = now[name]!.project.layers.flatMap(({ items }) => items.flatMap(({ transition }) => transition ?? []));
    expect(looks).toEqual([{ id: 'WhipPan', settings: { blur: 0.3 } }]);
  }
  await press(page, 'Put them all back');
  await expect(said(page)).toHaveText('2 videos are as they were before.');
  expect(spans((await kept(page)).One!)).toEqual(spans(before.One!));
  expect(spans({ project: await project(page) })).toEqual(spans(before.Two!));
});
