/** The page that sounds are made on: asked for, listened to, kept in the library and in a pack, and used. What makes them is `maker.mjs`. */
import { writeFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { arranged, wavOf } from '../test/beating';
import { chooser, expect as usual, item, lay, LEAVES, open, project, test } from './app';

// The server that has something that makes sounds. See playwright.config.ts.
test.use({ baseURL: `http://localhost:${Number(process.env.SMOKE_PORT ?? 5257) + 1}` });

/** One thing makes all sounds, one after another, so that what a test asks for waits for all that the others asked for before it. */
const expect = usual.configure({ timeout: 60_000 });

const sounds = (page: Page): Locator => page.getByRole('dialog', { name: 'Create sounds' });
const takes = (page: Page) => sounds(page).getByRole('list', { name: 'Takes' }).getByRole('listitem');
/** Goes there from the library, as somebody does who looks for a sound in it. */
const begin = async (page: Page) => {
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await page.locator('#library').getByRole('button', { name: 'Create sounds' }).click();
  await expect(sounds(page).getByRole('button', { name: 'Create 3 takes' })).toBeVisible();
};
const said = (page: Page) => sounds(page).getByRole('status');

test('an effect is made, kept, and is what a transition sounds like', async ({ page }) => {
  await begin(page);
  const on = sounds(page);
  // There is nothing to make until something is said.
  await expect(on.getByRole('button', { name: 'Create 3 takes' })).toBeDisabled();
  await on.getByRole('button', { name: 'Effect' }).click();
  await on.getByLabel('Start from').selectOption('Whoosh');
  await expect(on.getByLabel('How it is to sound')).toHaveValue('Fast cinematic whoosh transition');
  await expect(on.getByRole('spinbutton', { name: 'Length' })).toHaveValue('2');
  await on.getByRole('spinbutton', { name: 'Takes' }).fill('2');
  await on.getByRole('spinbutton', { name: 'Takes' }).press('Enter');
  await expect(takes(page)).toHaveCount(2);
  await expect(said(page)).toHaveText('2 takes are there to listen to.');
  // The newest first.
  await expect(takes(page).first().getByLabel('Name', { exact: true })).toHaveValue('Whoosh 2');
  await expect(
    takes(page)
      .first()
      .getByRole('button', { name: /^Keep in/ }),
  ).toHaveCount(1);

  const mine = takes(page).first();
  await mine.getByLabel('Name', { exact: true }).fill('Swish');
  await mine.getByRole('button', { name: 'Keep in the library' }).click();
  await expect(said(page)).toHaveText(/^Swish\.\w+ is in the library\.$/);
  await expect(mine.getByRole('button', { name: 'In the library' })).toBeDisabled();
  await takes(page).last().getByRole('button', { name: /^Delete/ }).click(); // prettier-ignore
  await expect(takes(page)).toHaveCount(1);
  await on.getByRole('button', { name: 'Back to editing' }).click();
  await expect(page.locator('#library-clips')).toContainText('Swish');
  await expect(page.locator('#library-clips')).toContainText('for Whoosh');

  const [leaves] = (await open(page, LEAVES)) as [string];
  const image = { kind: 'image', media: leaves } as const;
  await lay(page, [item('n101', 0, 60, image), item('n102', 40, 100, image, { transition: { id: 'WhipPan', settings: {} } })]); // prettier-ignore
  await page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, cues: { volume: 1 } })));
  const cue = async () => (await project(page)).media.find(({ cue }) => cue)?.cue;
  // The tone is loudest half way through its 2 seconds, which is 30 frames in, but for what an MP3 is off by.
  await expect.poll(cue).toMatchObject({ of: 'whoosh' });
  expect(Math.abs((await cue())!.hit - 3000)).toBeLessThan(60);
  // And it can be chosen by its name.
  await page.locator('#to-settings').click();
  await expect(chooser(page, 'Whoosh').locator('option:checked')).toHaveText('Swish');
  // The same page is led to from there, and what is left on it is there still.
  await page.locator('#settings').getByRole('button', { name: 'Create sounds' }).click();
  await expect(takes(page)).toHaveCount(1);
});

