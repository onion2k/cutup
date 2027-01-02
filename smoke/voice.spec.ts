/** What a shot says, recorded into the browser's own idea of a microphone, which beeps. */
import type { Page, Route } from '@playwright/test';
import { BRICKS, expect, giveBig, LEAVES, open, project, test } from './app';
import { MODELS, type ModelId } from '../src/voices/models';

// The last has a worker that a test hands out ask a server on this computer, as `giveBig` needs.
const PLAYS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-features=LocalNetworkAccessChecks',
];
const box = (page: Page, shot: number) => page.getByRole('textbox', { name: `Narration of shot ${shot}`, exact: true });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The shots `says`, typed. */
async function write(page: Page, ...says: string[]): Promise<void> {
  await page.getByRole('tab', { name: 'Script' }).click();
  await press(page, 'Add a shot').click();
  for (const [i, words] of says.entries()) {
    if (i) await page.keyboard.press('Enter');
    await expect(box(page, i + 1)).toBeFocused();
    await page.keyboard.type(words);
  }
}
/** Goes to a shot, as all there is to do with one is on show only there. */
const to = (page: Page, shot: number) => box(page, shot).focus();
/** What is on the sound layers, and what file each is of. */
const heard = async (page: Page) => {
  const { layers, media } = await project(page);
  return layers.filter(({ kind }) => kind === 'sound').map(({ items }) => items.map(({ at, lasts, shot, what }) => ({ at, lasts, shot, file: 'media' in what ? media.find(({ id }) => id === what.media) : undefined }))); // prettier-ignore
};
const state = (page: Page, shot: number) =>
  page.getByRole('group', { name: `Voice of shot ${shot}`, exact: true, includeHidden: true });

