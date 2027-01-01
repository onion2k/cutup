/** The plan on the timeline: what goes where, before there is anything and as it comes, and what a press on any of it does. */
import type { Page } from '@playwright/test';
import { addPart } from '../src/core/plan';
import { addShot } from '../src/core/script';
import { film } from '../src/core/shots';
import type { Project } from '../src/core/project';
import { BRICKS, expect, LEAVES, open, test } from './app';

test.use({ viewport: { width: 1280, height: 860 } });

const row = (page: Page) => page.getByRole('group', { name: 'Plan' });
const names = (page: Page) => row(page).getByRole('button').evaluateAll((all) => all.map((one) => one.firstElementChild!.textContent)); // prettier-ignore
const part = (page: Page, name: string) => row(page).getByRole('button', { name: new RegExp(`^${name},`) });
const details = (page: Page) => page.locator('#details-panel');
const place = (page: Page, id: string) => page.locator(`#rows .place[data-id="${id}"]`);
const project = (page: Page) => page.evaluate(() => window.cutup.project());
const put = (page: Page, next: Project) => page.evaluate((next) => void window.cutup.editor.edit(() => next), next);
const box = async (one: ReturnType<Page['locator']>) => (await one.boundingBox())!;
/** The cards and the shots on the timeline, in order. */
const order = async (page: Page) => {
  const { layers, script = [] } = await project(page);
  const items = layers.find(({ kind }) => kind === 'picture')!.items;
  return items.map(({ what, shot }) => (what.kind === 'title' ? what.style : script.find(({ id }) => id === shot)?.says)); // prettier-ignore
};
/** Two shots, each filmed, with their cards. */
async function filmed(page: Page) {
  const ids = await open(page, LEAVES, BRICKS);
  let next = addShot(addShot(await project(page), { says: 'First of all.' }), { says: 'What a surprise.' });
  next = next.script!.reduce((so, { id }, i) => film(so, id, ids[i]!), next);
  await put(page, next);
}