test('music is made from words, kept in the pack that is on, and put in a video', async ({ page }) => {
  await page.locator('#wearing').click();
  await page.locator('#looks').getByRole('button', { name: 'Playbill' }).click();
  await expect.poll(async () => (await project(page)).pack?.from?.name).toBeTruthy();
  const { name, made } = (await project(page)).pack!.from!;
  await begin(page);
  const on = sounds(page);
  await on.getByLabel('How it is to sound').fill('slow warm piano, 80 bpm');
  await on.getByRole('spinbutton', { name: 'Length' }).fill('10');
  await on.getByRole('spinbutton', { name: 'Takes' }).fill('1');
  await on.getByRole('spinbutton', { name: 'Takes' }).press('Tab');
  await on.getByRole('button', { name: 'Create 1 take' }).click();
  await expect(takes(page)).toHaveCount(1);
  await takes(page).getByRole('button', { name: `Keep in ${name}` }).click(); // prettier-ignore
  await expect(said(page)).toHaveText(new RegExp(`^Slow warm piano 1\\.\\w+ is in ${name}\\.$`));
  await on.getByRole('button', { name: 'Back to editing' }).click();
  // The pack was made again, and this video is not told to update for it.
  expect((await project(page)).pack!.from!.made).toBe(made + 1);
  await expect(page.locator('#update')).toBeHidden();
  await page.getByRole('button', { name: 'This video' }).click();
  await page.getByRole('button', { name: /^Add Slow warm piano 1\.\w+ to the timeline$/ }).click();
  await expect.poll(async () => (await project(page)).layers.find(({ kind, items }) => kind === 'sound' && items.length)?.items.length).toBe(1); // prettier-ignore
});

/** Chords, with drums and a bass from 6 s on, at a beat every half second: what is made in place of a tone. */
const PARTS = wavOf(arranged([{ from: 0, has: ['chords'] }, { from: 6, has: ['chords', 'drums', 'bass'] }], 20, 16_000), 16_000); // prettier-ignore
const makes = (page: Page, sound: Buffer, contentType = 'audio/wav') =>
  page.route('**/maker', (route) => (route.request().method() === 'POST' ? route.fulfill({ contentType, body: sound }) : route.continue())); // prettier-ignore
const create = async (page: Page) => {
  const on = sounds(page);
  await on.getByLabel('How it is to sound').fill('parts');
  await on.getByRole('spinbutton', { name: 'Takes' }).fill('1');
  await on.getByRole('spinbutton', { name: 'Takes' }).press('Tab');
  await on.getByRole('button', { name: 'Create 1 take' }).click();
};

test('a take goes straight into the video, as its music or where the line is', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/thirty.mp4');
  await expect(page.locator('#bin')).toContainText('thirty.mp4');
  await begin(page);
  const on = sounds(page);
  await on.getByLabel('How it is to sound').fill('slow');
  await fill(on.getByRole('spinbutton', { name: 'Takes' }), '2');
  await on.getByRole('button', { name: 'Create 2 takes' }).click();
  await expect(takes(page)).toHaveCount(2);
  const all = () => page.evaluate(() => window.cutup.project().layers.filter(({ kind }) => kind === 'sound').flatMap(({ under, items }) => items.map(({ at, lasts, what }) => ({ at, lasts, under, media: 'media' in what ? what.media : '' })))); // prettier-ignore
  const ends = await page.evaluate(() => window.cutup.project().layers.find(({ kind }) => kind === 'picture')!.items.map(({ at, lasts }) => at + lasts)[0]!); // prettier-ignore
  const add = (nth: number) => takes(page).nth(nth).getByRole('button', { name: 'Add to this video' });
  await add(0).click();
  await expect(said(page)).toContainText('is the music of this video');
  await expect(takes(page).first().getByRole('button', { name: 'In this video' })).toBeDisabled();
  const [first] = await all();
  expect(first).toMatchObject({ at: 0, lasts: ends, under: expect.any(Number) });
  // The other is in its place, which can then be put back.
  await add(1).click();
  await expect(takes(page).nth(1).getByRole('button', { name: 'In this video' })).toBeDisabled();
  await expect(add(0)).toBeEnabled();
  const second = await all();
  expect(second).toHaveLength(1);
  expect(second[0]!.media).not.toBe(first!.media);

  await on.getByRole('button', { name: 'Effect', exact: true }).click();
  await on.getByRole('textbox', { name: 'How it is to sound' }).first().fill('pop');
  await on.getByRole('button', { name: /^Create \d takes?$/ }).click();
  await expect(takes(page)).not.toHaveCount(2);
  await on.getByRole('button', { name: 'Back to editing' }).click();
  await page.evaluate(() => window.cutup.go(20));
  await page.getByRole('button', { name: 'Create sounds' }).first().click();
  await add(0).click();
  await expect(said(page)).toContainText('where the line is');
  expect((await all()).map(({ at, under }) => [at, under !== undefined]).sort()).toEqual([[0, true], [20, false]]); // prettier-ignore
});

