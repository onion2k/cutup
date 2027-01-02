/** Cutup in a browser with no window, and what an assistant can do there, by which the tour is put together. */
import { chromium } from '@playwright/test';

/** As large as a frame of the tour, with everything on the page half as large again as it usually is. */
const SIZE = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 };

export const browser = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ready = (page) => page.waitForFunction(() => 'cutup' in window);

/** A page with nothing in it, or with a project that was exported. */
export async function openApp(its, base, project, size = SIZE) {
  const context = await its.newContext(size);
  // What is unfolded, as somebody has it who has used it for a while.
  await context.addInitScript(() => localStorage.setItem('cutup folds', JSON.stringify(['move'])));
  const page = await context.newPage();
  page.on('pageerror', ({ message }) => console.warn('The page:', message));
  page.on('console', (one) => one.type() === 'error' && console.warn('The page:', one.text()));
  await page.goto(base);
  await ready(page);
  if (project) {
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await Promise.all([page.waitForEvent('load'), page.locator('#bundle').setInputFiles(project)]);
    await ready(page);
  }
  return page;
}
/** Loads it again, which leaves what it has and has nobody at it. */
export async function afresh(page) {
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await ready(page);
}

/** Has an assistant's tool do something, waits for it, and stops at the first thing it refuses. */
export async function ask(page, name, input = {}) {
  const call = (name, input) =>
    page.evaluate(async ([name, input]) => (await window.cutup.assistant()).call(name, input), [name, input]);
  let got = await call(name, input);
  while (got.goes_on) {
    await page.waitForTimeout(1000);
    const now = await call('state', {});
    if (now.going_on) continue;
    got = now.came_of_the_last ?? now;
  }
  if (got.refused) throw new Error(`${name}: ${got.refused}`);
  return got;
}
/** Hands files over, and gives their ids in the same order. */
export async function handOver(page, paths) {
  await ask(page, 'files');
  await page.getByLabel('Files for the assistant').setInputFiles(paths);
  const names = paths.map((path) => path.split('/').at(-1));
  await page.waitForFunction((names) => {
    const { media } = window.cutup.project();
    return names.every((name) => media.some((one) => one.name === name));
  }, names);
  const media = await page.evaluate(() => window.cutup.project().media);
  return names.map((name) => media.findLast((one) => one.name === name).id);
}
/** The project that is open, as a file. */
export async function backUp(page, to) {
  await page.evaluate(() => window.cutup.keeping.flush());
  const [file] = await Promise.all([page.waitForEvent('download'), ask(page, 'save', { as: 'project' })]);
  await file.saveAs(to);
}