test('shows all of a video before there is any, and has the hook written where it goes', async ({ page }) => {
  await expect(row(page)).toBeVisible();
  expect(await names(page)).toEqual(['Hook', 'Title', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Close', 'Credits']);
  await expect(place(page, 'hook')).toHaveText('The most surprising thing');
  await place(page, 'hook').click();
  await expect(details(page).getByRole('heading', { name: 'Hook' })).toBeVisible();
  await expect(part(page, 'Hook')).toHaveAttribute('aria-pressed', 'true');
  await details(page).getByLabel('What you say in the hook').fill('Nobody saw it coming.');
  await details(page).getByRole('button', { name: 'Add the hook' }).click();
  await expect(place(page, 'hook')).toHaveText('Nobody saw it coming.');
  expect((await project(page)).script).toMatchObject([{ says: 'Nobody saw it coming.', part: 'hook' }]);
  // A chapter by the keyboard, which is after the hook.
  await part(page, 'Chapter 1').focus();
  await page.keyboard.press('Enter');
  await details(page).getByLabel('What you say in the chapter').fill('Here is how.');
  await details(page).getByRole('button', { name: 'Add this chapter' }).click();
  await details(page).getByLabel('Name').fill('The how');
  await expect(part(page, 'The how')).toBeVisible();
  await details(page).getByRole('button', { name: '2. Here is how.' }).click();
  await expect(page.getByLabel('Said in shot 2')).toBeFocused();
  await expect(page.locator('#shots .its-part:visible')).toHaveText([/^Hook/, /^The how/]);
});

test('leads from one part to the next, and has all of it read aloud with nothing filmed', async ({ page }) => {
  const write = async (says: string, adds: string) => {
    await details(page).locator('textarea').fill(says);
    await details(page).getByRole('button', { name: adds }).click();
  };
  const next = (name: string) => details(page).getByRole('button', { name: `Next: ${name}` });
  await place(page, 'hook').click();
  await write('Nobody saw it.', 'Add the hook');
  await next('chapter 1').click();
  await expect(details(page).getByLabel('What you say in the chapter')).toBeFocused();
  await write('Here is how.', 'Add this chapter');
  await next('chapter 2').click();
  await write('And why.', 'Add this chapter');
  await next('close').click();
  await write('Would you?', 'Add the close');
  await expect(details(page).getByRole('button', { name: /^Next/ })).toHaveCount(0);
  // One by itself from its part, which brings the title after it and the credits.
  await part(page, 'Hook').click();
  await details(page).getByRole('button', { name: 'Read it aloud' }).click();
  await expect(part(page, 'Hook')).toHaveAttribute('aria-label', /^Hook, from/, { timeout: 20_000 });
  await expect.poll(async () => (await order(page)).join()).toBe('title,credits');
  await page.evaluate(() => window.cutup.editor.choose(undefined));
  await details(page).getByRole('button', { name: 'Read the rest aloud' }).click();
  const heard = async () => (await project(page)).layers.find(({ kind }) => kind === 'sound')!.items;
  await expect.poll(async () => (await heard()).length, { timeout: 20_000 }).toBe(4);
  const [title, credits] = (await project(page)).layers.find(({ kind }) => kind === 'picture')!.items;
  const voices = await heard();
  // What is called is said of after the hook, and who made it after all that is said.
  expect(title!.what).toMatchObject({ style: 'title', text: 'Here is how' });
  expect(title!.at).toBeGreaterThanOrEqual(voices[0]!.at + voices[0]!.lasts);
  expect(voices[1]!.at).toBe(title!.at + title!.lasts);
  expect(credits!.at).toBeGreaterThanOrEqual(voices[3]!.at + voices[3]!.lasts);
  expect((await names(page)).slice(0, 2)).toEqual(['Hook', 'Title']);
  // Nothing has to be filmed for it any more.
  await expect(page.locator('#step-clips')).toHaveText('Not needed, as a voice says it all');
  await expect(details(page).getByRole('button', { name: 'Add captions' })).toHaveClass(/strong/);
});

test('has a hook begun in a ready-made way, by filling in its blanks', async ({ page }) => {
  await part(page, 'Hook').click();
  const [begin, says, adds] = [details(page).getByLabel('Begin with'), details(page).getByLabel('What you say in the hook'), details(page).getByRole('button', { name: 'Add the hook' })]; // prettier-ignore
  const blank = (name: string) => details(page).getByLabel(name, { exact: true });
  await says.fill('My own.');
  await begin.selectOption({ label: 'What went wrong' });
  await expect(blank('What you did')).toBeFocused();
  await expect(says).toHaveValue('___. Then ___. Here is what went wrong.');
  // What was typed before is still there, and so is what was filled in.
  await page.keyboard.type('we built a boat');
  await begin.selectOption({ label: 'Your own words' });
  await expect(says).toHaveValue('My own.');
  await expect(blank('What you did')).toHaveCount(0);
  await begin.selectOption({ label: 'What went wrong' });
  await expect(says).toHaveValue('We built a boat. Then ___. Here is what went wrong.');
  // It is not put in with a blank in it, and goes to that instead.
  await adds.click();
  await expect(blank('What happened')).toBeFocused();
  expect((await project(page)).script).toBeUndefined();
  await page.keyboard.type('it sank');
  await page.keyboard.press('Enter');
  expect((await project(page)).script).toMatchObject([{ says: 'We built a boat. Then it sank. Here is what went wrong.', part: 'hook' }]); // prettier-ignore

  // Changed by hand, it is of one's own words.
  await page.getByRole('button', { name: 'Undo' }).click();
  await part(page, 'Hook').click();
  await begin.selectOption({ label: 'Before and after' });
  await says.fill('This was a door.');
  await expect(begin).toHaveValue('');
  await expect(blank('What it was')).toHaveCount(0);
  await adds.click();
  expect((await project(page)).script).toMatchObject([{ says: 'This was a door.', part: 'hook' }]);
  // Only a hook has them.
  await part(page, 'Close').click();
  await expect(details(page).getByLabel('What you say in the close')).toBeVisible();
  await expect(begin).toHaveCount(0);
});

test('has what is missing stand before the first frame, and a shot that is taken for it before the title', async ({
  page,
}) => {
  await filmed(page);
  expect(await names(page)).toEqual(['Hook', 'Title', 'Chapter 1', 'Credits', 'Close']);
  expect(await order(page)).toEqual(['title', 'First of all.', 'What a surprise.', 'credits']);
  await expect(place(page, 'close')).toHaveText('A question, before the credits');
  // Its place is where no time is, over the pictures, and all of it is in sight.
  const [hook, first, ruler, close] = [await box(place(page, 'hook')), await box(page.locator('#timeline .item').first()), await box(page.locator('#ruler')), await box(part(page, 'Close'))]; // prettier-ignore
  expect(hook.x + hook.width).toBeLessThanOrEqual(ruler.x);
  expect(Math.abs(first.x - ruler.x)).toBeLessThan(2);
  expect(Math.abs(hook.y - first.y)).toBeLessThan(2);
  expect(close.x).toBeGreaterThan(first.x);
  // A press on the times is where it says, with that beside it.
  const { items } = (await project(page)).layers.find(({ kind }) => kind === 'picture')!;
  const second = await box(page.locator(`#timeline .item[data-id="${items[2]!.id}"]`));
  await page.mouse.click(second.x + 1, ruler.y + 10);
  await expect.poll(() => page.locator('#ruler').getAttribute('aria-valuenow')).not.toBe('0');
  expect(Math.abs(Number(await page.locator('#ruler').getAttribute('aria-valuenow')) - items[2]!.at)).toBeLessThan(3);
  // Gone closer to, the line stays where it was, with the place still before the video.
  const line = async () => (await box(page.locator('#line'))).x;
  const stood = await line();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await box(page.locator('#timeline .item').nth(1))).width).toBeGreaterThan(second.width * 1.1); // prettier-ignore
  expect(Math.abs((await line()) - stood)).toBeLessThan(2);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect.poll(async () => (await box(place(page, 'hook'))).x).toBe(hook.x);

  await part(page, 'Hook').click();
  await details(page).getByLabel('Or take a shot you have').selectOption({ label: '2. What a surprise.' });
  expect(await order(page)).toEqual(['What a surprise.', 'title', 'First of all.', 'credits']);
  await expect(place(page, 'hook')).toHaveCount(0);
  expect(Math.abs((await box(page.locator('#ruler'))).x - (await box(page.locator('#timeline .corner'))).width)).toBeLessThan(2); // prettier-ignore
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await order(page)).toEqual(['title', 'First of all.', 'What a surprise.', 'credits']);
  // The title is chosen itself, as there is more to say of it.
  await part(page, 'Title').click();
  await expect(details(page).getByRole('heading', { name: 'Title' })).toBeVisible();
  await expect(page.locator('#timeline .item').first()).toHaveAttribute('aria-pressed', 'true');
});

