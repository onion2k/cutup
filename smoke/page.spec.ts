/** The page as anybody works it. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { BRICKS, expect, LEAVES, project, test } from './app';

const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });

test('files are lined up with a transition between each, and what cannot be used is named', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Play' })).toBeDisabled();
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
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  // prettier-ignore
  test(`it is worked by the keyboard, and fits, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await page.getByLabel('Add files').setInputFiles([picture('a.svg', LEAVES), picture('b.svg', BRICKS)]);
    await expect(page.locator('#time')).toHaveText('0:00.0 of 0:07.0');
    const place = page.getByRole('slider', { name: 'Place in the video' });
    await place.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBe(2);
    await expect(place).toHaveAttribute('aria-valuetext', '0:00.1 of 0:07.0');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused();
    await page.keyboard.press('Space');
    await page.evaluate(() => window.cutup.go(104));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over).toBeLessThanOrEqual(0);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('button, .button, #at, a')].filter((one) => one.getBoundingClientRect().height < 44)
        .map((one) => one.textContent)); // prettier-ignore
    expect(small).toEqual([]);
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/page-${width}.png`, await page.screenshot());
  });

test('all there is to download is small', () => {
  const files = readdirSync('dist/assets').map((name) => gzipSync(readFileSync(`dist/assets/${name}`)).length);
  expect(files.reduce((sum, size) => sum + size, 0) / 1000).toBeLessThan(60);
});
