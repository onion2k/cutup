/** Playing: the picture, its videos and the sound, all kept in step. */
import type { Page } from '@playwright/test';
import { expect, go, item, lay, mediaOf, numbers, open, shown, test, video, WHOLE } from './app';

const PLAYS = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }; // prettier-ignore
test.use({ launchOptions: PLAYS });
// Each measures time, so none is to have another's work beside it: they are run by themselves, by `run.mjs`.

/** What the videos on the left and right show, again and again as it plays for so long. */
const HALVES = [0.25, 0.75].map((x) => ({ x: x - 0.9375 / 4, y: 0.25, width: 0.9375 / 2, height: 0.5 }));
const at = (x: number) => ({ place: { x, y: 0.5, size: 0.5, turn: 0 } });

test('each video keeps to its place through cuts and transitions, at any speed, with nothing made as it plays', async ({
  page,
}) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  const ink = { transition: { id: 'InkBleed', settings: {} } };
  const whip = { transition: { id: 'WhipPan', settings: {} } };
  const odd = { transition: { id: 'FromTheFuture', settings: {} } };
  const tiny = { place: { x: 0.5, y: 0.05, size: 0.08, turn: 0 } };
  await lay(
    page,
    [item('n10', 0, 75, video(thirty), at(0.25)), item('n11', 75, 80, video(thirty, 0), at(0.25))],
    [item('n12', 0, 40, video(thirty), at(0.75)), item('n13', 40, 100, video(thirty, 500, 50), at(0.75))],
    // Out of sight behind nothing, for what comes and goes to be drawn all the while.
    [
      item('n14', 0, 50, video(thirty), { place: { x: 0.5, y: 0.95, size: 0.08, turn: 0 } }),
      item('n15', 30, 60, video(thirty), { ...ink, place: { x: 0.5, y: 0.95, size: 0.08, turn: 0 } }),
      item('n16', 80, 60, video(thirty), { ...whip, place: { x: 0.5, y: 0.95, size: 0.08, turn: 0 } }),
    ],
    [item('n17', 95, 20, video(thirty), tiny), item('n18', 105, 20, video(thirty), { ...odd, ...tiny })],
  );
  const made = await page.evaluate(() => window.cutup.stage.state.made);
  await page.evaluate(() => window.cutup.playing.play());
  const seen: { frame: number; numbers: number[] }[] = [];
  while ((seen.at(-1)?.frame ?? 0) < 130) seen.push(await numbers(page, ...HALVES));
  expect(await page.evaluate(() => window.cutup.stage.state.made)).toBe(made);
  // One to place things, one for those whose edges go on round them, and one for each transition. That which is not known is a fade.
  expect(made).toBe(5);

  const off = seen.map(({ frame, numbers: [left, right] }) => [
    frame,
    left! - (frame < 75 ? frame : frame - 75),
    right! - (frame < 40 ? frame : 5 + Math.floor((frame - 40 + 0.5) / 2)),
  ]);
  expect(seen.length).toBeGreaterThan(25);
  // Through each cut as well, as what comes next has set off before it.
  for (const [frame, left, right] of off) {
    expect(Math.abs(left!), `the left at ${frame}: ${JSON.stringify(off)}`).toBeLessThanOrEqual(2);
    expect(Math.abs(right!), `the right at ${frame}: ${JSON.stringify(off)}`).toBeLessThanOrEqual(2);
  }
});

/** Three seconds of a clip that is seen and heard, ready to be played. */
async function both(page: Page, media: string) {
  const heard = item('n20', 0, 90, { kind: 'sound', media, from: 0, speed: 100 });
  await page.evaluate(
    async ([sound, picture]) => {
      const { media } = window.cutup.project();
      const layers = [
        { id: 'n1', kind: 'sound', items: [sound] },
        { id: 'n2', kind: 'picture', items: [picture] },
      ];
      await window.cutup.load({ version: 1, frame: 'wide', made: 99, media, layers });
    },
    [heard, item('n21', 0, 90, video(media))],
  );
  await expect.poll(() => page.evaluate(() => window.cutup.playing.heard)).toBe(true);
}