test.use({
  viewport: { width: 1280, height: 800 },
  launchOptions: { args: [...PLAYS, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
});

/** When the title is over. */
const titled = async (page: Page) => {
  const { layers } = await project(page);
  const [title] = layers.find(({ kind }) => kind === 'picture')!.items;
  expect(title!.what).toMatchObject({ style: 'title' });
  return title!.at + title!.lasts;
};

test('each shot is recorded, heard on the timeline, recorded again, undone and kept', async ({ page }) => {
  await write(page, 'One.', 'Two.', 'Three.');
  await to(page, 1);
  await press(page, 'Record, shot 1').click();
  await to(page, 2);
  await expect(press(page, 'Record, shot 2')).toBeDisabled();
  await expect(state(page, 1)).toContainText('0:01', { timeout: 10_000 });
  await press(page, 'Stop recording shot 1').click();
  await to(page, 1);
  await expect(press(page, 'Record again, shot 1')).toBeVisible();
  await to(page, 2);
  await press(page, 'Record, shot 2').press('Enter');
  await expect(press(page, 'Stop recording shot 2')).toBeFocused();
  await expect(state(page, 2)).toContainText('0:01', { timeout: 10_000 });
  await page.keyboard.press('Enter');
  await expect(press(page, 'Record again, shot 2')).toBeVisible();

  const [sounds] = await heard(page);
  const [one, two] = sounds!;
  // The first brought the title, which is over before anybody speaks.
  expect([one!.at, two!.at]).toEqual([await titled(page), one!.at + one!.lasts + 12]);
  expect(one!.lasts).toBeGreaterThan(25);
  expect(one!.file).toMatchObject({ kind: 'sound', name: 'Shot 1, recorded.wav', heard: true, voice: { by: 'me', parts: [{ says: 'One.', ends: one!.file!.lasts }] } }); // prettier-ignore
  // What is heard is what was said into it, and it stands at the beginning of the last.
  await page.waitForFunction(() => window.cutup.playing.heard);
  const loudest = await page.evaluate(() => window.cutup.playing.mix!.left.reduce((most, one) => Math.max(most, Math.abs(one)), 0)); // prettier-ignore
  expect(loudest).toBeGreaterThan(0.05);
  expect(await page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30))).toBe(two!.at);
  await expect(page.locator('#script-said')).toBeEmpty();

  // Other words are not what was said.
  await box(page, 1).fill('Else.');
  await expect(state(page, 1)).toContainText('of other words');
  await press(page, 'Record again, shot 1').click();
  await expect(press(page, 'Stop recording shot 1')).toBeVisible();
  await page.waitForTimeout(300);
  await press(page, 'Stop recording shot 1').click();
  // It is not enabled again until the file is kept.
  await expect(press(page, 'Record again, shot 1')).toBeEnabled();
  await expect(state(page, 1)).not.toContainText('of other words');
  expect((await heard(page))[0]!.map(({ file }) => file!.name)).toEqual(['Shot 1, recorded 2.wav', 'Shot 2, recorded.wav']); // prettier-ignore
  await press(page, 'Undo').click();
  await expect(state(page, 1)).toContainText('of other words');
  await press(page, 'Redo').click();

  await page.evaluate(() => window.cutup.keeping.flush());
  const was = await heard(page);
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect(await heard(page)).toEqual(was);
  await page.getByRole('tab', { name: 'Script' }).click();
  await to(page, 2);
  await expect(press(page, 'Record again, shot 2')).toBeVisible();
  await to(page, 3);
  for (const [width, height] of [
    [1280, 800],
    [375, 667],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await press(page, 'Record, shot 3').click();
    await expect(press(page, 'Call off recording shot 3')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const small = await page.locator('#shots .voice button:visible').evaluateAll((all) => Math.min(...all.map((one) => (one as HTMLElement).offsetHeight))); // prettier-ignore
    expect(small).toBeGreaterThanOrEqual(width < 900 ? 44 : 24);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/voice-${width}.png`, fullPage: true });
    await press(page, 'Call off recording shot 3').click();
    await expect(press(page, 'Record, shot 3')).toBeVisible();
  }
});

test('it is called off, and its shot can go meanwhile', async ({ page }) => {
  await write(page, 'One.');
  await press(page, 'Record, shot 1').click();
  await press(page, 'Call off recording shot 1').click();
  await expect(press(page, 'Record, shot 1')).toBeFocused();
  await expect(press(page, 'Record, shot 1')).toHaveAttribute('aria-disabled', 'false');
  await press(page, 'Record, shot 1').click();
  await expect(press(page, 'Stop recording shot 1')).toBeVisible();
  await page.waitForTimeout(300);
  await press(page, 'Delete shot 1').click();
  // Its own button went with it, so it is ended as its shot is.
  await expect(page.locator('#script-said')).toHaveText('Its shot is gone, so its voice was not kept.');
  expect((await project(page)).media).toEqual([]);
  await press(page, 'Add a shot').click();
  await expect(press(page, 'Record, shot 1')).toBeEnabled();
});

test('music is not cut by it, and it says where there is no room', async ({ page }) => {
  const [song] = await open(page, 'sound.mp4');
  await page.getByRole('button', { name: 'Add sound.mp4 to the timeline' }).click();
  await write(page, 'One.');
  const take = async () => {
    await press(page, 'Record, shot 1').click();
    await expect(press(page, 'Stop recording shot 1')).toBeVisible();
    await page.waitForTimeout(300);
    await press(page, 'Stop recording shot 1').click();
  };
  await take();
  await expect(press(page, 'Record again, shot 1')).toBeVisible();
  expect((await heard(page)).map((items) => items.map(({ shot }) => !!shot))).toEqual([[false], [true]]);
  // Among the files it has a place of its own, and the music stays on show.
  const kinds = page.locator('#sorts').getByRole('button', { includeHidden: true });
  await expect(kinds.filter({ hasText: 'Voices' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#bin li:not([hidden]) .name')).toHaveText(['sound.mp4']);

  const layers = [1, 2].map((id) => ({ id: `n${id}`, kind: 'sound', items: [{ id: `n${id + 2}`, at: 0, lasts: 9, what: { kind: 'sound', media: song } }] })); // prettier-ignore
  await page.evaluate((layers) => {
      const { media } = window.cutup.project();
      const script = [{ id: 'n9', says: 'One.', sees: '' }];
      return window.cutup.load({ version: 1, frame: 'wide', made: 99, media: media.slice(0, 1).map((one) => ({ ...one })), layers, script }); // prettier-ignore
    }, layers.map((layer, i) => ({ ...layer, id: `n${50 + i}`, items: layer.items.map((one) => ({ ...one, id: `n${60 + i}` })) }))); // prettier-ignore
  await take();
  await expect(page.locator('#script-said')).toContainText('A voice needs a sound layer with nothing else on it');
  expect((await project(page)).media).toHaveLength(1);
});

test('it says that the microphone is not allowed', async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await write(page, 'One.');
  await press(page, 'Record, shot 1').click();
  await expect(page.locator('#script-said')).toContainText('not allowed to use the microphone');
  await expect(press(page, 'Record, shot 1')).toBeFocused();
});

test('the shots are read aloud, all at once and one by one, and nothing is asked of anyone', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(`${request.method()} ${request.url()}`));
  await write(page, 'Hello there. This is a test.', '…', 'Goodbye.');
  await to(page, 2);
  await expect(press(page, 'Generate the voiceover of shot 2')).toBeDisabled();
  await to(page, 3);
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Record again, shot 3')).toBeVisible({ timeout: 20_000 });
  const [sounds] = await heard(page);
  expect(sounds!.map(({ file }) => file!.name)).toEqual(['Shot 1, Heart.wav', 'Shot 3, Heart.wav']);
  const [one, three] = sounds!;
  const { by, parts } = one!.file!.voice!;
  expect([by, parts.map(({ says }) => says)]).toEqual(['heart', ['Hello there.', 'This is a test.']]);
  expect(parts[1]!.ends).toBe(one!.file!.lasts);
  // Between half a second and a second and a half for each.
  expect(parts[0]!.ends).toBeGreaterThan(1500);
  expect(parts[0]!.ends).toBeLessThan(4500);
  expect(one!.at).toBe(await titled(page));
  expect(three!.at).toBe(one!.at + one!.lasts + 12);
  await expect(press(page, 'Generate missing voiceovers')).toBeDisabled();
  await page.waitForFunction(() => window.cutup.playing.heard);
  const loud = await page.evaluate((from) => Math.sqrt(window.cutup.playing.mix!.left.subarray(from, from + 48000).reduce((sum, one) => sum + one * one, 0) / 48000), one!.at * 1600); // prettier-ignore
  expect(loud).toBeGreaterThan(0.03);

  // All of it is one step back.
  await press(page, 'Undo').click();
  expect(await heard(page)).toEqual([[]]);
  await press(page, 'Redo').click();
  // One whose words changed is read again, and that alone.
  await box(page, 3).fill('Farewell.');
  await expect(state(page, 3)).toContainText('of other words');
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Record again, shot 3')).toBeEnabled({ timeout: 20_000 });
  await expect(state(page, 3)).toHaveText(/ s$/);
  expect((await heard(page))[0]!.map(({ file }) => file!.name)).toEqual(['Shot 1, Heart.wav', 'Shot 3, Heart 2.wav']);
  await to(page, 1);
  await press(page, 'Generate the voiceover of shot 1').press('Enter');
  await expect.poll(async () => (await heard(page))[0]![0]!.file!.name).toBe('Shot 1, Heart 2.wav');
  await expect(press(page, 'Generate the voiceover of shot 1')).toBeFocused();

  // What it asked for were its own scripts, by which nothing can be sent.
  const own = new URL(page.url()).origin;
  expect(asked.some((one) => one.includes('reading.worker'))).toBe(true);
  for (const one of asked) expect(one).toMatch(new RegExp(`^GET (blob:)?${own}/(assets/[\\w.-]+\\.js$|[\\w-]+$)`));
  if (process.env.SHOTS)
    for (const [width, height] of [
      [1280, 800],
      [375, 667],
      [320, 568],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: `${process.env.SHOTS}/read-${width}.png`, fullPage: true });
    }
});

test('reading is called off, and says what the voice cannot', async ({ page }) => {
  await write(page, 'One.', 'Two.');
  for (const shot of [1, 2]) await box(page, shot).fill('This is one long sentence after another. '.repeat(48));
  await press(page, 'Generate missing voiceovers').click();
  await press(page, 'Stop generating').click();
  await expect(press(page, 'Generate missing voiceovers')).toBeEnabled({ timeout: 20_000 });
  expect((await project(page)).media).toEqual([]);
  await box(page, 1).fill('שלום');
  await press(page, 'Generate the voiceover of shot 1').click();
  await expect(page.locator('#script-said')).toHaveText('Heart could not say shot 1. It reads English alone.', {
    timeout: 20_000,
  });
});

test('what is left to read is what no clip says, and it comes where its shot does', async ({ page }) => {
  await write(page, 'Hello there.', 'Goodbye.');
  await page.getByLabel('Add a clip for shot 1').setInputFiles('smoke/clips/heard.mp4');
  await expect(page.getByRole('group', { name: 'Clips of shot 1', exact: true, includeHidden: true })).toContainText(
    'heard',
  );
  await press(page, 'Generate missing voiceovers').click();
  await to(page, 2);
  await expect(press(page, 'Record again, shot 2')).toBeVisible({ timeout: 20_000 });
  await expect(press(page, 'Generate missing voiceovers')).toBeDisabled();
  await to(page, 1);
  await expect(press(page, 'Record, shot 1')).toBeVisible();
  const [clip, credits] = (await project(page)).layers[1]!.items.slice(1);
  const voice = (await heard(page))[0]![0]!;
  expect(voice.at).toBe(clip!.at + clip!.lasts);
  expect(credits!.at).toBe(voice.at + voice.lasts + 12);
  await expect(press(page, 'Arrange from script')).toBeDisabled();
  // One that is asked for by itself is read all the same, and it is said that both are heard.
  await press(page, 'Generate the voiceover of shot 1').click();
  await expect(page.locator('#script-said')).toContainText('so both are heard', { timeout: 20_000 });
});

test('the voice, its speed and its pauses are chosen, heard, and read again by, and the next project begins so', async ({
  page,
}) => {
  // What is played is not to be heard here, and says that it was asked for.
  await page.addInitScript(() => {
    const { play } = { ...Object.getOwnPropertyDescriptors(HTMLMediaElement.prototype) };
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement) document.documentElement.dataset.played = String(Number(document.documentElement.dataset.played ?? 0) + 1); // prettier-ignore
      return (play.value as () => Promise<void>).call(this);
    };
  });
  await page.reload();
  await write(page, 'Hello there. This is a test.', 'Goodbye.');
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Generate missing voiceovers')).toBeDisabled({ timeout: 20_000 });
  await expect(press(page, 'Record again, shot 2')).toBeEnabled({ timeout: 20_000 });
  const lasting = async () => (await heard(page))[0]!.map(({ lasts }) => lasts);
  const own = await lasting();

  await press(page, 'Voice for new voiceovers: Heart').click();
  await expect(press(page, 'Read all again')).toBeHidden();
  const speed = page.getByRole('spinbutton', { name: 'Speed' });
  await speed.fill('80');
  await speed.press('Enter');
  await press(page, 'Read all again').click();
  await press(page, 'Back to editing').click();
  await expect(state(page, 1)).toHaveText(/ s$/, { timeout: 20_000 });
  await expect(press(page, 'Generate missing voiceovers')).toBeVisible({ timeout: 20_000 });
  const slow = await lasting();
  expect(slow[0]! / own[0]!).toBeGreaterThan(1.08);
  // The pause is between two sentences, so the shot that has one alone is left as it is.
  await press(page, 'Voice for new voiceovers: Heart').click();
  const pause = page.getByRole('spinbutton', { name: 'Pause between sentences' });
  await pause.fill('1.3');
  await pause.press('Enter');
  await press(page, 'Back to editing').click();
  await expect(state(page, 1)).toContainText('at another speed or pause');
  await expect(state(page, 2)).toHaveText(/ s$/);
  await press(page, 'Voice for new voiceovers: Heart').click();
  await press(page, 'Read all again').click();
  await press(page, 'Back to editing').click();
  await expect(state(page, 1)).toHaveText(/ s$/, { timeout: 20_000 });
  const halting = await lasting();
  expect(halting[1]).toBe(slow[1]);
  // A second more, and a frame either way.
  expect(Math.abs(halting[0]! - slow[0]! - 30)).toBeLessThanOrEqual(1);

  await press(page, 'Voice for new voiceovers: Heart').click();
  await page.getByRole('combobox', { name: 'Voice' }).selectOption({ label: 'Miles, resonant' });
  await press(page, 'Back to editing').click();
  await expect(state(page, 1)).toContainText('by Heart');
  await press(page, 'Voice for new voiceovers: Miles').click();
  await press(page, 'Hear it').click();
  await expect(press(page, 'Stop')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => document.documentElement.dataset.played)).toBe('1');
  await press(page, 'Stop').click();
  await expect(press(page, 'Hear it')).toBeVisible();
  await press(page, 'Read all again').click();
  await expect.poll(async () => (await heard(page))[0]!.map(({ file }) => file!.name), { timeout: 20_000 }).toEqual(['Shot 1, Miles.wav', 'Shot 2, Miles.wav']); // prettier-ignore
  const { voice, words } = (await heard(page))[0]![0]!.file!;
  expect(voice).toMatchObject({ by: 'miles', speed: 80, pause: 130 });
  expect(words!.map(({ says }) => says)).toEqual(['Hello', 'there.', 'This', 'is', 'a', 'test.']);
  // The words after the pause are as much later as it is long.
  expect(words![2]!.from - words![1]!.to).toBeGreaterThan(1.2 * 3000);
  // Each choice is a step of its own.
  await press(page, 'Undo').click();
  await press(page, 'Undo').click();
  await press(page, 'Back to editing').click();
  await expect(press(page, 'Voice for new voiceovers: Heart')).toBeVisible();
  await press(page, 'Redo').click();
  for (const [width, height] of [
    [1280, 800],
    [375, 667],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await press(page, 'Voice for new voiceovers: Miles').click();
    await expect(press(page, 'Hear it')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/aloud-${width}.png`, fullPage: true });
    await press(page, 'Back to editing').click();
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.evaluate(() => window.cutup.keeping.flush());
  await press(page, 'Projects').click();
  await Promise.all([page.waitForEvent('load'), press(page, 'New project').click()]);
  await page.waitForFunction(() => 'cutup' in window);
  expect(await page.evaluate(() => window.cutup.project().script)).toBeUndefined();
  expect(await page.evaluate(() => window.cutup.project().aloud)).toEqual({ by: 'miles', speed: 80, pause: 130 });
});

test('a British voice fetches what Britons say, and what works out a word only once there is one', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  const many = (name: string) => asked.filter((one) => one.includes(`/${name}-`)).length;
  await write(page, 'Dance after the bath.');
  await press(page, 'Voice for new voiceovers: Heart').click();
  // The small one is offered no more, but goes on reading where it was chosen, and is in the list for as long as it does.
  const voice = page.getByRole('combobox', { name: 'Voice' });
  await expect(voice.locator('option', { hasText: 'Maeve' })).toHaveText(['Maeve, sparky']);
  await page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, aloud: { by: 'maeve' } })));
  await expect(voice.locator('option:checked')).toHaveText('Maeve small, bright');
  await press(page, 'Back to editing').click();
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Record again, shot 1')).toBeEnabled({ timeout: 60_000 });
  expect([many('british'), many('guess')]).toEqual([1, 0]);
  const before = (await heard(page))[0]![0]!.file!;
  expect(before.name).toBe('Shot 1, Maeve small.wav');
  expect(before.words!.map(({ says }) => says)).toEqual(['Dance', 'after', 'the', 'bath.']);

  await page
    .getByRole('textbox', { name: /shot 1/i })
    .first()
    .fill('A Zorblax bath.');
  await press(page, 'Generate the voiceover of shot 1').click();
  await expect.poll(async () => (await heard(page))[0]![0]!.file!.words!.map(({ says }) => says), { timeout: 60_000 }).toEqual(['A', 'Zorblax', 'bath.']); // prettier-ignore
  expect([many('british'), many('guess')]).toEqual([1, 1]);
});