test('is cut in chapters, and joined again', async ({ page }) => {
  await filmed(page);
  await part(page, 'Chapter 1').click();
  await details(page).getByLabel('Begin another chapter at').selectOption({ label: '2. What a surprise.' });
  expect(await names(page)).toEqual(['Hook', 'Title', 'Chapter 1', 'Chapter 2', 'Credits', 'Close']);
  // It begins where its clip does, and so does the line down to that.
  const { layers, script } = await project(page);
  const item = layers.find(({ kind }) => kind === 'picture')!.items.find(({ shot }) => shot === script![1]!.id)!;
  const [name, clip] = [await box(part(page, 'Chapter 2')), await box(page.locator(`#timeline .item[data-id="${item.id}"]`))]; // prettier-ignore
  expect(Math.abs(name.x - clip.x)).toBeLessThan(2);
  await details(page).getByRole('button', { name: 'Join it to the one before' }).click();
  expect(await names(page)).toEqual(['Hook', 'Title', 'Chapter 1', 'Credits', 'Close']);
});

test('does without what is not wanted, and goes away altogether', async ({ page }) => {
  await filmed(page);
  await part(page, 'Hook').click();
  await details(page).getByRole('button', { name: 'This video needs no hook' }).click();
  expect(await names(page)).toEqual(['Title', 'Chapter 1', 'Credits', 'Close']);
  await expect(details(page).getByRole('heading', { name: 'Steps to a video' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await names(page)).toContain('Hook');

  const shown = page.getByRole('button', { name: 'Plan', exact: true });
  await shown.click();
  await expect(shown).toHaveAttribute('aria-pressed', 'false');
  await expect(row(page)).toHaveCount(0);
  await expect(page.locator('#rows .place')).toHaveCount(0);
  await shown.click();
  await expect(row(page)).toBeVisible();
});

test('is pressed by a finger on a phone, where the details are under it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await filmed(page);
  await put(page, addPart(await project(page), 'close', 'What would you do?'));
  for (const one of await row(page).getByRole('button').all())
    expect((await box(one)).height).toBeGreaterThanOrEqual(44);
  // All of the video is in sight, with the edge of what is to come before it.
  const [corner, last, hook] = [await box(page.locator('#timeline .corner')), await box(page.locator('#timeline .item').nth(3)), await box(place(page, 'hook'))]; // prettier-ignore
  expect(last.x + last.width).toBeLessThanOrEqual(375);
  expect(Math.round(hook.x + hook.width - corner.x - corner.width)).toBeGreaterThan(8);
  await place(page, 'hook').click();
  await expect(details(page).getByLabel('What you say in the hook')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