test('the sound leads, and the picture is within 50 ms of it', async ({ page }) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  // A browser that has drawn nothing yet stands still for a third of a second as it begins to, where that is done in software. So it
  // plays with no sound first, and the sound is still heard from its own first moment.
  await lay(page, [item('n22', 0, 90, video(thirty))]);
  await page.evaluate(() => window.cutup.playing.play());
  await page.waitForTimeout(1000);
  await page.evaluate(async () => {
    await window.cutup.playing.pause();
    await window.cutup.playing.go(0);
  });
  await both(page, thirty);
  const before = await page.evaluate(() => {
    const { length } = window.cutup.stage.state.late;
    window.cutup.playing.play();
    return length;
  });
  await page.waitForTimeout(2000);
  // Each frame drawn is exactly the one for its moment, so it is only late by as long as it takes.
  const late = await page.evaluate((before) => window.cutup.stage.state.late.slice(before), before);
  expect(late.length).toBeGreaterThan(40);
  expect(late.sort((a, b) => a - b)[Math.floor(late.length * 0.95)]).toBeLessThan(0.05 * 1000);
  const steps = await page.evaluate(() => [...window.cutup.playing.steps]);
  // From the very first, so that it never leaps to where the sound was wrongly begun.
  expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.1);
  // A tenth of what lies between them is made up with each frame, where that is not far.
  const apart = steps.slice(20).map((step) => Math.abs(step) * 10);
  expect(apart.length).toBeGreaterThan(20);
  // The sound is there, or nothing would ever be made up.
  expect(steps.some(Boolean)).toBe(true);
  expect(apart.sort((a, b) => a - b)[Math.floor(apart.length * 0.95)]).toBeLessThan(0.05);
});

test('played again after a pause it goes on from there, and never leaps after the sound', async ({ page }) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  await both(page, thirty);
  await page.evaluate(() => window.cutup.playing.play());
  await page.waitForTimeout(800);
  await page.evaluate(() => window.cutup.playing.pause());
  // Long enough for the sound to be put to rest, and for Chrome to forget how late it is heard.
  await page.waitForTimeout(500);
  await page.evaluate(() => window.cutup.playing.play());
  await page.waitForTimeout(800);
  const steps = await page.evaluate(() => [...window.cutup.playing.steps]);
  expect(steps.length).toBeGreaterThan(20);
  // The sound is gone by, or it could not leap at all.
  expect(steps.some(Boolean)).toBe(true);
  expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.1);
});

test('a video that only the browser can read keeps to its place as well, through a cut', async ({ page }) => {
  const [mp4, webm] = (await open(page, 'thirty.mp4', 'thirty.webm')) as [string, string];
  const players = () => page.evaluate(() => window.cutup.stage.state.apart.length);
  await lay(page, [item('n9', 0, 20, video(mp4))]);
  expect(await players()).toBe(0);
  await lay(page, [item('n10', 0, 45, video(webm)), item('n11', 45, 80, video(webm))]);
  await go(page, 20);
  expect(await players()).toBeGreaterThan(0);
  expect((await numbers(page, WHOLE)).numbers).toEqual([20]);
  await go(page, 0);
  await page.evaluate(() => window.cutup.playing.play());
  const off: [number, number][] = [];
  while ((off.at(-1)?.[0] ?? 0) < 110) {
    const { frame, numbers: seen } = await numbers(page, WHOLE);
    off.push([frame, seen[0]! - (frame < 45 ? frame : frame - 45)]);
  }
  // It goes by itself, and takes a moment to be seen to: longer, where it is just begun.
  const far = off.filter(([, by]) => Math.abs(by) > 2);
  expect(far.length / off.length, JSON.stringify(off)).toBeLessThan(0.15);
  expect(Math.max(...off.map(([, by]) => Math.abs(by))), JSON.stringify(off)).toBeLessThanOrEqual(8);
});