test('music shows where it changes and how long shots cut to it would be, before it is kept', async ({ page }) => {
  await makes(page, PARTS);
  await begin(page);
  await expect(sounds(page).getByLabel('Show cuts at')).toBeHidden();
  await create(page);
  const wave = takes(page).getByRole('img', { name: /^How it would be cut/ });
  await expect(takes(page)).toContainText('2 shots of 6.0 to 14.0 s, 10.0 s on average. 120 beats a minute.');
  await expect(wave.locator('.flags i')).toHaveCount(1);
  const { x, width } = (await wave.boundingBox())!;
  const flag = (await wave.locator('.flags i').boundingBox())!;
  expect(Math.abs((flag.x + flag.width / 2 - x) / width - 0.3)).toBeLessThan(0.01);
  await sounds(page).getByLabel('Show cuts at').selectOption('Every bar');
  await expect(takes(page)).toContainText('shots of about 2.0 s. 120 beats a minute.');
  // Pressed in the middle it plays from there, with the shot there lit.
  const lit = () => wave.locator('.now').getAttribute('d');
  expect(await lit()).toBeFalsy();
  await wave.click();
  await expect.poll(lit).toBeTruthy();
  expect(await takes(page).locator('audio').evaluate((one: HTMLAudioElement) => one.currentTime)).toBeGreaterThan(9.5); // prettier-ignore
  const was = await lit();
  // The next shot is lit as its bar begins.
  await expect.poll(lit).not.toBe(was);
  // Another take is shown by what was chosen already.
  await sounds(page).getByRole('button', { name: 'Create 1 take' }).click();
  await expect(takes(page)).toHaveCount(2);
  await expect(takes(page).first()).toContainText('shots of about 2.0 s.');
  for (let left = 2; left; left--) await takes(page).first().getByRole('button', { name: /^Delete/ }).click(); // prettier-ignore
  await expect(sounds(page).getByLabel('Show cuts at')).toBeHidden();
});

test('music that cannot be read says so, and an effect has nothing of it', async ({ page }) => {
  await begin(page);
  await create(page);
  // A tone that swells once in the middle.
  await expect(takes(page)).toContainText('No clear beat was heard.');
  await sounds(page).getByRole('button', { name: 'Effect' }).click();
  await sounds(page).getByLabel('Start from').selectOption('Pop');
  await sounds(page).getByRole('button', { name: 'Create 1 take' }).click();
  await expect(takes(page)).toHaveCount(2);
  await expect(takes(page).first().locator('.pacing')).toHaveCount(0);
});

interface Sent {
  readonly base?: unknown;
  readonly seconds: number;
  readonly says: string;
  /** How many bytes of sound came after the wish. */
  readonly sound: number;
}
/** What is sent from now on, asked of the page itself, as no browser tells of a file that is sent. */
const sent = async (page: Page) => {
  const all: Sent[] = [];
  await page.exposeFunction('wasSent', (one: Sent) => void all.push(one));
  await page.evaluate(() => {
    const real = window.fetch.bind(window);
    window.fetch = async (to, how) => {
      if (how?.method === 'POST') {
        const bytes = new Uint8Array(await new Response(how.body).arrayBuffer());
        const ends = bytes.indexOf(10);
        const wish = JSON.parse(new TextDecoder().decode(ends < 0 ? bytes : bytes.subarray(0, ends))) as object;
        (window as unknown as { wasSent: (one: object) => void }).wasSent({ ...wish, sound: ends < 0 ? 0 : bytes.length - ends - 1 }); // prettier-ignore
      }
      return real(to, how);
    };
  });
  return all;
};
const fill = async (row: Locator, to: string) => {
  await row.fill(to);
  await row.press('Tab');
};

