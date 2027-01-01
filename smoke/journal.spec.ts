/** The journal: a post is added, its numbers are read a week later, and all of it is copied to a file and comes back out of one. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { readJournal } from '../src/core/journal';
import { expect, item, lay, open, save, svg, test } from './app';

const DAY = 86_400_000;
/** A Wednesday, at noon. */
const NOW = new Date('2026-12-30T12:00:00').getTime();
const panel = (page: Page) => page.locator('#journal');
const said = (page: Page) => page.locator('#kept-said');
const press = (page: Page, name: string | RegExp) => panel(page).getByRole('button', { name, exact: true }).click();
const box = (page: Page, name: string) => panel(page).getByRole('textbox', { name, exact: true });
const videos = (page: Page) => panel(page).getByRole('list', { name: 'Posted videos' }).getByRole('listitem');
const journal = async (page: Page) => {
  const list = page.getByRole('dialog');
  if (!(await list.isVisible())) await page.getByRole('button', { name: 'Projects' }).click();
  await list.getByRole('button', { name: 'Journal' }).click();
  await expect(panel(page).getByRole('button').first()).toBeVisible();
};
const again = async (page: Page) => {
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await journal(page);
};
/** A link whose post was made at this moment. */
const linkOf = (at: number) => `https://www.linkedin.com/posts/me_a-video-activity-${(BigInt(at) << 22n) + 5n}-AbCd`;
const add = async (page: Page, name: string, at: number, topic = '') => {
  await press(page, 'Add a post');
  await box(page, 'Video').fill(name);
  await box(page, 'Link to the post').fill(linkOf(at));
  if (topic) await box(page, 'Another topic').fill(topic);
  await press(page, 'Add to the journal');
  await expect(said(page)).toHaveText(`${name} is in the journal.`);
};
/** Has the browser's window for choosing a file give one that lies in the browser itself, as none can be worked from here. */
const choosing = (page: Page) =>
  page.addInitScript(() => {
    const file = async (create: boolean) =>
      (await navigator.storage.getDirectory()).getFileHandle('Chosen.json', { create });
    Object.assign(window, { showSaveFilePicker: () => file(true), showOpenFilePicker: async () => [await file(false)] }); // prettier-ignore
  });
const chosen = (page: Page) =>
  page.evaluate(async () => (await (await (await navigator.storage.getDirectory()).getFileHandle('Chosen.json')).getFile()).text()); // prettier-ignore
const putChosen = (page: Page, text: string) =>
  page.evaluate(async (text) => {
    const into = await (
      await (await navigator.storage.getDirectory()).getFileHandle('Chosen.json', { create: true })
    ).createWritable();
    await into.write(text);
    await into.close();
  }, text);
