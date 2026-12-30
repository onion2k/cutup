/** Large videos on the page, and any project made of them. */
import type { Page } from '@playwright/test';
import type { Item } from '../src/core/project';
import { expect } from '../smoke/app';

/** Files by the real input, and the ids of all, with nothing left on the layers. */
export async function bring(page: Page, ...names: string[]): Promise<string[]> {
  await page.getByLabel('Add files').setInputFiles(names.map((name) => `speed/clips/${name}`));
  // They come one after another, and it can be played once the first is there.
  await expect
    .poll(() => page.evaluate(() => window.cutup.project().media.length), { timeout: 20_000 })
    .toBe(names.length);
  await expect(page.locator('#status')).toBeEmpty();
  return page.evaluate(() => window.cutup.project().media.map(({ id }) => id));
}
export const load = (page: Page, layers: { kind: string; items: Item[] }[]) =>
  page.evaluate(async (layers) => {
    const { media } = window.cutup.project();
    const all = layers.map((layer, i) => ({ id: `n${900 + i}`, ...layer }));
    const problems = await window.cutup.load({ version: 1, frame: 'wide', made: 999, media, layers: all });
    while (!window.cutup.playing.heard) await new Promise((resolve) => setTimeout(resolve, 20));
    return problems;
  }, layers);
