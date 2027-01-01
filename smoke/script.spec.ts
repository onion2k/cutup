/** The script: written, put in order, undone, kept and exported, and read from in large type, as somebody does it. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, go, late, project, test } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const says = async (page: Page) => ((await project(page)).script ?? []).map((one) => one.says);
const sees = async (page: Page) => ((await project(page)).script ?? []).map((one) => one.sees);
const box = (page: Page, what: 'Narration' | 'Visuals', shot: number) => page.getByRole('textbox', { name: `${what} of shot ${shot}`, exact: true }); // prettier-ignore
const tab = (page: Page) => page.getByRole('tab', { name: 'Script' }).click();
const type = (page: Page, words: string) => page.keyboard.type(words);
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
/** Pastes as the keyboard does, by the browser's own clipboard. */
async function paste(page: Page, text: string): Promise<void> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((text) => navigator.clipboard.writeText(text), text);
  await page.keyboard.press('ControlOrMeta+v');
}
async function three(page: Page): Promise<void> {
  await tab(page);
  await page.getByRole('button', { name: 'Add a shot' }).click();
  await paste(page, 'One.\n\nTwo.\n\nThree.');
  await expect(box(page, 'Narration', 3)).toHaveValue('Three.');
}

test('it is typed from the first shot to the last without the mouse', async ({ page }) => {
  await tab(page);
  await page.getByRole('button', { name: 'Add a shot' }).press('Enter');
  await expect(box(page, 'Narration', 1)).toBeFocused();
  await type(page, 'Hello there.');
  await page.keyboard.press('Shift+Enter');
  await type(page, 'I am here.');
  await page.keyboard.press('Tab');
  await type(page, 'Me at a desk');
  await page.keyboard.press('Enter');
  await expect(box(page, 'Narration', 2)).toBeFocused();
  await type(page, 'Three things');
  await page.keyboard.press('Enter');
  await type(page, 'Bye');
  expect(await says(page)).toEqual(['Hello there.\nI am here.', 'Three things', 'Bye']);
  expect(await sees(page)).toEqual(['Me at a desk', '', '']);
  // Eight words, and two stops of 0.4 s.
  await expect(page.locator('#script-about')).toContainText('About 4 seconds to say. That is a guess');
  await expect(page.locator('#shots .shot').first()).toContainText('about 3 s');

  // Cut in the middle and joined again, with the keyboard where it was.
  await box(page, 'Narration', 2).focus();
  // By the arrows alone, as Home goes to the start of a line on some computers and not on others.
  for (let i = 0; i < 'Three things'.length; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 'Three'.length; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  expect(await says(page)).toEqual(['Hello there.\nI am here.', 'Three', 'things', 'Bye']);
  await expect(box(page, 'Narration', 3)).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(box(page, 'Narration', 2)).toBeFocused();
  await type(page, 'odd ');
  expect((await says(page))[1]).toBe('Three odd things');
});

test('what is pressed before its code has come is done once it has, and once each', async ({ page }) => {
  const come = await late(page, 'scripting');
  await tab(page);
  const add = page.getByRole('button', { name: 'Add a shot' });
  await add.press('Enter');
  await add.click();
  expect(await says(page)).toEqual([]);
  come();
  await expect(box(page, 'Narration', 2)).toBeFocused();
  expect(await says(page)).toEqual(['', '']);
  // No press is done twice from then on.
  await add.click();
  await expect(box(page, 'Narration', 3)).toBeFocused();
  expect(await says(page)).toEqual(['', '', '']);
});

test('it goes back a rest at a time, by the keyboard and by the button', async ({ page }) => {
  await three(page);
  await box(page, 'Narration', 2).focus();
  await page.keyboard.press('End');
  await type(page, ' First');
  await page.waitForFunction(() => !window.cutup.editor.busy);
  await type(page, ' second');
  await page.keyboard.press('Enter');
  expect(await says(page)).toEqual(['One.', 'Two. First second', '', 'Three.']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await says(page)).toEqual(['One.', 'Two. First second', 'Three.']);
  await box(page, 'Narration', 2).focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(box(page, 'Narration', 2)).toHaveValue('Two. First');
  // It goes on from where the change was.
  await type(page, '!');
  expect((await says(page))[1]).toBe('Two. First!');
  await undo(page).click();
  await undo(page).click();
  await undo(page).click();
  expect(await says(page)).toEqual(['']);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(box(page, 'Narration', 3)).toHaveValue('Three.');
});

test('a shot is moved by its handle and by keys, called off, and taken out', async ({ page }) => {
  await three(page);
  const handle = (shot: number) => page.getByRole('button', { name: `Move shot ${shot}` });
  await handle(1).focus();
  await page.keyboard.press('ArrowDown');
  await expect(handle(2)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await says(page)).toEqual(['Two.', 'Three.', 'One.']);
  await expect(page.locator('#said')).toHaveText('Shot 2 is now shot 3');

  const middle = async (shot: number) => {
    const { x, y, width, height } = (await handle(shot).boundingBox())!;
    return [x + width / 2, y + height / 2] as const;
  };
  let [from, to] = [await middle(3), await middle(1)];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(to[0], (from[1] + to[1]) / 2 - 20, { steps: 4 });
  await page.mouse.move(to[0], to[1] - 5, { steps: 4 });
  expect(await says(page)).toEqual(['One.', 'Two.', 'Three.']);
  await expect(page.locator('#shots textarea').first()).toHaveValue('One.');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await says(page)).toEqual(['Two.', 'Three.', 'One.']);
  // The list may have gone along with the drag.
  await handle(3).scrollIntoViewIfNeeded();
  [from, to] = [await middle(3), await middle(1)];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(to[0], to[1] - 5, { steps: 8 });
  await page.mouse.up();
  expect(await says(page)).toEqual(['One.', 'Two.', 'Three.']);
  await undo(page).click();
  expect(await says(page)).toEqual(['Two.', 'Three.', 'One.']);

  await page.getByRole('textbox', { name: 'Narration of shot 2' }).click();
  await page.getByRole('button', { name: 'Delete shot 2' }).click();
  expect(await says(page)).toEqual(['Two.', 'One.']);
  await expect(box(page, 'Narration', 2)).toBeFocused();
  await page.getByRole('button', { name: 'Delete shot 2' }).click();
  await page.getByRole('button', { name: 'Delete shot 1' }).click();
  await expect(page.getByRole('button', { name: 'Add a shot' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Teleprompter', exact: true })).toBeDisabled();
  expect(await project(page)).not.toHaveProperty('script');
});

test('it says what there is no room for, and changes nothing', async ({ page }) => {
  await three(page);
  await paste(page, 'word\n\n'.repeat(99));
  await expect(page.locator('#script-said')).toContainText('There is no room for all of that');
  expect(await says(page)).toEqual(['One.', 'Two.', 'Three.']);
  await paste(page, `${'word\n\n'.repeat(97)}last`);
  await expect(page.locator('#script-said')).toBeEmpty();
  await expect(box(page, 'Narration', 100)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#script-said')).toHaveText('A script can have 100 shots at most.');
  expect(await says(page)).toHaveLength(100);
});

test('a script and nothing else is kept, listed, and goes out and in as a file', async ({ page, browser }) => {
  await three(page);
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect(await says(page)).toEqual(['One.', 'Two.', 'Three.']);
  await tab(page);
  await expect(box(page, 'Narration', 2)).toHaveValue('Two.');
  await page.getByRole('button', { name: 'Projects' }).click();
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up One' }).click();
  const down = await coming;
  expect(down.suggestedFilename()).toBe('One.cutup');
  const buffer = readFileSync(await down.path());

  const other = await (await browser.newContext()).newPage();
  await other.goto(page.url());
  await other.waitForFunction(() => 'cutup' in window);
  await other.getByLabel('Add files').setInputFiles({ name: 'One.cutup', mimeType: '', buffer });
  await expect.poll(() => says(other).catch(() => [])).toEqual(['One.', 'Two.', 'Three.']);
  await other.close();
});

test('it is read in large type that goes by itself, as fast as is said, and is held by the space bar', async ({
  page,
}) => {
  await tab(page);
  await page.getByRole('button', { name: 'Add a shot' }).click();
  // Three shots of twenty seconds each.
  await paste(page, [1, 2, 3].map((i) => `shot${i} ${'word '.repeat(49)}`).join('\n\n'));
  await box(page, 'Narration', 2).focus();
  await box(page, 'Visuals', 2).fill('The desk');
  await page.clock.install();
  await page.getByRole('button', { name: 'Teleprompter', exact: true }).click();
  const view = page.getByRole('region', { name: 'The script' });
  await expect(view).toBeFocused();
  await expect(view).toContainText('Shot 2: The desk');
  const where = () => view.evaluate((one) => one.scrollTop / (one.firstElementChild as HTMLElement).offsetHeight);
  expect(await where()).toBe(0);
  await page.keyboard.press('Space');
  await page.clock.runFor(30_000);
  expect(await where()).toBeGreaterThan(0.48);
  expect(await where()).toBeLessThan(0.52);
  await page.keyboard.press('Space');
  const held = await where();
  await page.clock.runFor(5000);
  expect(await where()).toBe(held);

  // The keyboard is on what was pressed last, and the space bar holds it all the same.
  const mirror = page.getByRole('button', { name: 'Mirror' });
  await mirror.click();
  await expect(mirror).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('#lines').evaluate((one) => new DOMMatrix(getComputedStyle(one).transform).a)).toBe(-1);
  await page.getByRole('slider', { name: 'Speed' }).fill('260');
  await page.keyboard.press('Space');
  await expect(mirror).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(6000);
  expect((await where()) - held).toBeGreaterThan((6 / 60) * (260 / 150) * 0.95);
  // At the end it stops, and begins again.
  await page.clock.runFor(30_000);
  expect(await where()).toBeCloseTo(1, 2);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.clock.runFor(500);
  expect(await where()).toBeLessThan(0.05);
  await page.keyboard.press('Space');

  // From shot to shot, and in another size at the same words.
  await page.getByLabel('Teleprompter').getByRole('button', { name: 'Next shot' }).click();
  const second = await where();
  expect(second).toBeGreaterThan(0.25);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  expect(await where()).toBeCloseTo(second, 3);
  await page.getByRole('slider', { name: 'Size' }).fill('120');
  await page.clock.runFor(100);
  await expect.poll(async () => Math.abs((await where()) - second)).toBeLessThan(0.02);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Teleprompter', exact: true })).toBeFocused();
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`it fits, and is worked by a finger, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await tab(page);
    await page.getByRole('button', { name: 'Add a shot' }).click();
    await paste(page, 'Most videos lose people in three seconds. Here is why.\n\nThe first thing I do is cut the hello.\n\nTry it on your next one.'); // prettier-ignore
    await box(page, 'Narration', 1).focus();
    await box(page, 'Visuals', 1).fill('Me at the desk, close up, looking straight into the lens');
    const least = width < 900 ? 44 : 24;
    const check = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const wrong = await page.evaluate((least) =>
        [...document.querySelectorAll<HTMLElement>('#script-panel button, #script-panel textarea, [role="tab"], #prompt-bar button, #prompt-bar input')]
          .filter((one) => one.checkVisibility() && (one.offsetHeight < least || one.offsetWidth < least || one.scrollWidth > one.clientWidth + 1 || one.getBoundingClientRect().right > innerWidth))
          .map((one) => `${one.outerHTML.slice(0, 90)} ${one.offsetWidth} by ${one.offsetHeight}`), least); // prettier-ignore
      expect(wrong).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/script-${name}-${width}.png` });
    };
    await page.locator('#script-about').evaluate((one) => one.scrollIntoView());
    await check('panel');
    await page.getByRole('button', { name: 'Teleprompter', exact: true }).click();
    await check('prompter');
    // The keyboard is on a slider that a phone puts away, and the space bar works all the same.
    await page.getByRole('slider', { name: 'Speed' }).focus();
    await page.keyboard.press('Space');
    await check('going');
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    // A press on the words does it too.
    await page.getByRole('region', { name: 'The script' }).click();
    await expect(page.getByRole('button', { name: 'Hold' })).toBeVisible();
  });