/** All that was asked for came from the page's own server, but for these models, each of which was asked for once. */
function fromOwn(page: Page, asked: readonly string[], models: readonly ModelId[]): void {
  const own = new URL(page.url()).origin;
  const others = asked.filter((one) => !new RegExp(`^(blob:)?${own}/`).test(one));
  expect(others.sort()).toEqual(models.map((id) => MODELS[id].url).sort());
}

test('a voice that cannot be fetched says so, is fetched once there is a connection, and then needs none', async ({
  page,
}) => {
  const choose = () => page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, aloud: { by: 'wren' } })));
  const none = (route: Route) => route.abort();
  await write(page, 'Hello there.');
  await choose();
  await page.route(MODELS.wren.url, none);
  await press(page, 'Generate missing voiceovers').click();
  await expect(page.locator('#script-said')).toContainText('could not be fetched from Hugging Face');
  await page.unroute(MODELS.wren.url, none);
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Record again, shot 1')).toBeEnabled({ timeout: 30_000 });
  // It is kept in the browser, so that with the page loaded again nobody is asked.
  await page.route(MODELS.wren.url, none);
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await page.getByRole('tab', { name: 'Script' }).click();
  await box(page, 1).fill('Goodbye.');
  await press(page, 'Generate missing voiceovers').click();
  await expect
    .poll(async () => (await heard(page))[0]![0]!.file!.voice!.parts[0]!.says, { timeout: 30_000 })
    .toBe('Goodbye.');
});

