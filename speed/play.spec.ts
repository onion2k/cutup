/** Criterion 4: four layers at 1080p, each with an effect and two of them in a transition, at 30 frames a second or better, with no stall. */
import type { Page } from '@playwright/test';
import { expect, item, test, video } from '../smoke/app';
import { bring, load } from './bring';

const at = (values: readonly number[], part: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * part))]!;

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

test('four layers of 1080p and 4K, each with an effect and two in heavy transitions', async ({ page }) => {
  const ids = await bring(page, 'hd1.mp4', 'hd2.mp4', 'hd3.mp4', 'hd4.mp4', 'hd5.mp4', 'uhd.mp4');
  const [a, b, c, d, e, uhd] = ids as [string, string, string, string, string, string];
  const some = { opacity: 0.6 };
  const on = (id: string) => ({ effects: [{ id, settings: {}, strength: 1 }] });
  const over = (id: string) => ({ ...some, transition: { id, settings: {} } });
  const problems = await load(page, [
    { kind: 'picture', items: [item('n110', 0, 200, video(a), on('Blur'))] },
    {
      kind: 'picture',
      items: [
        item('n111', 0, 170, video(b), { ...some, ...on('Colour') }),
        item('n112', 20, 180, video(c), { ...over('BokehDissolve'), ...on('Bend') }),
      ],
    },
    {
      kind: 'picture',
      items: [
        item('n113', 0, 170, video(d), { ...some, ...on('Glitch') }),
        item('n114', 20, 180, video(uhd), { ...over('CrossZoom'), ...on('Duotone') }),
      ],
    },
    { kind: 'picture', items: [item('n115', 0, 200, video(e), { ...some, ...on('Grain') })] },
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

test('two cards over a video, with all their words on their way letter by letter', async ({ page }) => {
  const [hd] = (await bring(page, 'hd1.mp4')) as [string];
  const appears = { id: 'pop', by: 'letter', lasts: 150 } as const;
  const text = 'A long title, of as many words as anybody would ever put on a card. '.repeat(3);
  const words = { name: 'Somebody with a name', role: 'Whoever does this kind of thing' };
  const problems = await load(page, [
    { kind: 'picture', items: [item('n110', 0, 200, video(hd))] },
    { kind: 'picture', items: [item('n111', 0, 200, { kind: 'title', text, style: 'title', words, appears }, { opacity: 0.6 })] }, // prettier-ignore
    { kind: 'picture', items: [item('n112', 0, 200, { kind: 'title', text: '', style: 'strip', words, appears })] },
  ]);
  expect(problems).toEqual([]);
  const got = await play(page, 4800);
  console.log(JSON.stringify(got));
  expect(got.rate).toBeGreaterThanOrEqual(29);
  expect(got.work[1]).toBeLessThan(16);
  expect(Math.max(0, ...got.stalls)).toBeLessThan(50);
});

test('credits that roll and a strip that slides, over a video', async ({ page }) => {
  const [hd] = (await bring(page, 'hd1.mp4')) as [string];
  const by = { by: 'word', lasts: 30 } as const;
  const words = { name: 'Somebody with a name', role: 'Whoever does this kind of thing' };
  const text = 'Filmed by: Somebody\n'.repeat(24);
  const problems = await load(page, [
    { kind: 'picture', items: [item('n110', 0, 200, video(hd))] },
    { kind: 'picture', items: [item('n111', 0, 200, { kind: 'title', text, style: 'list', appears: { id: 'roll', ...by } }, { opacity: 0.6 })] }, // prettier-ignore
    { kind: 'picture', items: [item('n112', 0, 200, { kind: 'title', text: '', style: 'strip', words, appears: { id: 'across', ...by } })] }, // prettier-ignore
  ]);
  expect(problems).toEqual([]);
  const got = await play(page, 4800);
  console.log(JSON.stringify(got));
  expect(got.rate).toBeGreaterThanOrEqual(29);
  expect(got.work[1]).toBeLessThan(16);
  expect(Math.max(0, ...got.stalls)).toBeLessThan(50);
});

test('captions whose words come as they are said, five to a second, over a video', async ({ page }) => {
  await bring(page, 'long.mp4');
  for (const follows of ['arrive', 'box', 'single'] as const) {
    const problems = await page.evaluate(async (follows) => {
      const was = window.cutup.project();
      const [file] = was.media;
      const words = Array.from({ length: 25 }, (_, i) => ({ says: `word${i}`, from: i * 600, to: i * 600 + 500 }));
      const captions = [0, 1, 2].map((nth) => {
        const its = words.slice(nth * 8, nth * 8 + 8);
        return { says: its.map(({ says }) => says).join(' '), from: its[0]!.from, to: its.at(-1)!.to };
      });
      const lies = { x: 0, y: 0, size: 1, turn: 0, opacity: 1, volume: 1 };
      const one = { id: 'n110', at: 0, lasts: 160, ...lies, content: { kind: 'video' as const, media: file!.id, from: 0, speed: 100 } }; // prettier-ignore
      const media = [{ ...file!, captions, words }];
      return window.cutup.load({ ...was, follows, media, layers: [{ id: 'n900', kind: 'picture', items: [one] }] });
    }, follows);
    expect(problems).toEqual([]);
    const got = await play(page, 4600);
    console.log(follows, JSON.stringify(got));
    expect(got.rate).toBeGreaterThanOrEqual(29);
    expect(got.work[1]).toBeLessThan(16);
    expect(Math.max(0, ...got.stalls)).toBeLessThan(50);
  }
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