test.describe('with a voice and captions', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  const view = (page: Page, name: string) =>
    page.getByRole('group', { name: 'What to see' }).getByRole('button', { name, exact: true });
  const words = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
  /** Two shots, the first of two sentences, each of which has a caption of its own, with a clip for each. */
  async function weave(page: Page): Promise<void> {
    await tab(page);
    const file = { name: 'heard.mp4', mimeType: 'video/mp4', buffer: readFileSync('smoke/clips/heard.mp4') };
    await page.getByRole('button', { name: 'Add a shot' }).click();
    await page.keyboard.type('This is the first of them. And this one comes after it.');
    await page.getByLabel('Add a clip for shot 1').setInputFiles([file]);
    await page.getByRole('button', { name: 'Begin from the script' }).click();
    await expect(words(page, 'Caption 2')).toBeVisible();
  }
  /** What is on show in the list, from the top, a letter for each thing. */
  const order = (page: Page) =>
    page
      .locator('#shots .en:visible')
      .evaluateAll((all) => all.map((one) => (one.classList.contains('caption') ? 'c' : 's')).join(''));

  test('each caption is under the sentence it says, and either of the two can be seen alone', async ({ page }) => {
    await weave(page);
    await expect.poll(() => order(page)).toBe('scsc');
    await expect(words(page, 'Narration of shot 1')).toHaveValue('This is the first of them.');
    await expect(words(page, 'Narration of shot 1, part 2')).toHaveValue('And this one comes after it.');
    // What is said is at the left, and its caption at the right.
    const [left, right] = [(await words(page, 'Narration of shot 1').boundingBox())!, (await words(page, 'Caption 1').boundingBox())!]; // prettier-ignore
    expect(right.x + right.width).toBeGreaterThan(left.x + left.width);
    expect(left.x).toBeLessThan(right.x);

    await view(page, 'Script').click();
    await expect.poll(() => order(page)).toBe('s');
    await expect(words(page, 'Narration of shot 1')).toHaveValue('This is the first of them. And this one comes after it.'); // prettier-ignore
    await expect(page.getByRole('button', { name: 'Delete all captions' })).toBeHidden();
    await view(page, 'Captions').click();
    await expect.poll(() => order(page)).toBe('cc');
    await expect(page.getByRole('button', { name: 'Add a shot' })).toBeHidden();
    await expect(view(page, 'Captions')).toHaveAttribute('aria-pressed', 'true');
    // The browser remembers it, and whoever is led to the other has both.
    await page.evaluate(() => window.cutup.keeping.flush());
    await page.reload();
    await tab(page);
    await expect.poll(() => order(page)).toBe('cc');
    await view(page, 'Script').click();
    await page.locator('#rows .caption').first().click();
    await expect(view(page, 'Both')).toHaveAttribute('aria-pressed', 'true');
    await expect(words(page, 'Caption 1')).toBeVisible();
  });

  test('what is on the screen has a line of its own, with all times before it, and leads to each thing', async ({
    page,
  }) => {
    await weave(page);
    const sight = page.locator('#shots .shot .sight');
    await expect(sight).toHaveCount(1);
    const item = (await project(page)).layers
      .flatMap(({ kind, items }) => (kind === 'picture' ? items : []))
      .find(({ shot }) => shot)!;
    await expect(sight).toHaveAccessibleName(/^A clip, heard, from 2 seconds/);
    await expect(sight).toContainText('0:02');
    // Times are in one column, left of the line, then come the words, and the time they share is there once.
    const [times, sign, first] = [(await sight.locator('.times').boundingBox())!, (await sight.locator('.sign').boundingBox())!, (await words(page, 'Narration of shot 1').boundingBox())!]; // prettier-ignore
    expect(times.x + times.width).toBeLessThan(sign.x);
    expect(sign.x + sign.width).toBeLessThan(first.x);
    const when = page.getByRole('button', { name: /^Go to shot 1/, includeHidden: true });
    await expect(when.first()).toBeHidden();
    await expect(when.nth(1)).toBeVisible();
    expect((await when.nth(1).boundingBox())!.x).toBeLessThan(sign.x);
    // A press goes to it and chooses it, and it is marked for as long as it is there.
    await page.evaluate(() => {
      window.cutup.editor.choose(undefined);
      void window.cutup.go(3000);
    });
    await expect(page.locator('#shots .shot .sight.now')).toHaveCount(0);
    await sight.click();
    await expect(page.locator('#shots .shot .sight.now')).toHaveCount(1);
    await expect(page.locator(`#rows .item[data-id="${item.id}"]`)).toHaveAttribute('aria-pressed', 'true');
    // It is beside the script alone, and beside the captions alone.
    for (const name of ['Script', 'Captions']) {
      await view(page, name).click();
      await expect(sight).toBeVisible();
    }
  });

  test('either part of a shot is typed in as if it were one, and keeps the keyboard', async ({ page }) => {
    await weave(page);
    const second = words(page, 'Narration of shot 1, part 2');
    await second.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' So. Is this.');
    await expect(second).toBeFocused();
    expect(await says(page)).toEqual(['This is the first of them. And this one comes after it. So. Is this.']);
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.press('Backspace');
    const first = words(page, 'Narration of shot 1');
    await expect(first).toBeFocused();
    await page.keyboard.type('!');
    expect(await says(page)).toEqual(['This is the first of them.! And this one comes after it. So. Is this.']);
    await page.keyboard.press('Backspace');
    // Enter in the second begins a shot with what comes after it there.
    await second.focus();
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.press('Enter');
    expect(await says(page)).toEqual(['This is the first of them.', 'And this one comes after it. So. Is this.']);
    await expect(words(page, 'Narration of shot 2')).toBeFocused();
    await page.keyboard.press('Backspace');
    expect(await says(page)).toEqual(['This is the first of them. And this one comes after it. So. Is this.']);
  });

  test('what is said now is marked, an entry goes to its moment, and a shot is marked with all that is its own', async ({
    page,
  }) => {
    await weave(page);
    const at = () => page.evaluate(() => Math.round(window.cutup.playing.seconds * 30));
    await words(page, 'Narration of shot 1, part 2').click();
    const then = await at();
    expect(then).toBeGreaterThan(0);
    await expect(page.locator('#shots .says.now textarea')).toHaveAttribute(
      'aria-label',
      'Narration of shot 1, part 2',
    );
    await expect(page.locator('#shots .shot[aria-current]')).toHaveCount(1);
    await words(page, 'Caption 1').click();
    expect(await at()).toBeLessThan(then);
    await expect(page.locator('#shots .says.now textarea')).toHaveAttribute('aria-label', 'Narration of shot 1');
    await expect(page.locator('#shots .caption[aria-current] textarea')).toHaveAttribute('aria-label', 'Caption 1');
    const marked = page.locator('#rows .item.worked');
    const { layers } = await project(page);
    expect(await marked.count()).toBe(layers.flatMap(({ items }) => items.filter(({ shot }) => shot)).length);
    await page.getByRole('tab', { name: 'Files' }).click();
    await expect(marked).toHaveCount(0);
  });

  test('a shot says what it has, is opened and closed, and is found by what is chosen of it', async ({ page }) => {
    await weave(page);
    for (let i = 0; i < 8; i++) {
      await page.getByRole('button', { name: 'Add a shot' }).click();
      await page.keyboard.type('And more.');
    }
    const first = page.locator('#shots .shot').first();
    await expect(first).not.toBeInViewport();
    const its = (await project(page)).layers.flatMap(({ items }) => items).find(({ shot }) => shot)!.id;
    await page.evaluate((id) => {
      (document.activeElement as HTMLElement | null)?.blur();
      window.cutup.editor.choose({ kind: 'item', id });
    }, its);
    await expect(first).toBeInViewport();
    await expect(first).toHaveClass(/chosen/);
    const opens = page.getByRole('button', { name: 'All there is to do with shot 1' });
    await expect(opens).toHaveAttribute('aria-expanded', 'false');
    await opens.click();
    await expect(opens).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByLabel('Add a clip for shot 1')).toBeAttached();
    await opens.click();
    await expect(opens).toHaveAttribute('aria-expanded', 'false');
  });

  test('what is said stays in sight as it plays, unless that is turned off', async ({ page }) => {
    await weave(page);
    const panel = page.locator('#script-panel');
    const line = page.locator('#shots .says').first();
    const plays = async () => {
      await go(page, 0);
      await panel.evaluate((one) => {
        (document.activeElement as HTMLElement | null)?.blur();
        one.scrollTop = one.scrollHeight;
      });
      await expect(line).not.toBeInViewport();
      await page.evaluate(() => window.cutup.playing.play());
      await expect(page.locator('#shots .says.now textarea')).toHaveAttribute('aria-label', 'Narration of shot 1, part 2', { timeout: 20_000 }); // prettier-ignore
      await page.evaluate(() => window.cutup.playing.pause());
    };
    const follow = page.getByRole('button', { name: 'Follow the video' });
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    await plays();
    await expect(page.locator('#shots .says.now')).toBeInViewport();
    await follow.click();
    await plays();
    await expect(page.locator('#shots .says.now')).not.toBeInViewport();
  });
});
