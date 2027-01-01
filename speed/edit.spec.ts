/** The page is never held up for over 50 ms by what is done on it, with large videos open and their pictures being made. */
import { expect, test } from '../smoke/app';
import { opened } from './bring';

test('dragging, trimming, zooming and picking hold nothing up', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByLabel('Add files').setInputFiles(['hd1', 'hd2', 'hd3', 'uhd', 'long'].map((name) => `speed/clips/${name}.mp4`)); // prettier-ignore
  await expect(page.locator('.item')).toHaveCount(5, { timeout: 20_000 });
  await opened(page);
  // Closer, with the most there is to draw of each.
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.evaluate(() => {
    const kept = window as unknown as { stalls: number[]; frames: number };
    [kept.stalls, kept.frames] = [[], 0];
    new PerformanceObserver((list) => kept.stalls.push(...list.getEntries().map(({ duration }) => duration))).observe({ entryTypes: ['longtask'] }); // prettier-ignore
    const count = () => {
      kept.frames++;
      requestAnimationFrame(count);
    };
    count();
  });
  const start = Date.now();
  const drag = async (index: number, from: number, by: number) => {
    const box = (await page.locator('.item').nth(index).boundingBox())!;
    const x = from < 0 ? box.x + box.width + from : box.x + from;
    await page.mouse.move(x, box.y + 12);
    await page.mouse.down();
    await page.mouse.move(x + by, box.y + 12, { steps: 60 });
    await page.mouse.up();
  };
  await drag(0, 100, 200);
  await drag(0, 3, 150);
  for (const name of ['Zoom out', 'Zoom in', 'Fit']) await page.getByRole('button', { name, exact: true }).click();
  await page.locator('.join').first().click();
  await page.getByRole('button', { name: 'Pick another' }).click();
  for (const name of ['Whip pan', 'Ink', 'Bokeh']) await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Back to the details' }).click();
  const slider = (await page.getByRole('slider', { name: 'Length' }).boundingBox())!;
  await page.mouse.move(slider.x + 40, slider.y + 10);
  await page.mouse.down();
  await page.mouse.move(slider.x + 200, slider.y + 10, { steps: 60 });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  const seconds = (Date.now() - start) / 1000;
  const { stalls, frames } = await page.evaluate(() => {
    const { stalls, frames } = window as unknown as { stalls: number[]; frames: number };
    return { stalls, frames };
  });
  console.log(JSON.stringify({ stalls, rate: Math.round(frames / seconds), seconds }));
  expect(stalls.filter((ms) => ms > 50)).toEqual([]);
});
