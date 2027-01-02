/** The way through it for somebody who has never been here: what there is to do is said, and each step of it is one press. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { BRICKS, expect, go, item, lay, LEAVES, mediaOf, open, project, settings, talk, test, video } from './app';

test.use({ viewport: { width: 1280, height: 800 } });

const file = (name: string, called = name) => ({ name: called, mimeType: name.endsWith('.mp4') ? 'video/mp4' : 'image/svg+xml', buffer: readFileSync(`smoke/clips/${name}`) }); // prettier-ignore
const picture = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** The one at the top: what was done to many things at once has another beside the words that say so. */
const undo = (page: Page) => page.locator('#undo');
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const step = (page: Page, name: string) => details(page).locator('ol').getByRole('listitem').filter({ hasText: name });
const start = (page: Page) => page.getByRole('group', { name: /Make a video|Now add your clips/ });
const says = (page: Page, nth: number) => page.getByRole('textbox', { name: `Narration of shot ${nth}` });
/** What is in sight, in order, by the names of the files or what kind of card it is. */
const pictures = async (page: Page) => (await project(page)).layers.find(({ kind }) => kind === 'picture')!.items;
const line = async (page: Page): Promise<string[]> => {
  // All of one moment, as a file can come in between two.
  const { media, layers } = await project(page);
  return layers.find(({ kind }) => kind === 'picture')!.items.map(({ what }) => (what.kind === 'title' ? what.style : 'media' in what ? media.find(({ id }) => id === what.media)!.name : what.kind)); // prettier-ignore
};
const frame = (page: Page) => page.evaluate(() => Math.floor(window.cutup.playing.seconds * 30));
const plays = (page: Page) => page.evaluate(() => window.cutup.playing.on);

test('it leads from nothing to a script, and from there to its clips, each on its own shot', async ({ page }) => {
  await expect(start(page)).toContainText('Make a video');
  await expect(step(page, 'Export your video').getByRole('button')).toBeDisabled();
  await start(page).getByRole('button', { name: 'Write a script' }).click();
  // Whoever comes can type at once.
  await expect(says(page, 1)).toBeFocused();
  await page.keyboard.type('This is the first of them.');
  await page.getByRole('button', { name: 'Add a shot' }).click();
  await says(page, 2).fill('And this one comes after it.');
  await expect(start(page)).toContainText('Now add your clips');
  await expect(start(page)).toContainText('2 shots');
  await expect(step(page, 'Write a script')).toContainText('Done. 2 shots');
  await expect(step(page, 'Add your clips').getByRole('button')).toHaveClass(/strong/);
  // One thing at a time stands out.
  await expect(press(page, 'Export video')).not.toHaveClass(/strong/);

  const chooser = page.waitForEvent('filechooser');
  await start(page).getByRole('button', { name: 'Add clips' }).click();
  // Ten comes after two, as a camera counts.
  await (await chooser).setFiles([file('thirty.mp4', 'take 10.mp4'), file('heard.mp4', 'take 2.mp4')]);
  // The first of them is the hook, as that is how a script begins, and the title comes after it.
  await expect.poll(() => line(page)).toEqual(['take 2.mp4', 'title', 'take 10.mp4', 'credits']);
  await expect(page.locator('#status')).toHaveText('take 2.mp4 is shot 1, take 10.mp4 is shot 2.'); // prettier-ignore
  const { script } = await project(page);
  expect((await pictures(page)).map(({ shot }) => shot)).toEqual([
    script![0]!.id,
    undefined,
    script![1]!.id,
    undefined,
  ]);
  await expect(start(page)).toBeHidden();
  await expect(step(page, 'Add your clips')).toContainText('Done. 2 of 2 shots filmed');
  // Each step leads to where it is done, also once it is, wherever on it is pressed.
  const open = page.getByRole('tab', { selected: true });
  await step(page, 'Write a script').click({ position: { x: 200, y: 50 } });
  await expect(open).toHaveText('Script');
  await expect(says(page, 1)).toBeFocused();
  let asked = 0;
  page.on('filechooser', () => asked++);
  await step(page, 'Add your clips').click({ position: { x: 20, y: 20 } });
  await expect(open).toHaveText('Files');
  await step(page, 'Choose a look').click();
  await page.getByRole('dialog', { name: 'Packs' }).getByRole('button', { name: 'Close' }).click();
  await expect(open).toHaveText('Files');
  expect(asked).toBe(0);
  await undo(page).click();
  expect(await line(page)).toEqual([]);
  await press(page, 'Redo').click();

  // With no shot left to film, what comes goes before the credits.
  await page.getByLabel('Add files').setInputFiles([picture('leaves.svg', LEAVES)]);
  await expect.poll(() => line(page)).toEqual(['take 2.mp4', 'title', 'take 10.mp4', 'leaves.svg', 'credits']);
  await step(page, 'Add captions').getByRole('button').click();
  await expect(step(page, 'Add captions')).toContainText(/Done\. \d captions/);
  await expect(press(page, 'Export video')).toHaveClass(/strong/);
  await step(page, 'Export your video').getByRole('button').click();
  await expect(page.getByRole('dialog', { name: 'Export your video' })).toBeVisible();
});