const names = (text: string) => {
  const read = readJournal(text);
  if ('refused' in read) return read.refused;
  return read.all.flatMap((one) => ('gone' in one ? [] : [one.name])).sort();
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('a post is added by its link, and its numbers a week later', async ({ page }) => {
  await journal(page);
  await expect(panel(page)).toContainText('Nothing is in the journal yet.');
  await press(page, 'Add a post');
  await expect(box(page, 'Video')).toBeFocused();
  await box(page, 'Video').fill('Stop opening with your logo');
  await expect(box(page, 'Views')).toBeHidden();
  const at = NOW - 7 * DAY;
  await press(page, 'X');
  await box(page, 'Link to the post').fill(linkOf(at));
  await expect(panel(page)).toContainText('The link says LinkedIn, ');
  await expect(panel(page).getByRole('button', { name: 'LinkedIn' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByRole('button', { name: 'X', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(panel(page).getByLabel('When')).toHaveValue('2026-12-23T12:00');
  // It is a week old, so its numbers may be known.
  await expect(box(page, 'Views')).toBeVisible();
  await box(page, 'Another topic').fill('Opinion');
  await press(page, 'Add to the journal');
  await expect(said(page)).toHaveText('Stop opening with your logo is in the journal.');
  await expect(videos(page)).toHaveCount(1);
  await expect(videos(page)).toContainText('Opinion');
  await expect(videos(page)).toContainText('No numbers yet');

  const due = panel(page).getByRole('form', { name: 'The numbers of Stop opening with your logo' });
  await due.getByLabel('Views').fill('lots');
  await due.getByRole('button', { name: 'Save' }).click();
  await expect(said(page)).toHaveText(/^That is not a whole number/);
  await expect(due.getByLabel('Views')).toHaveAttribute('aria-invalid', 'true');
  await due.getByLabel('Views').fill('');
  await due.getByRole('button', { name: 'Save' }).click();
  await expect(said(page)).toHaveText('Type at least one of the numbers.');
  await due.getByLabel('Views').fill('4,900');
  await due.getByLabel('Reactions').fill('1.2K');
  await due.getByLabel('Reactions').press('Enter');
  await expect(said(page)).toHaveText('The numbers of Stop opening with your logo are in the journal.');
  await expect(due).toHaveCount(0);
  await expect(videos(page)).toContainText('4,900 views, 1,200 reactions, after a week');
  await again(page);
  await expect(videos(page)).toContainText('4,900 views, 1,200 reactions, after a week');
  // A topic that was used is there to be pressed.
  await press(page, 'Add a post');
  await press(page, 'Opinion');
  await expect(panel(page).getByRole('button', { name: 'Opinion' })).toHaveAttribute('aria-pressed', 'true');
});

test('a video has a page of its own, where all of it is changed, and each place has its own numbers', async ({
  page,
}) => {
  await journal(page);
  await add(page, 'First', NOW - 20 * DAY, 'How-to');
  await press(page, 'First');
  await box(page, 'Video').fill('Second');
  await box(page, 'Worth remembering').fill('One wrote to me.\nAnd another.');
  await press(page, 'Back to the journal');
  await expect(videos(page)).toContainText('Second');
  await press(page, 'Second');
  await expect(box(page, 'Worth remembering')).toHaveValue('One wrote to me.\nAnd another.');
  await box(page, 'Views').fill('300');
  await press(page, "Add today's numbers");
  await expect(panel(page).getByRole('group', { name: /^After 20 days/ })).toBeVisible();
  // Put right in its own box, and kept as that is left.
  await panel(page).getByRole('group', { name: /^After 20 days/ }).getByLabel('Views').fill('350'); // prettier-ignore
  await press(page, 'I posted it somewhere else too');
  await expect(panel(page).getByRole('heading')).toHaveCount(2);
  const other = panel(page).locator('section', { has: page.getByRole('heading', { name: /^YouTube/ }) });
  await other.getByLabel('Views').fill('7');
  await other.getByRole('button', { name: "Add today's numbers" }).click();
  await expect(other.getByRole('group', { name: /^On the day/ })).toBeVisible();
  await press(page, 'Back to the journal');
  await expect(videos(page).locator('.post')).toHaveCount(2);
  await expect(videos(page)).toContainText('350 views, after 20 days');
  await expect(videos(page)).toContainText('7 views, on the day');

  await press(page, 'Second');
  await panel(page).getByRole('button', { name: 'Remove this post, YouTube' }).click();
  await press(page, 'Remove for good, this post, YouTube');
  await expect(panel(page).getByRole('heading')).toHaveCount(1);
  await panel(page).getByRole('button', { name: 'Remove the numbers after 20 days' }).click();
  await press(page, 'Remove for good, the numbers after 20 days');
  await expect(panel(page).getByRole('group', { name: /^After 20 days/ })).toHaveCount(0);
  // What was typed last is kept though the window is closed on it, and so are numbers that were not added yet.
  await box(page, 'Views').fill('61');
  await box(page, 'Video').fill('Third');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await again(page);
  await expect(videos(page)).toContainText('Third');
  await expect(videos(page)).toContainText('61 views, after 20 days');
  await press(page, 'Third');
  await press(page, 'Delete this video from the journal');
  await press(page, 'Keep');
  await press(page, 'Delete this video from the journal');
  await press(page, 'Delete for good, this video from the journal');
  await expect(said(page)).toHaveText('Third is out of the journal.');
  await again(page);
  await expect(panel(page)).toContainText('Nothing is in the journal yet.');
});

test('it is copied to a file after every change, which is joined and never written over blindly', async ({ page }) => {
  await choosing(page);
  await page.goto('/');
  await page.waitForFunction(() => 'cutup' in window);
  await journal(page);
  // With nothing in it there is no file to begin, only one to open.
  await expect(panel(page).getByRole('button')).toHaveText(['Add a post', 'Open a journal file']);
  await add(page, 'One', NOW - DAY);
  await expect(panel(page)).toContainText('The journal is only in this browser');
  await press(page, 'Keep a copy in a file');
  await expect(said(page)).toHaveText('The journal is copied to Chosen.json after every change.');
  expect(names(await chosen(page))).toEqual(['One']);
  await page.clock.setFixedTime(NOW + 1000);
  await add(page, 'Two', NOW - DAY);
  await expect.poll(async () => names(await chosen(page))).toEqual(['One', 'Two']);
  await expect(panel(page)).toContainText('A copy is kept in Chosen.json.');

  // Changed elsewhere meanwhile.
  const text = (await chosen(page)).replace('"videos":[\n', '"videos":[\n{"id":"else","changed":5,"name":"Elsewhere","topic":"","note":"","posts":[]},\n'); // prettier-ignore
  await putChosen(page, text);
  await add(page, 'Three', NOW - DAY);
  await expect.poll(async () => names(await chosen(page))).toEqual(['Elsewhere', 'One', 'Three', 'Two']);
  await expect(videos(page)).toHaveCount(4);

  // One that cannot be read is left as it is, and that is said.
  for (const [wrong, why] of [
    ['{"cutup":"jour', 'cannot be read as a journal'],
    ['{"cutup":"journal","version":9,"videos":[]}', 'was written by a newer version'],
    ['{"cutup":"journal","version":1,"videos":[{"id":7}]}', 'cannot be read as a journal'],
  ] as const) {
    await putChosen(page, wrong);
    await press(page, 'One');
    await box(page, 'Worth remembering').fill(why);
    await press(page, 'Back to the journal');
    await expect(panel(page)).toContainText(why);
    expect(await chosen(page)).toBe(wrong);
  }
  // Nor is one that is gone made again behind anybody's back.
  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('Chosen.json'));
  await press(page, 'One');
  await box(page, 'Worth remembering').fill('gone');
  await press(page, 'Back to the journal');
  await expect(panel(page)).toContainText('Chosen.json is not where it was.');
  await press(page, 'Choose another file');
  await expect(said(page)).toHaveText('The journal is copied to Chosen.json after every change.');
  expect(names(await chosen(page))).toEqual(['Elsewhere', 'One', 'Three', 'Two']);

  // The browser's data is cleared, and all of it comes back out of the file, which goes on being written.
  await page.evaluate(
    () =>
      new Promise((done) => {
        const asked = indexedDB.open('cutup journal');
        asked.onsuccess = () => {
          const work = asked.result.transaction(['videos', 'copy'], 'readwrite');
          work.objectStore('videos').clear();
          work.objectStore('copy').clear();
          work.oncomplete = done;
        };
      }),
  );
  await again(page);
  await expect(panel(page)).toContainText('Nothing is in the journal yet.');
  await press(page, 'Open a journal file');
  await expect(said(page)).toHaveText('Chosen.json was joined to the journal, which has 4 videos now.');
  await add(page, 'Four', NOW - DAY);
  await expect.poll(async () => names(await chosen(page))).toEqual(['Elsewhere', 'Four', 'One', 'Three', 'Two']);
});

test('leave to write the file is asked for as something is pressed, and what is behind says so', async ({ page }) => {
  await choosing(page);
  await page.addInitScript(() => {
    const its = FileSystemHandle.prototype as unknown as Record<string, () => Promise<string>>;
    its.queryPermission = () => Promise.resolve(sessionStorage.getItem('leave') ?? 'granted');
    its.requestPermission = () => {
      sessionStorage.setItem('asked', String(Number(sessionStorage.getItem('asked')) + 1));
      if (sessionStorage.getItem('gives')) sessionStorage.setItem('leave', 'granted');
      return its.queryPermission!();
    };
  });
  const set = (key: string, value: string) => page.evaluate(([key, value]) => sessionStorage.setItem(key!, value!), [key, value]); // prettier-ignore
  const asked = () => page.evaluate(() => Number(sessionStorage.getItem('asked')));
  await page.goto('/');
  await page.waitForFunction(() => 'cutup' in window);
  await journal(page);
  await add(page, 'One', NOW - DAY);
  await press(page, 'Keep a copy in a file');
  await expect(panel(page)).toContainText('A copy is kept in Chosen.json.');
  await set('leave', 'prompt');
  await page.clock.setFixedTime(NOW + 1000);
  await add(page, 'Two', NOW - DAY);
  await expect(panel(page)).toContainText('Chosen.json is behind, as the browser has not let Cutup write to it.');
  expect([await asked(), names(await chosen(page))]).toEqual([1, ['One']]);
  // Only looking at it asks for nothing.
  await again(page);
  await expect(panel(page)).toContainText('Chosen.json is behind');
  expect(await asked()).toBe(1);
  await set('gives', 'yes');
  await press(page, 'Write it now');
  await expect(panel(page)).toContainText('A copy is kept in Chosen.json.');
  expect([await asked(), names(await chosen(page))]).toEqual([2, ['One', 'Two']]);
});

test('where a browser writes no files a copy is downloaded, opened again, and goes out as a table', async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const name of ['showSaveFilePicker', 'showOpenFilePicker'])
      Object.defineProperty(window, name, { value: undefined });
  });
  await page.goto('/');
  await page.waitForFunction(() => 'cutup' in window);
  await journal(page);
  await add(page, 'One, two', NOW - 8 * DAY, '=Sums');
  const fetched = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent('download'), press(page, name)]);
    return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
  };
  const copy = await fetched('Download a copy');
  expect([copy.name, names(copy.text)]).toEqual(['Cutup journal 2026-12-30.json', ['One, two']]);
  await expect(panel(page)).toContainText(/^.*The last copy is of [^.]*\d\.?/);
  await expect(panel(page)).not.toContainText('changes since');
  const table = await fetched('Save as a spreadsheet');
  expect(table.name).toBe('Cutup journal 2026-12-30.csv');
  expect(table.text).toContain(`"One, two",'=Sums,LinkedIn,2026-12-22 12:00,https://`);
  await page.clock.setFixedTime(NOW + 1000);
  await add(page, 'Another', NOW - DAY);
  await expect(panel(page)).toContainText('and there have been changes since');

  const file = (text: string) => ({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  const bring = (text: string) => panel(page).getByLabel('Open a journal file').setInputFiles(file(text));
  await bring('{}');
  await expect(said(page)).toHaveText('mine.json is not a journal, or is damaged.');
  await bring(copy.text);
  await expect(said(page)).toHaveText('mine.json was joined to the journal, which has 2 videos now.');
  await bring(readFileSync('test/journals/1.json', 'utf8'));
  await expect(said(page)).toHaveText('mine.json was joined to the journal, which has 4 videos now.');
});