test('a full voice is fetched, is called off, reads, and says when each word is said', async ({ page }) => {
  test.setTimeout(240_000);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await write(page, 'Hello there. This is a test.');
  await press(page, 'Voice for new voiceovers: Heart').click();
  const more = page.getByText('some 75 MB is fetched for it');
  await expect(more).toBeHidden();
  await page.getByRole('combobox', { name: 'Voice' }).selectOption({ label: 'Hadley full, calm, American woman' });
  await expect(more).toBeVisible();
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await more.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/full-${width}.png`, fullPage: true });
  }
  await press(page, 'Back to editing').click();
  await press(page, 'Generate missing voiceovers').click();
  await expect(state(page, 1)).toContainText(/Fetching the voice, \d+%…/, { timeout: 20_000 });
  await press(page, 'Stop generating').click();
  await expect(press(page, 'Generate missing voiceovers')).toBeEnabled({ timeout: 60_000 });
  expect((await project(page)).media).toEqual([]);

  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Record again, shot 1')).toBeEnabled({ timeout: 90_000 });
  const { name, voice, words } = (await heard(page))[0]![0]!.file!;
  expect(name).toBe('Shot 1, Hadley full.wav');
  expect(voice!.by).toBe('hadley-full');
  expect(words!.map(({ says }) => says)).toEqual(['Hello', 'there.', 'This', 'is', 'a', 'test.']);
  // Each word is said in its own sentence, and the last of them well before the end.
  const [first, all] = voice!.parts.map(({ ends }) => ends);
  expect(words![1]!.to).toBeLessThanOrEqual(first!);
  expect(words![2]!.from).toBeGreaterThanOrEqual(first!);
  expect(words![5]!.from).toBeLessThan(all! - 1000);
  // What hears words is not needed for it.
  expect(asked.filter((one) => one.includes('/ears-'))).toEqual([]);
  // Its model is fetched once, though it was called off, and nothing else from anywhere else.
  fromOwn(page, asked, ['full', 'full-letters', 'full-config', 'hadley-full', 'hadley']);
});

test('a voice of Kokoro is fetched with an engine of its own, and says when each word is said', async ({ page }) => {
  test.setTimeout(240_000);
  await giveBig(page, 'kokoro');
  const asked: string[] = [];
  // Not those that our own stand-in for Hugging Face is asked.
  page.on('request', (request) => !request.redirectedFrom() && asked.push(request.url()));
  await write(page, 'The tomato. A Zorblax test.');
  await press(page, 'Voice for new voiceovers: Heart').click();
  await page.getByRole('combobox', { name: 'Voice' }).selectOption({ label: 'Emma, even' });
  await expect(page.getByText('some 97 MB is fetched for it')).toBeVisible();
  await press(page, 'Back to editing').click();
  await press(page, 'Generate missing voiceovers').click();
  await expect(state(page, 1)).toContainText(/Fetching the voice, \d+%…/, { timeout: 20_000 });
  await expect(press(page, 'Record again, shot 1')).toBeEnabled({ timeout: 120_000 });
  const { name, voice, words } = (await heard(page))[0]![0]!.file!;
  expect([name, voice!.by]).toEqual(['Shot 1, Emma.wav', 'emma']);
  expect(words!.map(({ says }) => says)).toEqual(['The', 'tomato.', 'A', 'Zorblax', 'test.']);
  expect(words![2]!.from).toBeGreaterThanOrEqual(voice!.parts[0]!.ends);
  // Nothing of the other large model, and nothing from anywhere else, as what runs it would ask for by itself.
  expect(asked.filter((one) => one.includes('/full-'))).toEqual([]);
  fromOwn(page, asked, ['kokoro', 'emma']);
});

test('a video that is laid out stays together as its voice is read again slower', async ({ page }) => {
  await write(page, 'Hello there. This is a test.', 'Goodbye to all of you.');
  await press(page, 'Generate missing voiceovers').click();
  await expect(press(page, 'Generate missing voiceovers')).toBeDisabled({ timeout: 20_000 });
  await expect(press(page, 'Record again, shot 2')).toBeEnabled({ timeout: 20_000 });
  // Without the title and the credits that came with the first voice, as what is laid out here is laid by hand.
  await page.evaluate(() => {
    const now = window.cutup.project();
    const first = now.layers.find(({ kind }) => kind === 'sound')!.items[0]!.at;
    const sooner = now.layers.map((layer) => ({ ...layer, items: layer.kind === 'picture' ? [] : layer.items.map((one) => ({ ...one, at: one.at - first })) })); // prettier-ignore
    void window.cutup.load({ ...now, layers: sooner });
  });
  await page.getByRole('tab', { name: 'Script' }).click();
  await press(page, 'Begin from the script').click();
  await page.getByLabel('Add files').setInputFiles([
    { name: 'a.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(LEAVES) },
    { name: 'b.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(BRICKS) },
  ]);
  await expect.poll(async () => (await project(page)).media.filter(({ kind }) => kind === 'image').length).toBe(2);
  // One picture for each shot, by hand: the second begins to come ten frames before it is spoken of.
  await page.evaluate(() => {
    const now = window.cutup.project();
    const [one, two] = now.layers.find(({ kind }) => kind === 'sound')!.items;
    const layers = now.layers.map((layer) => {
      const [a, b] = layer.items;
      if (layer.kind !== 'picture' || !a || !b) return layer;
      const items = [{ ...a, at: 0, lasts: two!.at }, { ...b, at: two!.at - 10, lasts: two!.lasts + 10 }]; // prettier-ignore
      return { ...layer, items };
    });
    if (one!.at) throw new Error('The first is not heard at once.');
    void window.cutup.load({ ...now, layers });
  });
  const laid = async () => {
    const { layers, media } = await project(page);
    const of = (kind: string) => layers.filter((one) => one.kind === kind).flatMap(({ items }) => items);
    const captions = media.flatMap((one) => (one.captions ?? []).map(({ says }) => says));
    return { pictures: of('picture'), voices: of('sound'), captions };
  };
  const before = await laid();
  expect(before.captions.length).toBeGreaterThan(1);
  await page.getByRole('tab', { name: 'Script' }).click();
  await press(page, 'Voice for new voiceovers: Heart').click();
  const speed = page.getByRole('spinbutton', { name: 'Speed' });
  await speed.fill('80');
  await speed.press('Enter');
  await press(page, 'Read all again').click();
  await press(page, 'Back to editing').click();
  await expect(state(page, 1)).toHaveText(/ s$/, { timeout: 20_000 });
  const after = await laid();
  expect(after.captions).toEqual(before.captions);
  const [[a, b], [one, two]] = [after.pictures, after.voices];
  expect(one!.lasts).toBeGreaterThan(before.voices[0]!.lasts * 1.08);
  expect(b!.at).toBeGreaterThan(before.pictures[1]!.at);
  // Each a frame either way.
  expect(Math.abs(two!.at - 10 - b!.at)).toBeLessThanOrEqual(1);
  expect(Math.abs(two!.at + two!.lasts - b!.at - b!.lasts)).toBeLessThanOrEqual(1);
  expect(a!.at + a!.lasts - b!.at).toBe(10);
  expect(b!.transition).toEqual(before.pictures[1]!.transition);
  await press(page, 'Undo').click();
  expect(await laid()).toEqual(before);
});
