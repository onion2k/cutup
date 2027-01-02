/** Criterion 4: four layers at 1080p, each with an effect and two of them in a transition, at 30 frames a second or better, with no stall. */
import type { Page } from '@playwright/test';
import { LAYOUTS } from '../src/core/panes';
import type { Panes } from '../src/core/project';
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

test('two cards over a video, whose words come into focus by the letter and leave so', async ({ page }) => {
  const [hd] = (await bring(page, 'hd1.mp4')) as [string];
  const appears = { id: 'focus', by: 'letter', lasts: 75 } as const;
  const leaves = { ...appears, lasts: 150 };
  const text = 'A long title, of as many words as anybody would ever put on a card. '.repeat(3);
  const words = { name: 'Somebody with a name', role: 'Whoever does this kind of thing' };
  const problems = await load(page, [
    { kind: 'picture', items: [item('n110', 0, 200, video(hd))] },
    { kind: 'picture', items: [item('n111', 0, 200, { kind: 'title', text, style: 'title', words, appears, leaves }, { opacity: 0.6 })] }, // prettier-ignore
    {
      kind: 'picture',
      items: [item('n112', 0, 200, { kind: 'title', text: '', style: 'strip', words, appears, leaves })],
    },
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
  const [hd] = (await bring(page, 'hd1.mp4')) as [string];
  await load(page, [{ kind: 'picture', items: [item('n110', 0, 160, video(hd))] }]);
  for (const follows of ['arrive', 'box', 'single'] as const) {
    const seen = await page.evaluate(async (follows) => {
      const was = window.cutup.project();
      const words = Array.from({ length: 24 }, (_, i) => ({ says: `word${i}`, from: i * 600, to: i * 600 + 500 }));
      const captions = [0, 8, 16].map((first) => {
        const its = words.slice(first, first + 8);
        return { says: its.map(({ says }) => says).join(' '), from: its[0]!.from, to: its.at(-1)!.to };
      });
      const at = async () => (await window.cutup.go(60), (await window.cutup.pixels()).data);
      const put = (more: object) => window.cutup.load({ ...was, follows, media: was.media.map((one) => ({ ...one, ...more })) }); // prettier-ignore
      await put({ captions: [], words: [] });
      const without = await at();
      const problems = await put({ captions, words });
      const data = await at();
      await window.cutup.go(0);
      return { problems, dots: data.reduce((sum, one, i) => sum + (Math.abs(one - without[i]!) > 60 ? 1 : 0), 0) };
    }, follows);
    expect(seen.problems).toEqual([]);
    // They are there to be drawn at all.
    expect(seen.dots).toBeGreaterThan(1000);
    const got = await play(page, 4600);
    console.log(follows, JSON.stringify(got));
    expect(got.rate).toBeGreaterThanOrEqual(29);
    expect(got.work[1]).toBeLessThan(16);
    expect(Math.max(0, ...got.stalls)).toBeLessThan(50);
  }
});

test('a recording in a frame beside another clip, gone in to and pointed at, over the background', async ({ page }) => {
  const [hd, uhd] = (await bring(page, 'hd1.mp4', 'uhd.mp4')) as [string, string];
  const { places } = LAYOUTS.beside;
  const of = (i: 0 | 1) => Object.fromEntries(Object.entries(places).map(([shape, two]) => [shape, two[i]])) as unknown as Panes; // prettier-ignore
  // It goes in, stays and comes out again twice as this plays, and its marks go along, drawn anew for each frame.
  const zooms = [
    { id: 'n301', at: 10, lasts: 70, box: [0.5, 0.5, 0.4, 0.4] as const },
    { id: 'n302', at: 90, lasts: 60, box: [0.1, 0.1, 0.3, 0.3] as const },
  ];
  const marks = [
    { id: 'n303', at: 5, lasts: 150, kind: 'arrow', from: [0.2, 0.2], to: [0.7, 0.7] },
    { id: 'n304', at: 15, lasts: 140, kind: 'circle', from: [0.55, 0.55], to: [0.85, 0.85] },
  ] as const;
  const problems = await load(page, [
    { kind: 'picture', items: [item('n110', 0, 200, video(hd), { panes: of(0), mount: { kind: 'browser', says: 'example.com' }, zooms, marks })] }, // prettier-ignore
    { kind: 'picture', items: [item('n111', 0, 200, video(uhd), { panes: of(1), fit: 'cover' })] },
  ]);
  expect(problems).toEqual([]);
  const got = await play(page, 5500);
  console.log(JSON.stringify(got));
  expect(got.rate).toBeGreaterThanOrEqual(29);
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