test('what was typed last is there again though the page goes before it could be kept', async ({ page }) => {
  await journal(page);
  await add(page, 'One', NOW - 3 * DAY);
  await press(page, 'One');
  // From here on the browser never gets to it, as where the page is loaded again at once.
  await page.evaluate(() => {
    IDBObjectStore.prototype.getAll = () => ({}) as IDBRequest<unknown[]>;
  });
  await box(page, 'Views').fill('61');
  await box(page, 'Video').fill('Called something else');
  await page.keyboard.press('Escape');
  await again(page);
  await expect(videos(page)).toHaveCount(1);
  await expect(videos(page)).toContainText('Called something else');
  await expect(videos(page)).toContainText('61 views, after 3 days');
  const held = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('cutup journal')));
  expect(await held()).toEqual([]);

  // With no room it is held as well, and what there is goes on being shown.
  await page.addInitScript(() => {
    const its = IDBObjectStore.prototype as { put: (this: IDBObjectStore, ...all: unknown[]) => IDBRequest };
    const { put } = its;
    its.put = function (...all) {
      if (this.name === 'videos' && sessionStorage.getItem('full')) throw new DOMException('', 'QuotaExceededError');
      return put.apply(this, all);
    };
  });
  await page.evaluate(() => sessionStorage.setItem('full', 'yes'));
  await again(page);
  await press(page, 'Called something else');
  await box(page, 'Video').fill('No room for this');
  await press(page, 'Back to the journal');
  await expect(said(page)).toHaveText('That could not be kept. There may be no room.');
  // Pressed again for want of room, it is still there only once.
  await press(page, 'Add a post');
  await box(page, 'Video').fill('Pressed twice');
  for (let i = 0; i < 2; i++) await press(page, 'Add to the journal');
  await expect(said(page)).toHaveText('That could not be kept. There may be no room.');
  await again(page);
  await expect(videos(page)).toContainText('Called something else');
  await expect(said(page)).toHaveText('That could not be kept. There may be no room.');
  await page.evaluate(() => {
    sessionStorage.removeItem('full');
    localStorage.setItem('cutup journal, damaged', '{"version":1,"video":{"id":');
    localStorage.setItem('cutup journal, newer', '{"version":9,"video":{}}');
  });
  await again(page);
  await expect(videos(page)).toHaveCount(2);
  await expect(videos(page)).toContainText(['Pressed twice', 'No room for this']);
  // What cannot be read is left for a version that can.
  expect((await held()).sort()).toEqual(['cutup journal, damaged', 'cutup journal, newer']);
});