test('what is used seldom is folded away until it is wanted, and stays as it was left', async ({ browser, wrong }) => {
  void wrong;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForFunction(() => 'cutup' in window);
  await expect(press(page, 'Snap')).toBeHidden();
  await press(page, 'More').click();
  await expect(press(page, 'Snap')).toBeVisible();
  await open(page, 'heard.mp4');
  await lay(page, [item('n101', 0, 60, video((await mediaOf(page))[0]!.id))]);
  await page.locator('.item').click();
  await expect(details(page).getByRole('slider', { name: 'Volume' })).toBeVisible();
  // Movement is folded away as well, until something moves.
  await expect(details(page).getByRole('button', { name: 'Slow zoom in' })).toBeHidden();
  await page.locator('.item').press('k');
  await expect(details(page).getByRole('button', { name: 'My own points' })).toBeVisible();
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await page.locator('.item').click();
  await expect(press(page, 'Less')).toBeVisible();
  await context.close();
});

for (const [width, height] of [
  [1280, 800],
  [375, 667],
  [320, 568],
] as const)
  test(`what is seldom set has a page of its own, beside the picture and away from the timeline, at ${width} wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page, 'heard.mp4');
    await lay(page, [
      item('n101', 0, 60, video((await mediaOf(page))[0]!.id)),
      item('n102', 60, 30, { kind: 'title', style: 'title', text: 'Hello' }),
    ]);
    const [leads, more, timeline] = [
      press(page, 'Settings'),
      settings(page),
      page.getByRole('region', { name: 'Timeline' }),
    ];
    // Nothing is chosen, so there is only what goes for all of the video.
    await leads.click();
    await expect(more).toBeVisible();
    await expect(page.locator('#stage')).toBeVisible();
    await expect(timeline).toBeHidden();
    await expect(page.locator('#settings-clip')).toBeHidden();
    await expect(more.getByRole('heading', { name: 'Settings' })).toBeFocused();
    await expect(more.getByText('Go between items')).toBeVisible();
    // Fetched with the script, whose panel nobody has opened.
    await expect(more.getByRole('button', { name: 'Hear it' })).toBeVisible();
    await more.getByLabel('Your name').fill('Ada');
    await more.getByLabel('Your name').press('ControlOrMeta+z');
    expect((await project(page)).pack).toBeUndefined();
    await page.keyboard.press('Escape');
    await expect(more).toBeHidden();
    await expect(leads).toBeFocused();

    // What is chosen has its own there, and is gone from there with it.
    await page.locator('.item').first().click();
    if (width < 900) await page.getByRole('tab', { name: 'Details' }).click();
    await expect(details(page).getByRole('slider', { name: 'Volume' })).toBeVisible();
    await expect(details(page).getByRole('slider', { name: 'Speed' })).toHaveCount(0);
    await press(page, 'More settings').click();
    await expect(more.getByRole('heading', { name: 'heard' })).toBeInViewport();
    await more.getByRole('group', { name: 'Time and speed' }).getByRole('spinbutton', { name: 'Speed' }).fill('200');
    await page.keyboard.press('Tab');
    expect((await pictures(page))[0]!.lasts).toBe(30);
    // The picture is over none of what is set, and nothing is wider than the page.
    const under = await page.evaluate(() => {
      const [view, first] = ['view', 'settings-clip-title'].map((id) =>
        document.getElementById(id)!.getBoundingClientRect(),
      );
      return [innerWidth > 900 || view!.bottom <= first!.top, document.documentElement.scrollWidth <= innerWidth];
    });
    expect(under).toEqual([true, true]);
    // A box to tick is pressed anywhere on its label.
    const small = await page
      .locator('button, select, #settings input')
      .evaluateAll(
        (all, least) =>
          all
            .filter(
              (one) =>
                one.checkVisibility() &&
                (one.closest('label:has([type=checkbox])') ?? one).getBoundingClientRect().height < least,
            )
            .map((one) => one.outerHTML.slice(0, 90)),
        width < 900 ? 44 : 24,
      );
    expect(small).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/settings-${width}.png` });
    await press(page, 'Back to editing').click();
    await expect(timeline).toBeVisible();
    await expect(press(page, 'More settings')).toBeFocused();
    await expect(page.locator('.item')).toHaveCount(2);

    // With what was chosen gone, nothing of it is left there.
    await page.evaluate(() =>
      window.cutup.editor.edit((from) => ({ ...from, layers: from.layers.map((layer) => ({ ...layer, items: [] })) })),
    );
    await expect(press(page, 'More settings')).toBeHidden();
    await leads.click();
    await expect(page.locator('#settings-clip')).toBeHidden();
    await expect(more.getByRole('heading', { name: 'Settings' })).toBeFocused();
  });

