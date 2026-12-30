/** Projects of large videos: kept, exported and opened again without the page standing still. */
import { statSync } from 'node:fs';
import { expect, test } from '../smoke/app';
import { bring } from './bring';

test('370 MB of videos are kept, exported, and opened again', async ({ page }) => {
  const watch = () =>
    page.evaluate(() => {
      const kept = window as unknown as { stalls: number[] };
      kept.stalls = [];
      new PerformanceObserver((list) => kept.stalls.push(...list.getEntries().map(({ duration }) => duration))).observe({ entryTypes: ['longtask'] }); // prettier-ignore
    });
  const stalls = () => page.evaluate(() => (window as unknown as { stalls: number[] }).stalls.splice(0));
  const start = performance.now();
  await bring(page, 'hd1.mp4', 'hd2.mp4', 'hd3.mp4', 'hd4.mp4', 'hd5.mp4', 'uhd.mp4');
  await expect(page.locator('#keeping')).toHaveText('Kept in this browser as you go.');
  // By what is in the database, and not by what the page says of it.
  const there = () =>
    page.evaluate(() => new Promise<number>((resolve) => {
      const asked = indexedDB.open('cutup');
      asked.onsuccess = () => {
        const all = asked.result.transaction('files').objectStore('files').getAll();
        all.onsuccess = () => resolve((all.result as File[]).reduce((sum, { size }) => sum + size, 0));
      };
    })); // prettier-ignore
  await expect.poll(there, { intervals: [20] }).toBeGreaterThan(360e6);
  const kept = performance.now() - start;
  await page.waitForTimeout(1000);
  await watch();

  const begun = performance.now();
  const coming = page.waitForEvent('download', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const down = await coming;
  const exported = performance.now() - begun;
  const path = await down.path();
  expect(statSync(path).size).toBeGreaterThan(360e6);
  const exporting = await stalls();

  await page.getByRole('button', { name: 'Projects' }).click();
  const sent = performance.now();
  await page.getByLabel('Open a project file').setInputFiles(path);
  await expect(page.locator('#told')).toContainText('Opening');
  const old = page.url();
  await page.waitForURL((url) => url.href !== old, { timeout: 20_000 });
  await page.waitForFunction(() => 'cutup' in window && window.cutup.project().media.length === 6);
  const imported = performance.now() - sent;
  await expect(page.locator('#status')).toBeEmpty();

  const again = performance.now();
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window && window.cutup.project().media.length === 6);
  const opened = performance.now() - again;
  console.log(JSON.stringify({ kept, exported, exporting, imported, opened }));
  expect(Math.max(0, ...exporting)).toBeLessThan(50);
  expect(exported).toBeLessThan(10_000);
  expect(opened).toBeLessThan(3000);
});