test('a part of a take is made again, marked on its picture, and the take stays', async ({ page }) => {
  await makes(page, PARTS);
  const all = await sent(page);
  await begin(page);
  await create(page);
  const first = takes(page).last();
  const wave = first.getByRole('img', { name: /^How it would be cut/ });
  await expect(wave).toBeVisible();
  await expect(wave.locator('.marked')).toBeHidden();
  await first.getByRole('button', { name: 'Redo a part' }).click();
  await expect(wave.locator('.marked')).toBeVisible();
  const box = async () => (await wave.boundingBox())!;
  const from = first.getByRole('spinbutton', { name: 'From' });
  const to = first.getByRole('spinbutton', { name: 'To', exact: true });
  expect([await from.inputValue(), await to.inputValue()]).toEqual(['10', '15']);
  // Drawn from right to left, which comes to the same.
  await wave.scrollIntoViewIfNeeded();
  const { x, y, width } = await box();
  await page.mouse.move(x + width * 0.4, y + 20);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.2, y + 30, { steps: 4 });
  await page.mouse.up();
  expect(Math.abs(Number(await from.inputValue()) - 4)).toBeLessThan(0.15);
  expect(Math.abs(Number(await to.inputValue()) - 8)).toBeLessThan(0.15);
  // That was no press, which would have played it.
  expect(await first.locator('audio').evaluate((one: HTMLAudioElement) => [one.paused, one.currentTime])).toEqual([true, 0]); // prettier-ignore
  await fill(from, '5');
  await fill(to, '5.2');
  // The other makes way, as less than a second cannot be made.
  expect([await from.inputValue(), await to.inputValue()]).toEqual(['4.2', '5.2']);
  const mark = (await wave.locator('.marked').boundingBox())!;
  expect(Math.abs((mark.x - (await box()).x) / width - 0.21)).toBeLessThan(0.01);
  await first.getByLabel('How it is to sound').fill('a drum break');
  await first.getByRole('button', { name: 'Create 2 takes' }).click();
  await expect(takes(page)).toHaveCount(3);
  await expect(takes(page).first()).toContainText('Parts 1, with 4.2 to 5.2 s made again. a drum break');
  await expect(takes(page).first().getByLabel('Name', { exact: true })).toHaveValue('Parts 3');
  expect(all.slice(1)).toEqual([1, 2].map(() => expect.objectContaining({ base: { way: 'redo', from: 4.2, to: 5.2 }, seconds: 20, says: 'a drum break', sound: PARTS.length }) as unknown)); // prettier-ignore
  // It lies open still, for another try, and one that is opened beneath another take closes it.
  await expect(wave.locator('.marked')).toBeVisible();
  await takes(page).first().getByRole('button', { name: 'Make longer' }).click();
  await expect(wave.locator('.marked')).toBeHidden();
});