test('a video that was saved is offered to the journal, by its name, and is there only once', async ({ page }) => {
  const [media] = (await open(page, svg('<rect width="320" height="180" fill="#369"/>'))) as [string];
  await lay(page, [item('n101', 0, 2, { kind: 'image', media })]);
  await page.locator('#called').fill('Stop opening with your logo');
  const line = page.getByRole('region', { name: 'Exporting' });
  const offer = line.getByRole('button', { name: 'Add it to the journal' });
  const saved = async () => {
    await save(page);
    await expect(line).toContainText('Exported as ');
  };
  await saved();
  await offer.click();
  await expect(page.getByRole('dialog', { name: 'Journal' })).toBeVisible();
  await expect(box(page, 'Video')).toHaveValue('Stop opening with your logo');
  await expect(box(page, 'Link to the post')).toBeFocused();
  await expect(panel(page).getByLabel('When')).toHaveValue('2026-12-30T12:00');
  await expect(panel(page).getByRole('button', { name: 'LinkedIn' })).toHaveAttribute('aria-pressed', 'true');

  // What is half written is there again, and not begun anew.
  await box(page, 'Link to the post').fill(linkOf(NOW - 60_000));
  await box(page, 'Video').fill('No logo first');
  await page.keyboard.press('Escape');
  await offer.click();
  await expect(said(page)).toHaveText('This one is not in the journal yet. Add it, or go back to the journal.');
  await expect(box(page, 'Video')).toHaveValue('No logo first');
  await press(page, 'Add to the journal');
  await expect(videos(page)).toHaveCount(1);
  // The projects are one press away, as ever.
  await page.getByRole('dialog').getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('#all li')).toHaveCount(1);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  // Saved again, under another name than it has there, it is known to be the same.
  await saved();
  await offer.click();
  await expect(said(page)).toHaveText('No logo first is in the journal already.');
  await expect(panel(page).getByRole('button', { name: 'I posted it somewhere else too' })).toBeVisible();
  await press(page, 'Back to the journal');
  await expect(videos(page)).toHaveCount(1);
  // One of another name that is added by hand is not taken for it.
  await press(page, 'No logo first');
  await press(page, 'Delete this video from the journal');
  await press(page, 'Delete for good, this video from the journal');
  await add(page, 'Made elsewhere', NOW - DAY);
  await page.keyboard.press('Escape');
  await offer.click();
  await expect(box(page, 'Video')).toHaveValue('Stop opening with your logo');
  await page.keyboard.press('Escape');
  // The line is put away with what it offers.
  await line.getByRole('button', { name: 'Close' }).click();
  await expect(offer).toHaveCount(0);
});