test('what is heard is where it is seen, trimmed, split and at another speed', async ({ page }) => {
  // A tone of 20 ms each half second, but for the very beginning.
  const [heard, webm] = (await open(page, 'heard.mp4', 'heard.webm')) as [string, string];
  expect((await mediaOf(page)).map((one) => one.heard)).toEqual([true, true]);
  /** When it begins to be loud, in frames. */
  const tones = () =>
    page.evaluate(async () => {
      while (!window.cutup.playing.heard) await new Promise((resolve) => setTimeout(resolve, 20));
      const { left } = window.cutup.playing.mix!;
      const found: number[] = [];
      let quiet = Infinity;
      left.forEach((value, i) => {
        quiet = Math.abs(value) > 0.05 ? 0 : quiet + 1;
        if (!quiet && (!found.length || i / 1600 - found.at(-1)! > 3)) found.push(i / 1600);
      });
      return found;
    });
  // Of the first, what is at 15 and 30; of the second, 15 and 30 where it begins at 10; and twice as fast.
  const long = [15, 30, 65, 80, 107.5, 115];
  // This one is over after a second.
  const short = [15, 65, 107.5];
  for (const [media, want] of [
    [heard, long],
    [webm, short],
  ] as const) {
    // prettier-ignore
    await lay(page, [item('n10', 0, 40, video(media)), item('n11', 60, 25, video(media, 1000)), item('n12', 100, 20, video(media, 0, 200))]); // prettier-ignore
    const found = await tones();
    expect(found.map((at) => Math.round(at * 2) / 2)).toEqual(want);
  }
});

test('it can be played, held, gone about in and changed while it plays, and stops at its end', async ({ page }) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  await lay(page, [item('n10', 0, 60, video(thirty))]);
  const state = () =>
    page.evaluate(() => ({ on: window.cutup.playing.on, frame: Math.floor(window.cutup.playing.seconds * 30) }));
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Pause' }).click();
  const held = await state();
  expect(held.on).toBe(false);
  expect(held.frame).toBeGreaterThan(5);
  // Held, it shows just the frame that it says.
  await go(page, held.frame);
  expect(await numbers(page, WHOLE)).toEqual({ frame: held.frame, numbers: [held.frame] });

  // While it plays: to another place, then with another project.
  await page.getByRole('button', { name: 'Play' }).click();
  await go(page, 5);
  await page.waitForTimeout(400);
  expect((await state()).frame).toBeLessThan(40);
  await lay(page, [item('n10', 0, 40, video(thirty, 1000))]);
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  expect(await state()).toEqual({ on: false, frame: 40 });
  await expect.poll(async () => (await numbers(page, WHOLE)).numbers).toEqual([49]);
  // And again from the beginning.
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(200);
  expect((await state()).frame).toBeLessThan(25);
});

test('it goes on playing once a lost graphics card is given back', async ({ page }) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  await lay(page, [item('n10', 0, 85, video(thirty))]);
  await page.evaluate(() => {
    window.cutup.playing.play();
    setTimeout(() => window.cutup.stage.lose(300), 200);
  });
  await expect(page.locator('#status')).toContainText('taken away');
  await expect(page.locator('#status')).toHaveText('');
  await page.waitForTimeout(300);
  const { frame, numbers: seen } = await numbers(page, WHOLE);
  expect(frame).toBeGreaterThan(15);
  expect(seen).toEqual([frame]);
});

test('what goes on round a clip in a shape unlike its own takes little longer to draw than the clip', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const [tall] = (await open(page, 'tall.mp4')) as [string];
  await lay(page, [item('n1', 0, 30, video(tall))]);
  const drawn = (fit: 'fill' | 'cover') => [{ layer: 'a', one: shown('n1', video(tall), { seconds: 0.35, fit }) }];
  // In turns, so that whatever else the machine does is in both. The first of each makes things ready.
  const [round, alone] = await page.evaluate(
    async (both) => {
      const took: number[][] = both.map(() => []);
      for (let i = 0; i < 12; i++)
        for (const [which, seen] of both.entries()) {
          const began = performance.now();
          await window.cutup.stage.see(seen);
          if (i) took[which]!.push(performance.now() - began);
        }
      return took.map((all) => all.sort((a, b) => a - b)[5]!);
    },
    [drawn('fill'), drawn('cover')],
  );
  // It was 15 times as long, and a tall video took six times as long to save, when each dot was worked out by itself.
  expect(round! / alone!).toBeLessThan(8);
});
