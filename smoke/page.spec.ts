/** The page as anybody works it. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { BRICKS, expect, LEAVES, project, test } from './app';

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });

test('files are lined up with a transition between each, and what cannot be used is named', async ({ page }) => {
  await expect(page.locator('#play')).toBeDisabled();
  await page.getByLabel('Add files').setInputFiles(['smoke/clips/thirty.mp4', 'smoke/clips/sixty.mov']);
  await expect(page.locator('#time')).toHaveText('0:00.0 of 0:04.0');
  const files = [picture('a.svg', LEAVES), { name: 'odd.mp4', mimeType: 'video/mp4', buffer: Buffer.from('no') }, picture('b.svg', BRICKS)]; // prettier-ignore
  await page.getByLabel('Add files').setInputFiles(files);
  await expect(page.locator('#status')).toHaveText('odd.mp4 cannot be used. This browser cannot play it.');
  const { layers, media } = await project(page);
  expect(media.map(({ name }) => name)).toEqual(['thirty.mp4', 'sixty.mov', 'a.svg', 'b.svg']);
  expect(layers[1]!.items.map(({ at, lasts, transition }) => [at, lasts, transition?.id])).toEqual([[0, 90, undefined], [60, 60, 'Fade'], [90, 120, 'Fade'], [180, 120, 'Fade']]); // prettier-ignore
});

test('a sound goes on its own layer', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/sound.mp4');
  await expect(page.getByRole('button', { name: 'Play' })).toBeEnabled();
  expect((await project(page)).layers.map(({ kind, items }) => [kind, items.length])).toEqual([['sound', 1], ['picture', 0]]); // prettier-ignore
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [640, 400, 'dark'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`it is worked by the keyboard, and fits, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES), picture('b.svg', BRICKS)]);
    await expect(page.locator('#time')).toHaveText('0:00.0 of 0:07.0');
    // From the top of the page to the bottom by one key alone, and the keyboard is never lost.
    const seen: string[] = [];
    await page.getByLabel('Add files').focus();
    for (let i = 0; i < 60; i++) {
      const now = await page.evaluate(() => {
        const one = document.activeElement as HTMLElement;
        const { width, height } = one.getBoundingClientRect();
        const name = one.getAttribute('aria-label') ?? one.closest('label')?.textContent ?? one.textContent;
        return one === document.body ? '' : `${width * height ? '' : 'unseen '}${name.trim()}`;
      });
      if (!now || seen.includes(now)) break;
      seen.push(now);
      await page.keyboard.press('Tab');
    }
    expect(seen).toEqual(expect.arrayContaining(['Add files', 'Undo', 'Play', 'Split', 'Fit', 'Place in the video', 'Main video, layer', 'Files', 'Remove a.svg'])); // prettier-ignore
    expect(seen.filter((name) => name.startsWith('unseen'))).toEqual([]);

    const place = page.getByRole('slider', { name: 'Place in the video' });
    await place.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBe(2);
    await expect(place).toHaveAttribute('aria-valuetext', /of 7 seconds$/);
    await page.getByRole('button', { name: 'Play' }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused();
    await page.keyboard.press('Space');

    // Each panel, with something chosen, and where a finger can reach it on a phone.
    const tabs = width < 900 ? ['Files', 'Script', 'Details'] : ['Files', 'Script'];
    for (const tab of tabs) {
      await page.locator('.join').click();
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('tab')).toHaveCount(tabs.length);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const least = width < 900 ? 44 : 24;
      const small = await page.evaluate((least) =>
        [...document.querySelectorAll<HTMLElement>('button, .button, select, a, input:not([type="file"]), #timeline .item')]
          .filter((one) => one.checkVisibility() && (one.offsetHeight < least || one.offsetWidth < least) && one.tagName !== 'A')
          .map((one) => `${one.outerHTML.slice(0, 90)} ${one.offsetWidth} by ${one.offsetHeight}`), least); // prettier-ignore
      expect(small).toEqual([]);
      if (process.env.SHOTS)
        writeFileSync(`${process.env.SHOTS}/page-${width}-${tab}.png`, await page.screenshot({ fullPage: true }));
    }
  });

test('all there is to download is small, but for a voice, what hears words and the tour, which are only fetched once they are wanted', () => {
  const size = (is: RegExp) =>
    readdirSync('dist/assets')
      .filter((name) => is.test(name))
      .map((name) => gzipSync(readFileSync(`dist/assets/${name}`)).length / 1000);
  expect(
    size(
      /^(?!(heart|english|phonon|wren|everly|hadley|miles|trevor|bryony|maeve|edwin|hugh|full|harper|easton|tilly|freya|imogen|elodie-rose|lottie|spencer|toby|alfie|teddy|emma|lily|lewis|fable|kokoro|british|received|unlisted|guess|ears|tour)-)/,
    ).reduce((sum, one) => sum + one, 0),
  ).toBeLessThan(1000);
  // There is one of it, and not another for the page.
  expect(size(/^heart-/)).toHaveLength(1);
  // What it goes by is shared with the others, and is there once too.
  expect(size(/^english-/)).toHaveLength(1);
  expect(size(/^(heart|english)-/).reduce((sum, one) => sum + one, 0)).toBeLessThan(1000);
  // The others are larger, each fetched by itself once it is chosen.
  const others = size(/^(wren|everly|hadley|miles|trevor|bryony|maeve|edwin|hugh)-(?!full-)/);
  expect(others).toHaveLength(9);
  expect(Math.max(...others)).toBeLessThan(6500);
  // How Britons say words is fetched with a voice of theirs, and what works out the rest only for a word of no list.
  const [british, guess] = [size(/^british-/), size(/^guess-/)];
  expect([british.length, guess.length]).toEqual([1, 1]);
  expect(british[0]).toBeLessThan(1000);
  expect(guess[0]).toBeLessThan(300);
  // The full ones share a script of code and 17 of their model. How each sounds is small, and nothing
  // is there that is never asked for, such as Phonon's own engine.
  const full = readdirSync('dist/assets').filter((name) => name.startsWith('full-'));
  expect(full).toHaveLength(18);
  const each = size(
    /^(hadley|harper|easton|miles|maeve|bryony|tilly|freya|imogen|elodie-rose|lottie|spencer|toby|alfie|hugh|edwin|teddy)-full-/,
  );
  expect(each).toHaveLength(17);
  expect(Math.max(...each)).toBeLessThan(300);
  expect(readdirSync('dist/assets').filter((name) => /wasm|phonon_tts/.test(name))).toEqual([]);
  // So do those of Kokoro, which are 24 parts of a model, what runs it, and a list of how words are said.
  expect(readdirSync('dist/assets').filter((name) => name.startsWith('kokoro-'))).toHaveLength(25);
  expect(Math.max(...size(/^kokoro-(?!\d)/))).toBeLessThan(5500);
  expect(Math.max(...size(/^(emma|lily|lewis|fable)-/))).toBeLessThan(600);
  const words = size(/^received-/);
  expect(words).toHaveLength(1);
  expect(words[0]).toBeLessThan(1500);
  // What hears words is a script of code and 15 of its model, and there is one of each.
  // The tour is films and a voice, which is only fetched by whoever takes it.
  const tour = size(/^tour-/);
  expect(tour).toHaveLength(1);
  expect(tour[0]).toBeLessThan(5000);
  const ears = readdirSync('dist/assets').filter((name) => name.startsWith('ears-'));
  expect(ears).toHaveLength(16);
});

// The longest name of a key once took all the room, and what each does was one word to a line.
test('on the page of settings, what each key does has more room than its name', async ({ page }) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const found = await page.locator('#settings-keys dl').evaluate((list) => ({
      all: list.clientWidth,
      does: list.querySelector('dd')!.getBoundingClientRect().width,
      over: list.scrollWidth - list.clientWidth,
    }));
    expect(found.does, `at ${width}`).toBeGreaterThan(found.all / 2);
    expect(found.over, `at ${width}`).toBe(0);
  }
});

test('the list of projects says what licence this is under, and what it links to on this page is there', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Projects' }).click();
  const list = page.getByRole('dialog', { name: 'Projects' });
  await expect(list.getByRole('link', { name: 'source' })).toHaveAttribute('href', 'https://github.com/onion2k/cutup');
  const texts = [
    ['GNU GPL 3.0', 'GNU GENERAL PUBLIC LICENSE'],
    ['others made parts of it', 'copyright (C) 2026-2027 Chris Neale'],
  ] as const;
  for (const [name, says] of texts) {
    // Read and not gone to, as a browser asks for an icon for a page of plain text, which has none.
    const to = await list.getByRole('link', { name }).getAttribute('href');
    expect(await (await page.request.get(to!)).text()).toContain(says);
  }
});