test('a take is made longer, and others like it, with what an effect is for', async ({ page }) => {
  const all = await sent(page);
  await begin(page);
  const on = sounds(page);
  await on.getByLabel('How it is to sound').fill('slow piano');
  await fill(on.getByRole('spinbutton', { name: 'Length' }), '12');
  await fill(on.getByRole('spinbutton', { name: 'Takes' }), '1');
  await on.getByRole('button', { name: 'Create 1 take' }).click();
  const music = takes(page).last();
  await music.getByRole('button', { name: 'Make longer' }).click();
  await fill(music.getByRole('spinbutton', { name: 'Go on from' }), '9.5');
  await fill(music.getByRole('spinbutton', { name: 'New length' }), '20');
  await fill(music.getByRole('spinbutton', { name: 'Takes' }), '1');
  await music.getByRole('button', { name: 'Create 1 take' }).click();
  await expect(takes(page)).toHaveCount(2);
  await expect(takes(page).first()).toContainText('Slow piano 1, going on from 9.5 s. slow piano');
  await expect.poll(() => takes(page).first().locator('audio').evaluate((one: HTMLAudioElement) => Math.round(one.duration))).toBe(20); // prettier-ignore

  await on.getByRole('button', { name: 'Effect' }).click();
  await on.getByLabel('Start from').selectOption('Pop');
  await on.getByRole('button', { name: 'Create 1 take' }).first().click(); // prettier-ignore
  await expect(takes(page)).toHaveCount(3);
  const pop = takes(page).first();
  await expect(pop.getByRole('button', { name: 'Redo a part' })).toHaveCount(0);
  await pop.getByRole('button', { name: 'More like this' }).click();
  await pop.getByLabel('How far off').selectOption('Close to it');
  await pop.getByRole('button', { name: 'Create 2 takes' }).click();
  await expect(takes(page)).toHaveCount(5);
  await expect(takes(page).first()).toContainText('Like Pop 1, close to it.');
  expect(all.map(({ base, seconds, sound }) => [base, seconds, sound > 1000])).toEqual([
    [undefined, 12, false],
    [{ way: 'longer', from: 9.5 }, 20, true],
    [undefined, 1, false],
    [{ way: 'like', far: 0.4 }, expect.any(Number), true],
    [{ way: 'like', far: 0.4 }, expect.any(Number), true],
  ]);
  // It is for the same transitions as the one it came from.
  await takes(page).first().getByRole('button', { name: 'Keep in the library' }).click();
  await expect(said(page)).toHaveText(/is in the library\.$/);
  await on.getByRole('button', { name: 'Back to editing' }).click();
  await expect(page.locator('#library-clips')).toContainText('for Pop');
});

test('what goes on from a take can be stopped there, and is not offered where nothing hears it', async ({ page }) => {
  await begin(page);
  const on = sounds(page);
  await on.getByLabel('How it is to sound').fill('slow');
  await fill(on.getByRole('spinbutton', { name: 'Takes' }), '1');
  await on.getByRole('button', { name: 'Create 1 take' }).click();
  await expect(takes(page)).toHaveCount(1);
  const mine = takes(page).first();
  await mine.getByRole('button', { name: 'More like this' }).click();
  await mine.getByRole('button', { name: 'Create 2 takes' }).click();
  await mine.getByRole('button', { name: 'Stop' }).click();
  await expect(mine.getByRole('button', { name: 'Create 2 takes' })).toBeEnabled();
  await expect(takes(page)).toHaveCount(1);
  await expect(on.getByText('same_l_encoder_f32.npz')).toBeHidden();
  // As of a server whose model lacks that part.
  await page.route('**/maker', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: { maker: true, hears: false } }) : route.continue())); // prettier-ignore
  await page.reload();
  await begin(page);
  await create(page);
  await expect(takes(page)).toHaveCount(1);
  await expect(on.getByText('same_l_encoder_f32.npz')).toBeVisible();
  await expect(takes(page).getByRole('button', { name: 'More like this' })).toBeHidden();
});