test('nothing is offered to the journal where nothing was saved', async ({ page }) => {
  await page.route('**/assets/draw.worker-*.js', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: `delete self.VideoEncoder;${await answer.text()}` });
  });
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  const [media] = (await open(page, svg('<rect width="320" height="180" fill="#369"/>'))) as [string];
  await lay(page, [item('n101', 0, 2, { kind: 'image', media })]);
  await save(page);
  const line = page.getByRole('region', { name: 'Exporting' });
  await expect(line.getByRole('button', { name: 'Close' })).toBeVisible();
  await expect(line).toContainText('The video could not be exported.');
  await expect(line.getByRole('button', { name: 'Add it to the journal' })).toHaveCount(0);
});

test('two tabs that change it do not undo each other', async ({ page, context }) => {
  await journal(page);
  await add(page, 'One', NOW - 3 * DAY);
  await press(page, 'One');
  const other = await context.newPage();
  await other.clock.setFixedTime(NOW + 1000);
  await other.goto('/');
  await other.waitForFunction(() => 'cutup' in window);
  await journal(other);
  await add(other, 'Two', NOW - DAY);
  await press(other, 'One');
  await box(other, 'Views').fill('5');
  await press(other, "Add today's numbers");
  await expect(panel(other).getByRole('group', { name: /^After 3 days/ })).toBeVisible();
  await box(page, 'Video').fill('One, called more');
  await press(page, 'Back to the journal');
  await expect(videos(page)).toHaveCount(2);
  await expect(videos(page)).toContainText(['Two', 'One, called more']);
  await expect(videos(page)).toContainText(['', '5 views, after 3 days']);
  await other.close();
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`it fits, and is within reach of a finger, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await journal(page);
    await add(page, 'A title card in two minutes', NOW - 13 * DAY, 'How-to');
    await add(page, 'Why captions come first, and what else there is to say of that', NOW - 7 * DAY, 'Opinion');
    await add(page, 'Three ways to start a cut', NOW - DAY, 'Behind the scenes');
    const fits = async (name: string) => {
      const found = await page.getByRole('dialog').evaluate(
        (dialog, least) => ({
          over: dialog.scrollWidth - dialog.clientWidth,
          small: [...dialog.querySelectorAll<HTMLElement>('button, .button, input:not([type="file"])')]
            .filter((one) => one.checkVisibility() && (one.offsetHeight < least || one.offsetWidth < least))
            .map((one) => one.outerHTML.slice(0, 90)),
        }),
        width < 900 ? 44 : 24,
      );
      expect(found, name).toEqual({ over: 0, small: [] });
      if (process.env.SHOTS) {
        await page.setViewportSize({ width, height: 1500 });
        writeFileSync(`${process.env.SHOTS}/journal-${width}-${name}.png`, await page.getByRole('dialog').screenshot());
        await page.setViewportSize({ width, height });
      }
    };
    await fits('list');
    await press(page, 'Add a post');
    await box(page, 'Link to the post').fill(linkOf(NOW - 2 * DAY));
    await fits('add');
    await press(page, 'Back to the journal');
    await press(page, 'A title card in two minutes');
    await box(page, 'Views').fill('1240');
    await press(page, "Add today's numbers");
    await press(page, 'I posted it somewhere else too');
    await expect(panel(page).getByRole('heading')).toHaveCount(2);
    await fits('one');
    await page.keyboard.press('Escape');
  });
