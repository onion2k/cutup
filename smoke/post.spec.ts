/** The post: it is there once a video is exported, as the script has it, and is changed, copied and put in the journal. */
import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Project } from '../src/core/project';
import { expect, item, open, project, save, svg, test } from './app';

const post = (page: Page) => page.getByRole('dialog', { name: 'The post' });
const box = (page: Page) => post(page).getByRole('textbox');
const press = (page: Page, name: string) => post(page).getByRole('button', { name, exact: true }).click();
const said = (page: Page) => page.locator('#posting-said');
const shelf = (page: Page) => page.getByRole('dialog', { name: 'Journal' });
const FEED = 'Nobody reads the title.\n\nFirst one. And more of it.\n\nThen another.\n\nWhat would you do?';

/** A script of a hook, two chapters and a close, with a picture on the timeline that is over soon. */
async function scripted(page: Page, more: Partial<Project> = {}) {
  const [media] = (await open(page, svg('<rect width="320" height="180" fill="#369"/>'))) as [string];
  await page.evaluate(
    ([one, more]) => {
      const { media } = window.cutup.project();
      const script = [
        { id: 'n11', says: 'Nobody reads the title.', sees: '', part: 'hook' as const },
        { id: 'n12', says: 'First one.', sees: '' },
        { id: 'n13', says: 'And more of it.', sees: '' },
        { id: 'n14', says: 'Then another.', sees: '', chapter: 'The other' },
        { id: 'n15', says: 'What would you do?', sees: '', part: 'close' as const },
      ];
      const layers = [{ id: 'n900', kind: 'picture' as const, items: [one] }];
      return window.cutup.load({ version: 1, frame: 'wide', made: 999, media, layers, script, ...more });
    },
    [item('n101', 0, 2, { kind: 'image', media }, { shot: 'n11' }), more] as const,
  );
}
const fromList = async (page: Page) => {
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: /^Write the post for / }).click();
  await expect(box(page)).toBeVisible();
};

test('an exported video has its post, which is changed, copied and kept in the journal', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await scripted(page);
  await save(page);
  const line = page.getByRole('region', { name: 'Exporting' });
  await line.getByRole('button', { name: 'Write the post' }).click();
  await expect(post(page).getByRole('button', { name: 'LinkedIn' })).toHaveAttribute('aria-pressed', 'true');
  await expect(box(page)).toHaveValue(FEED);
  await expect(post(page)).toContainText(`${FEED.length} of 3,000 letters.`);
  await press(page, 'Copy');
  await expect(said(page)).toHaveText('The post is copied. Paste it into LinkedIn.');
  expect(await copied()).toBe(FEED);

  await press(page, 'YouTube');
  await expect(box(page)).toHaveValue(`First one\n\n${FEED}`);
  await expect(post(page)).toContainText('There are no chapter times: YouTube wants three chapters or more');
  await press(page, 'Copy title');
  await expect(said(page)).toHaveText('The title is copied. Paste it into YouTube.');
  expect(await copied()).toBe('First one');
  await press(page, 'Copy description');
  await expect(said(page)).toHaveText('The description is copied. Paste it into YouTube.');
  expect(await copied()).toBe(FEED);

  // What is typed is kept as one step, for the one place alone.
  await press(page, 'LinkedIn');
  await box(page).fill('=Mine.');
  await box(page).press('End');
  await box(page).pressSequentially(' More.');
  await expect(post(page)).toContainText('You have changed it');
  expect((await project(page)).post).toEqual({ linkedin: '=Mine. More.' });
  await press(page, 'Begin again from the script');
  await expect(box(page)).toHaveValue(FEED);
  await press(page, 'Have my words back');
  await expect(box(page)).toHaveValue('=Mine. More.');
  await press(page, 'YouTube');
  await expect(box(page)).toHaveValue(`First one\n\n${FEED}`);

  await press(page, 'LinkedIn');
  await press(page, 'Add it to the journal');
  const words = shelf(page).getByRole('textbox', { name: 'Words of the post' });
  await expect(words).toHaveValue('=Mine. More.');
  // Nothing was written for X, and for LinkedIn it is there again.
  await shelf(page).getByRole('button', { name: 'X', exact: true }).click();
  await expect(words).toHaveValue('');
  await shelf(page).getByRole('button', { name: 'LinkedIn', exact: true }).click();
  await expect(words).toHaveValue('=Mine. More.');
  await shelf(page).getByRole('button', { name: 'Add to the journal' }).click();
  await expect(page.locator('#kept-said')).toHaveText(/ is in the journal\.$/);
  await page.keyboard.press('Escape');

  // The other place comes to the same video, and only once.
  await line.getByRole('button', { name: 'Write the post' }).click();
  await press(page, 'YouTube');
  for (const [i, its] of [/ and has these words for YouTube now\.$/, / is in the journal already\.$/].entries()) {
    if (i) await fromList(page);
    await press(page, 'Add it to the journal');
    await expect(page.locator('#kept-said')).toHaveText(its);
    await expect(words).toHaveCount(2);
    await expect(words.nth(0)).toHaveValue('=Mine. More.');
    await expect(words.nth(1)).toHaveValue(`First one\n\n${FEED}`);
    await page.keyboard.press('Escape');
  }
});

