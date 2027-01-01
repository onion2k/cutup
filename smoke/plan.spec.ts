/** The plan on the timeline: what goes where, before there is anything and as it comes, and what a press on any of it does. */
import type { Page } from '@playwright/test';
import { setPlan, STANDARD } from '../src/core/outline';
import { addPart } from '../src/core/plan';
import { addShot } from '../src/core/script';
import { film } from '../src/core/shots';
import type { Project } from '../src/core/project';
import { BRICKS, expect, LEAVES, open, test } from './app';

test.use({ viewport: { width: 1280, height: 860 } });

const row = (page: Page) => page.getByRole('group', { name: 'Plan' });
const names = (page: Page) => row(page).getByRole('button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.split(',')[0])); // prettier-ignore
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
  // The title is too short for what goes in it, and still says what it is and has its place, also where there are more parts.
  await expect(part(page, 'Title')).toHaveText('Title');
  await expect(place(page, 'title')).toBeVisible();
  const longer = await project(page);
  await put(page, setPlan(longer, [...STANDARD, ...STANDARD.filter(({ kind }) => kind === 'chapter')]));
  await expect(part(page, 'Title')).toHaveText('');
  await expect(place(page, 'title')).toHaveText('Title');
  await put(page, longer);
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
  await expect(page.getByLabel('Narration of shot 2')).toBeFocused();
  // The same plan is in the script, with what is there and what is not.
  await expect(page.locator('#shots .its-part')).toHaveText([/^Hook/, /^Title/, /^The how/, /^Chapter 2/, /^Chapter 3/, /^Close/, /^Credits/]); // prettier-ignore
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
  // There is a third in the plan, which nobody has to have.
  await expect(next('chapter 3')).toBeVisible();
  await part(page, 'Close').click();
  await write('Would you?', 'Add the close');
  await expect(details(page).getByRole('button', { name: /^Next/ })).toHaveCount(0);
  // One by itself from its part, which brings the title after it and the credits.
  await part(page, 'Hook').click();
  await details(page).getByRole('button', { name: 'Generate its voiceover' }).click();
  await expect(part(page, 'Hook')).toHaveAttribute('aria-label', /^Hook, there/, { timeout: 20_000 });
  await expect.poll(async () => (await order(page)).join()).toBe('title,credits');
  await page.evaluate(() => window.cutup.editor.choose(undefined));
  await details(page).getByRole('button', { name: 'Generate the voiceover' }).click();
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
  await expect(details(page).getByRole('button', { name: 'Add captions', exact: true })).toHaveClass(/strong/);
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

test('stays where it is as a video comes, and has what is missing stand after that', async ({ page }) => {
  const spots = () => row(page).getByRole('button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.match(/planned .*/)![0])); // prettier-ignore
  const before = await spots();
  await filmed(page);
  expect(await names(page)).toEqual(['Hook', 'Title', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Close', 'Credits']);
  expect(await spots()).toEqual(before);
  expect(await order(page)).toEqual(['title', 'First of all.', 'What a surprise.', 'credits']);
  // The video begins where the times do, and no empty place lies over any of it.
  const items = page.locator('#timeline .item');
  const [first, last, ruler] = [await box(items.first()), await box(items.nth(3)), await box(page.locator('#ruler'))];
  expect(Math.abs(first.x - ruler.x)).toBeLessThan(2);
  for (const one of await page.locator('#rows .place').all()) expect((await box(one)).x).toBeGreaterThanOrEqual(last.x + last.width); // prettier-ignore
  await expect(part(page, 'Hook')).toHaveAttribute('aria-label', /not there yet/);
  // Gone closer to, the names go along with the times.
  const wide = (await box(part(page, 'Chapter 1'))).width;
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await box(part(page, 'Chapter 1'))).width).toBeGreaterThan(wide * 1.1);
  await page.getByRole('button', { name: 'Fit' }).click();

  await part(page, 'Hook').click();
  await details(page).getByLabel('Or take a shot you have').selectOption({ label: '2. What a surprise.' });
  expect(await order(page)).toEqual(['What a surprise.', 'title', 'First of all.', 'credits']);
  await expect(part(page, 'Hook')).toHaveAttribute('aria-label', /^Hook, there/);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await order(page)).toEqual(['title', 'First of all.', 'What a surprise.', 'credits']);
  // The title is chosen itself, as there is more to say of it.
  await part(page, 'Title').click();
  await expect(details(page).getByRole('heading', { name: 'Title' })).toBeVisible();
  await expect(items.first()).toHaveAttribute('aria-pressed', 'true');
});

test('is set in Settings, kept in the pack, and there in the next video with it', async ({ page }) => {
  await page.getByRole('button', { name: 'No pack' }).click();
  await page.getByRole('button', { name: 'New pack' }).click();
  await page.getByLabel('Name of the pack').fill('The series');
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.getByRole('button', { name: 'Use The series' }).click();
  const settings = page.locator('#settings-plan');
  const inPlan = (name: string) => settings.getByLabel(name, { exact: true });
  await page.getByRole('tab', { name: 'Script' }).click();
  await page.getByRole('button', { name: 'Change the plan' }).click();
  await expect(settings).toContainText('Every video with The series has this plan.');
  await settings.getByRole('button', { name: 'Add a chapter' }).click();
  await expect(inPlan('Name of Chapter 4')).toBeFocused();
  await page.keyboard.type('What it means');
  await inPlan('What goes in Hook').fill('A number nobody believes');
  await inPlan('Seconds of Chapter 1').fill('12');
  await inPlan('Name of Chapter 1').fill('The problem');
  await settings.getByRole('button', { name: 'Take Credits out of the plan' }).click();
  await expect(settings.getByRole('button', { name: 'Take Close out of the plan' })).toBeFocused();
  await settings.getByRole('button', { name: 'Move Chapter 4 earlier' }).click();
  await expect(inPlan('Name of Chapter 3')).toHaveValue('What it means');
  await expect(settings.getByRole('button', { name: 'Move Chapter 3 earlier' })).toBeFocused();
  await expect(settings).toContainText('Only this video has this plan. The series has another.');
  await settings.getByRole('button', { name: 'Keep this plan in The series' }).click();
  await expect(settings).toContainText('Every video with The series has this plan.');
  await expect(page.locator('#update')).toBeHidden();
  const made = ['Hook', 'Title', 'The problem', 'Chapter 2', 'What it means', 'Chapter 4', 'Close'];

  // The next one begins with the pack of the last, and has its plan everywhere before there is anything in it.
  await page.getByRole('button', { name: 'Back to editing' }).click();
  expect(await names(page)).toEqual(made);
  await page.locator('#shots .its-part').first().click();
  await page.keyboard.type('One.');
  await page.evaluate(() => window.cutup.keeping?.flush());
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'New project' }).click();
  await expect.poll(() => page.evaluate(() => 'cutup' in window && !window.cutup.project().script)).toBe(true);
  await expect.poll(() => names(page)).toEqual(made);
  await page.getByRole('tab', { name: 'Script' }).click();
  await expect(page.locator('#shots .its-part')).toHaveText(['Hook8 sA number nobody believes', /^Title/, /^The problem12 s/, /^Chapter 2/, /^What it means/, /^Chapter 4/, /^Close/]); // prettier-ignore
  // One is written out of its turn, and a chapter more than there are leaves the plan alone.
  await page.locator('#shots .its-part').nth(4).click();
  await page.keyboard.type('So there.');
  expect((await project(page)).script!.map(({ says }) => says)).toEqual(['', '', 'So there.']);
  await put(page, addPart(addPart(await project(page), 'chapter', 'Four.'), 'chapter', 'Five.'));
  expect(await names(page)).toEqual(made);
  await expect(page.locator('#shots .its-part')).toHaveText([/^Hook/, /^Title/, /^The problem/, /^Chapter 2/, /^What it means/, /^Chapter 4/, /^Chapter 5/, /^Close/]); // prettier-ignore
});

test('is cut in chapters, and joined again', async ({ page }) => {
  await filmed(page);
  await part(page, 'Chapter 1').click();
  await details(page).getByLabel('Begin another chapter at').selectOption({ label: '2. What a surprise.' });
  await expect(part(page, 'Chapter 2')).toHaveAttribute('aria-label', /^Chapter 2, there/);
  await details(page).getByRole('button', { name: 'Join it to the one before' }).click();
  expect(await names(page)).toEqual(['Hook', 'Title', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Close', 'Credits']);
  await expect(part(page, 'Chapter 2')).toHaveAttribute('aria-label', /not there yet/);
});

test('does without what is not wanted, and goes away altogether', async ({ page }) => {
  await filmed(page);
  await part(page, 'Hook').click();
  await details(page).getByRole('button', { name: 'This video needs no hook' }).click();
  expect(await names(page)).toEqual(['Title', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Close', 'Credits']);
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
  // All of the video is in sight there.
  const last = await box(page.locator('#timeline .item').nth(3));
  expect(last.x + last.width).toBeLessThanOrEqual(375);
  await part(page, 'Hook').click();
  await expect(details(page).getByLabel('What you say in the hook')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