test('it can be stopped, says what went wrong, and goes on', async ({ page, wrong }) => {
  await begin(page);
  const on = sounds(page);
  const words = on.getByLabel('How it is to sound');
  await words.fill('slow');
  await on.getByRole('button', { name: 'Create 3 takes' }).click();
  await expect(words).toBeDisabled();
  await on.getByRole('button', { name: 'Stop' }).click();
  await expect(words).toBeEnabled();
  await words.fill('a broken one');
  await on.getByRole('button', { name: 'Create 3 takes' }).click();
  await expect(said(page)).toHaveText('The model could not make it.');
  await expect(takes(page)).toHaveCount(0);
  // The browser says so too, and nothing else.
  expect(wrong.splice(0)).toEqual([expect.stringContaining('500')]);
  // What is ready-made can be tried, and one's own words come back.
  await on.getByLabel('Start from').selectOption('Tense');
  await expect(words).toHaveValue(/^Dark minimal/);
  await on.getByLabel('Start from').selectOption('My own words');
  await expect(words).toHaveValue('a broken one');
  // The server is gone.
  await page.route('**/maker', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await on.getByRole('button', { name: 'Create 3 takes' }).click();
  await expect(said(page)).toHaveText(/^Sounds are made by Stable Audio on this computer/);
});

test('where nothing makes sounds it says so, and what would', async ({ page }) => {
  // As a server has it that knows nothing of them: any address is the page.
  await page.route('**/maker', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await page.locator('#library').getByRole('button', { name: 'Create sounds' }).click();
  await expect(said(page)).toHaveText(/^Sounds are made by Stable Audio on this computer/);
  await expect(sounds(page).getByRole('button', { name: 'Create 3 takes' })).toBeDisabled();
  await expect(sounds(page).getByLabel('How it is to sound')).toBeDisabled();
});

test('it is opened from the top at any time, and from the files before there is any sound', async ({ page }) => {
  const close = () => page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('#to-sounds').click();
  await expect(sounds(page)).toBeVisible();
  await close();
  await expect(sounds(page)).toBeHidden();
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.locator('#this-video').getByRole('button', { name: 'Create sounds' }).click();
  await expect(sounds(page)).toBeVisible();
});

test('it has its place at the top beside a long name, until there is no room for it', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles('smoke/clips/day.mp4');
  await expect(page.locator('#is-saved')).toBeVisible();
  await page.locator('#called').fill('A very long name for the case study of a game');
  await page
    .locator('#wearing')
    .evaluate((one) => (one.innerHTML = '<span class="pack">A pack with a long name as well</span>'));
  const edge = (one: string, side: 'left' | 'right') => page.locator(one).evaluate((at, side) => at.getBoundingClientRect()[side], side); // prettier-ignore
  for (const width of [1440, 1280, 1279, 1181, 1000, 999, 900]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator('#to-sounds')).toBeVisible({ visible: width >= 1000 });
    expect(await edge('#open-now > :nth-last-child(1 of :not([id="to-sounds"]))', 'right')).toBeLessThanOrEqual(await edge('#undo', 'left')); // prettier-ignore
    if (width >= 1000) expect(await edge('#to-sounds', 'right')).toBeLessThanOrEqual(await edge('#undo', 'left'));
  }
});

for (const [width, height] of [
  [1280, 800],
  [375, 740],
  [320, 640],
] as const)
  // prettier-ignore
  test(`it fits at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await begin(page);
    const on = sounds(page);
    await on.getByLabel('Start from').selectOption('Bright');
    await on.getByRole('button', { name: 'Create 3 takes' }).click();
    await expect(takes(page)).toHaveCount(3);
    await takes(page).first().getByRole('button', { name: 'Redo a part' }).click();
    await expect(takes(page).first().locator('.marked')).toBeVisible();
    if (process.env.SHOTS) await takes(page).first().scrollIntoViewIfNeeded();
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/sounds-${width}.png`, await page.screenshot());
    expect(await on.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
  });

// A name that is this computer's too, but is not the one that it is known to be by, as that of a page on the web is not.
test('on the web, whoever wants to create sounds is told to run Cutup on their own computer', async ({
  page,
  baseURL,
}) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.goto(baseURL!.replace('localhost', 'cutup.localhost'));
  const told = page.getByRole('dialog', { name: 'Create sounds on your own computer' });
  const ways = page.locator('[data-sounds]');
  for (const [width, height] of [
    [1280, 800],
    [375, 667],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('tab', { name: 'Files' }).click();
    await page.getByRole('button', { name: 'Library', exact: true }).click();
    const button = page.locator('#library').getByRole('button', { name: 'Create sounds' });
    await button.click();
    await expect(told).toBeVisible();
    await expect(told.getByRole('link', { name: 'How to run Cutup yourself' })).toHaveAttribute('href', 'https://github.com/onion2k/cutup#run-it-yourself'); // prettier-ignore
    await expect(page.getByRole('dialog', { name: 'Create sounds', exact: true })).toHaveCount(0);
    expect(await told.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/no-sounds-${width}.png`, await page.screenshot());
    await told.getByRole('button', { name: 'Close' }).click();
    await expect(told).toBeHidden();
    await expect(button).toBeFocused();
  }
  // Every other way there says the same.
  for (let i = 0; i < (await ways.count()); i++) {
    await ways.nth(i).evaluate((one: HTMLElement) => one.click());
    await expect(told).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(told).toBeHidden();
  }
  expect(asked.filter((url) => url.endsWith('/maker'))).toEqual([]);
});