test('it goes along with the script until it is changed, is one step back, and is there after a reload', async ({
  page,
}) => {
  await scripted(page);
  await fromList(page);
  await expect(box(page)).toHaveValue(FEED);
  await page.keyboard.press('Escape');
  const says = (shot: string) =>
    page.evaluate((says) => window.cutup.editor.edit((from) => ({ ...from, script: from.script!.map((one) => (one.id === 'n15' ? { ...one, says } : one)) })), shot); // prettier-ignore
  await says('And you?');
  await fromList(page);
  await expect(box(page)).toHaveValue(FEED.replace('What would you do?', 'And you?'));
  await box(page).fill('');
  await box(page).pressSequentially('Mine');
  await press(page, 'Close');
  await says('Or not?');
  await fromList(page);
  await expect(box(page)).toHaveValue('Mine');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect((await project(page)).post).toEqual({ linkedin: 'Mine' });
  await fromList(page);
  await expect(box(page)).toHaveValue('Mine');
  await box(page).fill('One');
  await box(page).pressSequentially(' two');
  await press(page, 'Close');
  await page.getByRole('button', { name: 'Undo' }).first().click();
  expect((await project(page)).post).toEqual({ linkedin: 'Mine' });
});

test('where the browser lets nothing be copied the words are chosen instead', async ({ page }) => {
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await scripted(page);
  await fromList(page);
  const chosen = () =>
    box(page).evaluate((one: HTMLTextAreaElement) => one.value.slice(one.selectionStart, one.selectionEnd));
  await press(page, 'Copy');
  await expect(said(page)).toContainText('The post is chosen in the box');
  await expect(box(page)).toBeFocused();
  expect(await chosen()).toBe(FEED);
  await press(page, 'YouTube');
  await press(page, 'Copy description');
  await expect(said(page)).toContainText('The description is chosen in the box');
  expect(await chosen()).toBe(FEED);
});

test('with no script it is there to be written, and one that is too long says so', async ({ page }) => {
  const [media] = (await open(page, svg('<rect width="320" height="180" fill="#369"/>'))) as [string];
  expect(media).toBeTruthy();
  await fromList(page);
  await expect(post(page)).toContainText('Nothing is said in the script yet.');
  await expect(post(page).getByRole('button', { name: 'Copy', exact: true })).toBeDisabled();
  await box(page).fill('x'.repeat(3010));
  await expect(post(page)).toContainText('3,010 of 3,000 letters, which is 10 too many for LinkedIn.');
  await expect(post(page).getByRole('button', { name: 'Copy', exact: true })).toBeEnabled();
});

for (const [width, height, scheme] of [
  [1280, 800, 'light'],
  [375, 667, 'dark'],
  [320, 568, 'light'],
] as const)
  test(`it fits, what is shaded lies under its words, and it is within reach, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    const long = 'We asked 40 people what they remembered of a video a day later. Not one of them knew its name. 😀 What they knew was the first thing that was said in it.'; // prettier-ignore
    await scripted(page);
    await page.evaluate((says) => window.cutup.editor.edit((from) => ({ ...from, script: from.script!.map((one, i) => (i ? one : { ...one, says })) })), long); // prettier-ignore
    await fromList(page);
    for (const place of ['LinkedIn', 'YouTube']) {
      await press(page, place);
      const found = await post(page).evaluate(
        (dialog, least) => {
          const [box, seen] = [dialog.querySelector('textarea')!, dialog.querySelector<HTMLElement>('#posting-seen')!];
          return {
            over: dialog.scrollWidth - dialog.clientWidth,
            small: [...dialog.querySelectorAll('button')].filter((one) => one.checkVisibility() && (one.offsetHeight < least || one.offsetWidth < least)).length, // prettier-ignore
            hidden: Math.max(0, box.scrollHeight - box.clientHeight),
            apart: box.offsetHeight - seen.offsetHeight,
          };
        },
        width < 900 ? 44 : 24,
      );
      expect(found).toEqual({ over: 0, small: 0, hidden: 0, apart: 0 });
      if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/post-${width}-${place}.png`, await page.screenshot());
    }
    await press(page, 'LinkedIn');
    expect(await page.locator('#posting-seen mark').textContent()).toHaveLength(140);
  });