test('the project is called something else where its name stands', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles([picture('leaves.svg', LEAVES)]);
  const name = page.getByRole('textbox', { name: 'Name of the project' });
  await expect(name).toHaveAttribute('placeholder', 'leaves');
  await expect(name).toHaveValue('');
  await name.click();
  await page.keyboard.type('A walk');
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('A walk - Cutup');
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await expect(name).toHaveValue('A walk');
  // With none of its own it goes by what is in it again.
  await name.fill('');
  await name.press('Enter');
  await expect(page).toHaveTitle('Cutup');
  await expect(name).toHaveAttribute('placeholder', 'leaves');
});

test('what may be wrong is said before it is saved, and is gone to', async ({ page }) => {
  await page.getByRole('tab', { name: 'Script' }).click();
  await page.getByRole('button', { name: 'Add a shot' }).click();
  await says(page, 1).fill('Not in it.');
  const [leaves] = (await open(page, LEAVES)) as [string];
  const { script } = await project(page);
  const at = (id: string, at: number) => item(id, at, 30, { kind: 'image', media: leaves });
  await lay(page, [at('n101', 0), at('n102', 90)]);
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  await press(page, 'Export video').click();
  await expect(dialog.locator('#checks p')).toHaveText(['The picture is black for 2.0 s.', 'There is no sound in it.']); // prettier-ignore
  await dialog.getByRole('button', { name: 'Show me' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => frame(page)).toBe(30);
  await page.evaluate((script) => window.cutup.load({ ...window.cutup.project(), script }), script);
  await page.getByRole('tab', { name: 'Files' }).click();
  await press(page, 'Export video').click();
  await expect(dialog.locator('#checks')).toContainText('Shot 1 of the script is not in it.');
  await dialog.getByRole('button', { name: 'Go to the script: Shot 1' }).click();
  await expect(says(page, 1)).toBeVisible();
});

test('what may have people swipe on is said before it is saved, and leads to where it is put right', async ({
  page,
}) => {
  const [leaves, sound] = (await open(page, LEAVES, 'heard.mp4')) as [string, string];
  const card = item('n101', 0, 200, { kind: 'title', text: 'Two words', style: 'title' });
  const said = item('n102', 200, 30, { kind: 'video', media: sound, from: 0, speed: 100 }, { shot: 'n90' });
  await lay(page, [card, said, item('n103', 230, 300, { kind: 'image', media: leaves })]);
  await page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, script: [{ id: 'n90', says: 'One.', sees: '' }], made: 900 }))); // prettier-ignore
  const dialog = page.getByRole('dialog', { name: 'Export your video' });
  const checks = dialog.locator('#checks');
  const lines = [/^No shot is marked as the hook\./, /^A card stands still for 6\.7 s\./, /^A picture stands still for 10\.0 s\./, /^There are no captions, for whoever watches with no sound\./]; // prettier-ignore
  await press(page, 'Export video').click();
  for (const line of lines) await expect(checks.locator('li').filter({ hasText: line })).toHaveCount(1);
  // None of it is in the way of saving.
  await expect(dialog.getByRole('button', { name: 'Export 1 video' })).toBeEnabled();
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const wide = await dialog.evaluate((one) => [one.scrollWidth - one.clientWidth, one.getBoundingClientRect().right - innerWidth]); // prettier-ignore
    expect(Math.max(...wide)).toBeLessThanOrEqual(0);
    if (process.env.LOOKS) await page.screenshot({ path: `${process.env.LOOKS}/${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const picture = checks.locator('li').filter({ hasText: lines[2] });
  await picture.getByRole('button', { name: 'Show me' }).click();
  await expect.poll(() => frame(page)).toBe(230);
  await press(page, 'Export video').click();
  await checks.getByRole('button', { name: 'Add captions' }).click();
  await expect(page.getByRole('tab', { name: 'Script' })).toHaveAttribute('aria-selected', 'true');
  await press(page, 'Export video').click();
  await checks.getByRole('button', { name: 'Choose another' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'This video needs no hook' }).click();
  await press(page, 'Export video').click();
  await expect(checks).toContainText('A card stands still');
  await expect(checks).not.toContainText('hook');
});

test('the silences of all that is said are shown, and cut at once', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles([picture('leaves.svg', LEAVES)]);
  await expect(page.locator('.item')).toHaveCount(1);
  await expect(press(page, 'Cut the silences')).toBeHidden();
  const sound = talk('88888888880000000000888888888888888888');
  const media = await page.evaluate(async (text) => {
    const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return window.cutup.open([new File([bytes], 'One.wav', { type: 'audio/wav' }), new File([bytes], 'Two.wav', { type: 'audio/wav' })]); // prettier-ignore
  }, sound.buffer.toString('base64'));
  await page.evaluate(([one, two]) => {
    const its = window.cutup.project();
    const at = (id: string, at: number, media: string) => ({ id, at, lasts: 110, what: { kind: 'sound' as const, media, from: 0, speed: 100 }, place: { x: 0.5, y: 0.5, size: 1, turn: 0 }, opacity: 1, volume: 1, effects: [] }); // prettier-ignore
    // As they are once one was recorded for a shot.
    const spoken = its.media.map((file) => file.kind === 'sound' ? { ...file, voice: { by: 'me', parts: [{ says: 'Said.', ends: 11000 }] } } : file); // prettier-ignore
    const layers = its.layers.map((layer) => layer.kind === 'sound' ? { ...layer, items: [at('n801', 0, one!), at('n802', 110, two!)] } : layer); // prettier-ignore
    return window.cutup.load({ ...its, made: 900, media: spoken, layers });
  }, media);
  const sounds = async () => (await project(page)).layers.find(({ kind }) => kind === 'sound')!.items.map(({ at, lasts }) => [at, lasts]); // prettier-ignore
  const before = await sounds();
  await press(page, 'Cut the silences').click();
  const part = details(page).getByRole('group', { name: 'Silences' });
  await expect(part.getByRole('status')).toHaveText(/^2 silences in 2 of 2 clips, 1\.\d s in all$/);
  // Nothing goes before it was seen.
  expect(await sounds()).toEqual(before);
  await part.getByRole('button', { name: 'Cut them out' }).click();
  const after = await sounds();
  expect(after).toHaveLength(4);
  expect(after.reduce((sum, [, lasts]) => sum + lasts!, 0)).toBeLessThan(220 - 30);
  await undo(page).click();
  expect(await sounds()).toEqual(before);
});

test('the space bar plays it from anywhere, but where something is typed or a key has come to a control', async ({
  page,
}) => {
  const [leaves] = (await open(page, LEAVES)) as [string];
  await lay(page, [item('n101', 0, 900, { kind: 'image', media: leaves })]);
  const snap = press(page, 'Snap');
  await snap.click();
  await expect(snap).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press(' ');
  await expect.poll(() => plays(page)).toBe(true);
  await page.keyboard.press(' ');
  await expect.poll(() => plays(page)).toBe(false);
  // It did not press what the pointer had pressed.
  await expect(snap).toHaveAttribute('aria-pressed', 'false');
  // By the keyboard it is pressed as everywhere else.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(snap).toBeFocused();
  await page.keyboard.press(' ');
  await expect(snap).toHaveAttribute('aria-pressed', 'true');
  expect(await plays(page)).toBe(false);
  const name = page.getByRole('textbox', { name: 'Name of the project' });
  await name.click();
  await page.keyboard.type('a b');
  await expect(name).toHaveValue('a b');
  expect(await plays(page)).toBe(false);
});

test('captions are timed on the timeline by the mouse, and one that is pressed is gone on with', async ({ page }) => {
  await expect(page.locator('.lane.captions')).toHaveCount(0);
  const [heard] = (await open(page, 'heard.mp4')) as [string];
  await lay(page, [item('n101', 0, 90, video(heard))]);
  await page.evaluate(() => {
    const its = window.cutup.project();
    const captions = [{ from: 1000, to: 3000, says: 'The first one' }, { from: 5000, to: 7000, says: 'The other' }]; // prettier-ignore
    return window.cutup.load({ ...its, media: its.media.map((one) => ({ ...one, captions })) });
  });
  const all = page.locator('.caption');
  await expect(all).toHaveText(['The first one', 'The other']);
  const times = async () => (await mediaOf(page))[0]!.captions!.map(({ from, to }) => [from / 100, to / 100]);
  const scale = (await all.nth(0).boundingBox())!.width / 20;
  const drag = async (x: number, by: number, then = async () => {}) => {
    const { y, height } = (await all.nth(1).boundingBox())!;
    await page.mouse.move(x, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + (by * scale) / 2, y + height / 2);
    await page.mouse.move(x + by * scale, y + height / 2);
    await then();
    await page.mouse.up();
  };
  let { x, width } = (await all.nth(1).boundingBox())!;
  await drag(x + width / 2, 10);
  expect(await times()).toEqual([[10, 30], [60, 80]]); // prettier-ignore
  await undo(page).click();
  expect(await times()).toEqual([[10, 30], [50, 70]]); // prettier-ignore
  await drag(x + width - 2, 10);
  expect(await times()).toEqual([[10, 30], [50, 80]]); // prettier-ignore
  ({ x, width } = (await all.nth(1).boundingBox())!);
  await drag(x + 2, -10);
  expect(await times()).toEqual([[10, 30], [40, 80]]); // prettier-ignore
  await drag(x + width / 2, 5, () => page.keyboard.press('Escape'));
  expect(await times()).toEqual([[10, 30], [40, 80]]); // prettier-ignore
  await all.nth(1).click();
  await expect.poll(() => frame(page)).toBe(40);
  await expect(page.getByRole('textbox', { name: 'Caption 2', exact: true })).toBeVisible();
  await expect(page.locator('#shots .caption').nth(1)).toHaveClass(/on/);
});

test('one shot of the script has all there is to do with it, and the others only what they say', async ({ page }) => {
  await page.getByRole('tab', { name: 'Script' }).click();
  for (const nth of [1, 2]) {
    await page.getByRole('button', { name: 'Add a shot' }).click();
    await says(page, nth).fill('Something that is said.');
  }
  const seen = (nth: number) => page.getByRole('textbox', { name: `Visuals of shot ${nth}` });
  await expect(seen(2)).toBeVisible();
  await expect(seen(1)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Record shot 1' })).toBeHidden();
  await says(page, 1).click();
  await expect(seen(1)).toBeVisible();
  await expect(seen(2)).toBeHidden();
  await seen(1).fill('A hand');
  await says(page, 2).click();
  // What is written there is never out of sight.
  await expect(seen(1)).toBeVisible();
});

test('music that is added by its button ends with the video, also as that grows', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles([picture('leaves.svg', LEAVES)]);
  await expect(page.locator('.item')).toHaveCount(1);
  const chooser = page.waitForEvent('filechooser');
  await press(page, 'Add music').click();
  // Seven seconds of it, for a picture of four.
  await (await chooser).setFiles([{ ...talk('8'.repeat(70)), name: 'song.wav' }]);
  await expect(page.locator('.item')).toHaveCount(2);
  await expect(press(page, 'Add music')).toBeHidden();
  const ends = async () => (await project(page)).layers.map(({ items }) => Math.max(...items.map(({ at, lasts }) => at + lasts))); // prettier-ignore
  expect(await ends()).toEqual([120, 120]);
  await page.getByLabel('Add files').setInputFiles([picture('bricks.svg', BRICKS)]);
  await expect.poll(ends).toEqual([210, 210]);
  await undo(page).click();
  expect(await ends()).toEqual([120, 120]);
});

test('an item that is pressed is gone to where it is not in sight, and is left where it is', async ({ page }) => {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  await lay(page, [item('n101', 0, 90, { kind: 'image', media: leaves }), item('n102', 90, 90, { kind: 'image', media: bricks })]); // prettier-ignore
  const items = page.locator('.item');
  await items.nth(1).click();
  await expect.poll(() => frame(page)).toBe(90);
  await go(page, 120);
  await items.nth(1).click();
  expect(await frame(page)).toBe(120);
  await items.nth(0).click();
  await expect.poll(() => frame(page)).toBe(0);
});

test('a title and credits are put around the clips by one press, and the title typed at once', async ({ page }) => {
  await page.getByLabel('Add files').setInputFiles([file('heard.mp4')]);
  await press(page, 'Add title and credits').click();
  expect(await line(page)).toEqual(['title', 'heard.mp4', 'credits']);
  await page.keyboard.type('A walk');
  expect((await pictures(page))[0]!.what).toMatchObject({ text: 'A walk' });
  await page.keyboard.press('Tab');
  for (let i = 0; i < 2; i++) await undo(page).click();
  expect(await line(page)).toEqual(['heard.mp4']);
});

for (const width of [375, 320])
  test(`on a phone the next step is always at hand, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    const next = page.locator('#next');
    await expect(next).toBeHidden();
    await expect(page.getByRole('toolbar', { name: 'Timeline' })).toBeHidden();
    // It can be said what it is for before there is anything in it.
    await page.getByLabel('Aspect ratio').selectOption('tall');
    await start(page).getByRole('button', { name: 'Write a script' }).click();
    // The script is fetched only now, and nobody types before there is somewhere to.
    await expect(says(page, 1)).toBeFocused();
    await page.keyboard.type('This is the first of them. And this one comes after it.');
    await expect(next).toHaveText('Next: add your clips');
    await expect(next).toBeInViewport({ ratio: 1 });
    const chooser = page.waitForEvent('filechooser');
    await next.click();
    await (await chooser).setFiles([file('heard.mp4')]);
    await expect(next).toHaveText('Next: add captions');
    await next.click();
    await expect(page.getByRole('textbox', { name: 'Caption 1', exact: true })).toBeVisible();
    await expect(next).toHaveText('Next: export your video');
    await expect(next).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const small = await page.locator('button, summary, input[type=text]').evaluateAll((all) => all.filter((one) => one.checkVisibility() && one.getBoundingClientRect().height < 44).length); // prettier-ignore
    expect(small).toBe(0);
    await next.click();
    await page
      .getByRole('dialog', { name: 'Export your video' })
      .getByRole('button', { name: 'Export 1 video' })
      .click();
    await expect(page.locator('#doing')).toHaveText(/^Exported as /, { timeout: 80_000 });
  });
