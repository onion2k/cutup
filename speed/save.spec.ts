/** Criterion 6: a minute of two layers is saved in under 20 seconds, on the real graphics card, and Cancel stops it at once. */
import { execFileSync } from 'node:child_process';
import { expect, item, open, svg, test, video } from '../smoke/app';
import { bring, load } from './bring';

test.setTimeout(90_000);

test('a minute of two layers, with sound', async ({ page }, info) => {
  const [a, b, long] = (await bring(page, 'hd1.mp4', 'hd2.mp4', 'long.mp4')) as [string, string, string];
  const over = { place: { x: 0.75, y: 0.75, size: 0.45, turn: 0 }, opacity: 0.9 };
  const all = (first: number, media: string, more: object) =>
    Array.from({ length: 7 }, (_, i) =>
      item(`n${first + i}`, i * 260, 300 - (i === 6 ? 60 : 0), video(media), {
        ...more,
        ...(i ? { transition: { id: 'CrossZoom', settings: {} } } : {}),
      }),
    );
  await load(page, [
    { kind: 'sound', items: [item('n600', 0, 1800, { kind: 'sound', media: long, from: 0, speed: 100 })] },
    { kind: 'picture', items: all(700, a, {}) },
    { kind: 'picture', items: all(800, b, over) },
  ]);
  const save = page.getByRole('button', { name: 'Save', exact: true });

  // Called off first, a good way in, when most is under way.
  await save.click();
  await expect.poll(() => page.locator('#made').evaluate((made: HTMLProgressElement) => made.value)).toBeGreaterThan(0.05); // prettier-ignore
  const took = await page.evaluate(async () => {
    const start = performance.now();
    document.getElementById('cancel')!.click();
    while (!document.getElementById('saving')!.hidden) await new Promise((resolve) => setTimeout(resolve));
    return performance.now() - start;
  });
  expect(took).toBeLessThan(100);

  await page.evaluate(() => {
    const kept = window as unknown as { stalls: number[] };
    kept.stalls = [];
    new PerformanceObserver((list) => kept.stalls.push(...list.getEntries().map(({ duration }) => duration))).observe({ entryTypes: ['longtask'] }); // prettier-ignore
  });
  const start = Date.now();
  const coming = page.waitForEvent('download', { timeout: 60_000 });
  await save.click();
  const down = await coming;
  const seconds = (Date.now() - start) / 1000;
  const path = info.outputPath('saved.mp4');
  await down.saveAs(path);
  const stalls = await page.evaluate(() => (window as unknown as { stalls: number[] }).stalls);
  const told = execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_name,width,height,nb_read_packets,duration,bit_rate,color_range,color_space', '-of', 'compact', path]).toString(); // prettier-ignore
  console.log(JSON.stringify({ seconds, cancel: Math.round(took), stalls, told }));
  expect(told).toMatch(/h264.*width=1920.*height=1080.*nb_read_packets=1800/);
  expect(told).toMatch(/aac.*duration=60\.0/);
  expect(Math.max(0, ...stalls)).toBeLessThan(50);
  expect(seconds).toBeLessThan(20);
});

test('its colours are right to a decoder that is not the browser', async ({ page }, info) => {
  const colours = ['#117744', '#cc5522', '#1122cc', '#ffffff', '#000000', '#808080'];
  const bars = colours.map((fill, i) => `<rect x="${i * 50}" width="50" height="180" fill="${fill}"/>`).join('');
  const [media] = (await open(page, svg(bars, 'width="300" height="180"'))) as [string];
  for (const frame of ['wide', 'tall'] as const) {
    // Large enough to cover the frame, for its middle to be all bars.
    const place = { x: 0.5, y: 0.5, size: 1, turn: 0 };
    await load(page, [{ kind: 'picture', items: [item('n600', 0, 10, { kind: 'image', media }, { place })] }]);
    await page.getByLabel('Shape of the video').selectOption(frame);
    const coming = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const path = info.outputPath(`${frame}.mp4`);
    await (await coming).saveAs(path);
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-vf', 'select=eq(n\\,9),scale=in_color_matrix=bt709:sws_flags=accurate_rnd+full_chroma_int', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); // prettier-ignore
    const [width, height] = frame === 'wide' ? [1920, 1080] : [1080, 1920];
    const across = frame === 'wide' ? 1800 : 1080;
    const seen = colours.map((_, i) => {
      const x = Math.round((width - across) / 2 + ((i + 0.5) * across) / 6);
      return [...raw.subarray(((height / 2) * width + x) * 3).subarray(0, 3)];
    });
    console.log(frame, JSON.stringify(seen));
    seen.forEach((got, i) =>
      got.forEach((value, k) => {
        const wanted = parseInt(colours[i]!.slice(1 + k * 2, 3 + k * 2), 16);
        expect(Math.abs(value - wanted), `${colours[i]} in ${frame}: ${got.join()}`).toBeLessThanOrEqual(6);
      }),
    );
  }
});
