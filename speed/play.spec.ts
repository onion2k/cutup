/** Criterion 4: four layers at 1080p, two of them in a transition, at 30 frames a second or better, with no stall. */
import type { Page } from '@playwright/test';
import type { Item } from '../src/core/project';
import { expect, item, test, video } from '../smoke/app';

const at = (values: readonly number[], part: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * part))]!;

/** Files by the real input, and the ids of all, with nothing left on the layers. */
async function bring(page: Page, ...names: string[]): Promise<string[]> {
  await page.getByLabel('Add files').setInputFiles(names.map((name) => `speed/clips/${name}`));
  // They come one after another, and it can be played once the first is there.
  await expect
    .poll(() => page.evaluate(() => window.cutup.project().media.length), { timeout: 20_000 })
    .toBe(names.length);
  await expect(page.locator('#status')).toBeEmpty();
  return page.evaluate(() => window.cutup.project().media.map(({ id }) => id));
}
const load = (page: Page, layers: { kind: string; items: Item[] }[]) =>
  page.evaluate(async (layers) => {
    const { media } = window.cutup.project();
    const all = layers.map((layer, i) => ({ id: `n${900 + i}`, ...layer }));
    const problems = await window.cutup.load({ version: 1, frame: 'wide', made: 999, media, layers: all });
    while (!window.cutup.playing.heard) await new Promise((resolve) => setTimeout(resolve, 20));
    return problems;
  }, layers);

/** Plays from the start for so long, and says how it went, the first moment and all. `made` are programs made meanwhile. */
async function play(page: Page, ms: number) {
  const got = await page.evaluate(async (ms) => {
    const stalls: number[] = [];
    const watch = new PerformanceObserver((list) => stalls.push(...list.getEntries().map(({ duration }) => duration)));
    watch.observe({ entryTypes: ['longtask'] });
    const { stage, playing } = window.cutup;
    const before = stage.state;
    const start = performance.now();
    playing.play();
    await new Promise((resolve) => setTimeout(resolve, ms));
    const { drawn, scale, works, waits, late, made } = stage.state;
    const rate = ((drawn - before.drawn) * 1000) / (performance.now() - start);
    const n = Math.min(600, drawn - before.drawn);
    const { width } = await stage.pixels();
    await playing.pause();
    await new Promise((resolve) => setTimeout(resolve, 100));
    watch.disconnect();
    return {
      rate,
      scale,
      width,
      made: made - before.made,
      stalls,
      works: works.slice(-n),
      waits: waits.slice(-n),
      late: late.slice(-n),
    };
  }, ms);
  const { works, waits, late, ...rest } = got;
  const by = (values: number[]) =>
    [at(values, 0.5), at(values, 0.95), at(values, 1)].map((ms) => Number(ms.toFixed(1)));
  return { ...rest, rate: Math.round(got.rate), work: by(works), waits: by(waits), late: by(late) };
}

test('four layers of 1080p and 4K, two in heavy transitions', async ({ page }) => {
  const ids = await bring(page, 'hd1.mp4', 'hd2.mp4', 'hd3.mp4', 'hd4.mp4', 'hd5.mp4', 'uhd.mp4');
  const [a, b, c, d, e, uhd] = ids as [string, string, string, string, string, string];
  const some = { opacity: 0.6 };
  const over = (id: string) => ({ ...some, transition: { id, settings: {} } });
  const problems = await load(page, [
    { kind: 'picture', items: [item('n110', 0, 200, video(a))] },
    {
      kind: 'picture',
      items: [item('n111', 0, 170, video(b), some), item('n112', 20, 180, video(c), over('BokehDissolve'))],
    },
    {
      kind: 'picture',
      items: [item('n113', 0, 170, video(d), some), item('n114', 20, 180, video(uhd), over('CrossZoom'))],
    },
    { kind: 'picture', items: [item('n115', 0, 200, video(e), some)] },
  ]);
  expect(problems).toEqual([]);
  const got = await play(page, 5500);
  console.log(JSON.stringify(got));
  expect(got.width).toBe(1920);
  // Each frame of the video but for a few, while it begins or something else on this machine is at work.
  expect(got.rate).toBeGreaterThanOrEqual(29);
  expect(got.made).toBe(0);
  expect(got.work[1]).toBeLessThan(16);
  expect(Math.max(0, ...got.stalls)).toBeLessThan(50);
});

test('five minutes of sound', async ({ page }) => {
  const [hd, long] = (await bring(page, 'hd1.mp4', 'long.mp4')) as [string, string];
  await load(page, [
    { kind: 'sound', items: [item('n110', 0, 9000, { kind: 'sound', media: long, from: 0, speed: 100 })] },
    { kind: 'picture', items: [item('n111', 0, 300, video(hd))] },
  ]);
  const got = await play(page, 1500);
  console.log(JSON.stringify(got));
  expect(Math.max(0, ...got.stalls)).toBeLessThan(50);
});
