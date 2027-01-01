/** A pack made and changed on its page, by the controls that people have, and then used in a video. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { cardOf } from '../src/core/cards';
import type { Packed } from '../src/core/pack';
import type { Item } from '../src/core/project';
import { readPackFile } from '../src/page/bundle';
import { expect, LEAVES, project, test } from './app';

const maker = (page: Page) => page.locator('#making');
const press = (page: Page, name: string | RegExp) => maker(page).getByRole('button', { name, exact: true }).click();
const status = (page: Page) => maker(page).locator('.status');
const piece = (page: Page, name: string) => maker(page).getByRole('button', { name: `${name}, on the card` });
const number = (page: Page, name: string) => maker(page).getByRole('spinbutton', { name });
/** From the left and the top, and how wide and high, as the rows say. */
const box = async (page: Page) => {
  const all: number[] = [];
  for (const name of ['From the left', 'From the top', 'Width', 'Height']) all.push(Number(await number(page, name).inputValue())); // prettier-ignore
  return all;
};
const begin = async (page: Page) => {
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'New pack' }).click();
  await expect(maker(page).getByRole('heading', { name: 'My pack' })).toBeVisible();
};
const exported = async (page: Page, name: string): Promise<{ buffer: Buffer; pack: Packed }> => {
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: `Export ${name}` }).click();
  const buffer = readFileSync(await (await coming).path());
  return { buffer, pack: (await readPackFile(new Blob([new Uint8Array(buffer)]))).pack };
};
const picture = (page: Page, frame = 0) => page.evaluate((frame) => window.cutup.go(frame).then(() => window.cutup.pixels()).then(({ data }) => data.reduce((sum, one, i) => (sum * 31 + one * (i % 7)) % 1e9, 0)), frame); // prettier-ignore
/** How far one place on what is drawn of the card is from a colour. */
const inked = (page: Page, x: number, y: number) =>
  maker(page).locator('.large canvas').evaluate((canvas: HTMLCanvasElement, [x, y]) => {
    const { data } = canvas.getContext('2d')!.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1);
    return [...data];
  }, [x, y] as const); // prettier-ignore

test('a pack is made from nothing, and is the same in another browser', async ({ page, browser }) => {
  await begin(page);
  await page.getByLabel('Name of the pack').fill('News');
  await page.getByLabel('Accent').fill('#12ab34');
  await maker(page).getByLabel('Series').fill('Every day');
  await press(page, 'Files');
  await page.getByLabel('Add files').last().setInputFiles([
    { name: 'blocks.ttf', mimeType: 'font/ttf', buffer: readFileSync('smoke/fonts/blocks.ttf') },
    { name: 'leaves.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(LEAVES) },
    { name: 'thirty.mp4', mimeType: 'video/mp4', buffer: readFileSync('smoke/clips/thirty.mp4') },
    { name: 'odd.png', mimeType: 'image/png', buffer: Buffer.from('no') },
  ]); // prettier-ignore
  await expect(status(page)).toHaveText('odd.png is not a picture this browser can read.');
  await page.getByLabel('Name of thirty.mp4').fill('sting.mp4');
  await press(page, 'Look');
  // It is seen on the cards beside it, in the font that was only just added.
  const drawn = () => maker(page).locator('.seen canvas').first().evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()); // prettier-ignore
  const plain = await drawn();
  await maker(page).getByLabel('Title font').selectOption('blocks.ttf');
  const once = await drawn();
  expect(once).not.toBe(plain);
  await maker(page).getByLabel('Title font').selectOption('This device’s own');
  expect(await drawn()).toBe(plain);
  await maker(page).getByLabel('Title font').selectOption('blocks.ttf');

  await press(page, 'Cards');
  await press(page, 'New card');
  await page.getByLabel('Name of the card').fill('Quote');
  await page.getByLabel('Says at first').fill('So it goes');
  await page.getByLabel('Picture at first').selectOption('leaves.svg');
  await maker(page).getByLabel('Text animation').selectOption('Pop');
  await maker(page).getByLabel('As it leaves').selectOption('Fade out');
  await page.getByLabel('Behind it').selectOption('Accent');
  // Its name is on its button as it is typed.
  await expect(maker(page).locator('.kinds').getByRole('button', { name: 'Quote' })).toBeVisible();
  await expect.poll(() => inked(page, 0.02, 0.5)).toEqual([0x12, 0xab, 0x34, 255]);

  await press(page, 'Transitions');
  await press(page, 'Whip pan');
  await press(page, 'Whip pan earlier');
  await press(page, 'Settings of Whip pan');
  await maker(page).getByRole('spinbutton', { name: 'Blur' }).fill('20');
  await maker(page).getByRole('spinbutton', { name: 'Blur' }).press('Enter');
  await press(page, 'Effects');
  await press(page, 'Grain');
  await press(page, 'Keep');
  await expect(page.locator('#packs-said')).toHaveText('News is kept. Press Use to put it on this video.');

  const { buffer, pack } = await exported(page, 'News');
  expect(pack).toMatchObject({
    from: { name: 'News', made: 2 },
    colours: { accent: '#12ab34' },
    always: { series: 'Every day' },
    transitions: [{ id: 'WhipPan', settings: { blur: 0.2 } }, { id: 'Fade' }],
    effects: [{ id: 'Grain' }],
  });
  expect(pack.media.map(({ name, kind }) => [name, kind])).toEqual([['blocks.ttf', 'font'], ['leaves.svg', 'image'], ['sting.mp4', 'video']]); // prettier-ignore
  expect(pack.fonts).toEqual({ heading: pack.media[0]!.id });
  expect(pack.cards!.card1).toMatchObject({ text: 'So it goes', picture: pack.media[1]!.id, look: { name: 'Quote', ground: 'accent' } }); // prettier-ignore

  await page.getByRole('button', { name: 'Use News' }).click();
  const quote = (page: Page) => page.locator('#cards').getByRole('button', { name: 'Quote' });
  await quote(page).click();
  const before = await picture(page, 30);
  const other = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await other.goto(new URL('/', page.url()).href);
  await other.waitForFunction(() => 'cutup' in window);
  await other.getByLabel('Add files').first().setInputFiles({ name: 'news.cutuppack', mimeType: '', buffer }); // prettier-ignore
  await expect(other.locator('#worn')).toHaveText(/^News is on/);
  await quote(other).click();
  expect(await picture(other, 30)).toBe(before);
  await expect(other.locator('#clips button')).toHaveText(['leaves', 'sting.mp4, 3.0 s']);
  await other.context().close();
});

test('what is on a card is dragged, drawn larger and gone back on, in one shape alone', async ({ page }) => {
  await begin(page);
  await press(page, 'Cards');
  const words = piece(page, 'The card’s own words');
  const large = (await maker(page).locator('.large').boundingBox())!;
  const scale = 1920 / large.width;
  const { x, y, width, height } = (await words.boundingBox())!;
  await words.click();
  await expect(words).toHaveAttribute('aria-pressed', 'true');
  expect(await box(page)).toEqual([112, 330, 1040, 580]);
  await page.mouse.move(x + 100, y + 100);
  await page.mouse.down();
  await page.mouse.move(x + 130, y + 80, { steps: 4 });
  await page.mouse.up();
  const near = async (want: number[]) => {
    const now = await box(page);
    now.forEach((one, i) => expect(Math.abs(one - want[i]!), `${now.join()} for ${want.join()}`).toBeLessThan(3));
  };
  await near([112 + 30 * scale, 330 - 20 * scale, 1040, 580]);
  // It is let go of by Escape, with the page still open.
  await page.mouse.down();
  await page.mouse.move(x + 300, y + 300, { steps: 3 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await near([112 + 30 * scale, 330 - 20 * scale, 1040, 580]);
  // All of the drag is one step back.
  await press(page, 'Undo');
  await words.click();
  expect(await box(page)).toEqual([112, 330, 1040, 580]);
  await expect(maker(page).getByRole('button', { name: 'Undo' })).toBeDisabled();

  // By the corner at the bottom right, and then by the one at the top left.
  await page.mouse.move(x + width - 1, y + height - 1);
  await page.mouse.down();
  await page.mouse.move(x + width - 51, y + height - 31, { steps: 3 });
  await page.mouse.up();
  await near([112, 330, 1040 - 50 * scale, 580 - 30 * scale]);
  await page.mouse.move(x + 1, y + 1);
  await page.mouse.down();
  await page.mouse.move(x + 41, y + 21, { steps: 3 });
  await page.mouse.up();
  await near([112 + 40 * scale, 330 + 20 * scale, 1040 - 90 * scale, 580 - 50 * scale]);
  // The others are as they were, until they are to be the same.
  await maker(page).locator('.shapes').getByRole('button', { name: 'Square' }).click();
  expect(await box(page)).toEqual([80, 250, 920, 360]);
  await maker(page).locator('.shapes').getByRole('button', { name: 'Tall' }).click();
  await number(page, 'From the left').fill('108');
  await number(page, 'From the left').press('Enter');
  await press(page, 'The same in every shape');
  await maker(page).locator('.shapes').getByRole('button', { name: 'Wide' }).click();
  // 108 of 1080 across is 192 of 1920, and 500 of 1920 down is 281 of 1080.
  expect((await box(page)).slice(0, 2)).toEqual([192, 281]);
});

test('a card is worked by the keyboard alone', async ({ page }) => {
  await begin(page);
  await press(page, 'Cards');
  const mark = piece(page, 'Mark 3');
  await mark.focus();
  await page.keyboard.press('Enter');
  await expect(mark).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(mark).toBeFocused();
  expect(await box(page)).toEqual([116, 264, 1000, 12]);
  await maker(page).getByRole('combobox', { name: 'Colour' }).selectOption('Second');
  await expect.poll(() => inked(page, 0.2, 270 / 1080)).toEqual([0xff, 0xe5, 0, 255]);
  await mark.focus();
  await page.keyboard.press('Delete');
  await expect(mark).toHaveCount(0);
  // The keyboard is not lost with what it was on.
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  await page.keyboard.press('Control+z');
  await expect(mark).toHaveCount(1);
  await press(page, 'Add words');
  await expect(piece(page, 'What you do')).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Which words').selectOption('Others, asked for in each video');
  await page.getByLabel('Asked for as').fill('Where it was');
  await number(page, 'Largest').fill('90');
  await number(page, 'Largest').press('Enter');
  await expect(piece(page, 'Where it was')).toBeVisible();
  await press(page, 'Keep');
  const { pack } = await exported(page, 'My pack');
  const { asks, lines, marks } = cardOf({ style: 'title' }, pack);
  expect(asks).toEqual({ topic: 'Subject', words1: 'Where it was' });
  expect(lines.at(-1)).toMatchObject({ name: 'words1', most: 90, least: 30 });
  expect(marks[2]).toMatchObject({ colour: 'second', at: { wide: [116, 264, 1000, 12] } });
  // What it asks for is asked for in a video.
  await page.getByRole('button', { name: 'Use My pack' }).click();
  await page.locator('#cards').getByRole('button', { name: 'Title' }).click();
  await page.locator('#details-panel').getByLabel('Where it was').fill('Oslo');
  expect((await project(page)).layers[1]!.items[0]!.what).toMatchObject({ words: { words1: 'Oslo' } });
});

test('a pack is made of what an answer says, and what is wrong in that is named', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await begin(page);
  await press(page, 'From a description');
  await page.getByLabel('What it is to look like').fill('Like an old newspaper');
  await press(page, 'Copy the request');
  await expect(status(page)).toHaveText(/^The request is copied/);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Like an old newspaper');
  expect(text).toMatch(/- WhipPan: Whip pan\. Settings: .*blur \(0 to 1, usually 0\.\d+\)/);

  const at = { wide: [100, 700, 900, 200], square: [80, 700, 900, 200], portrait: [80, 900, 900, 200], tall: [80, 900, 900, 200] }; // prettier-ignore
  const line = { name: 'text', font: 'body', most: 90, least: 40, colour: 'paper', block: 'accent', at };
  const answer = { name: 'Gazette', colours: { paper: '#FBF3DD', ink: 'black' }, cards: { quote: { text: 'Extra', look: { name: 'Quote', marks: [], lines: [line, { ...line, font: 'Times' }] } } }, transitions: ['Page turn', 'Sparkles'] }; // prettier-ignore
  await page.getByLabel('The answer').fill('I would rather not.');
  await press(page, 'Use the answer');
  await expect(status(page)).toHaveText(/^There is no pack in that/);
  await page.getByLabel('The answer').fill(`Of course!\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\``);
  await press(page, 'Use the answer');
  await expect(status(page)).toHaveText('The pack is as the answer says. What could not be read of it was left out.');
  await expect(maker(page).locator('.words li')).toHaveText(['The colour ink could not be read.', 'Line 2 of the card quote could not be read.', 'Sparkles is not known here.']); // prettier-ignore
  await expect(maker(page).getByRole('heading', { name: 'Gazette' })).toBeVisible();
  await press(page, 'Undo');
  await expect(maker(page).getByRole('heading', { name: 'My pack' })).toBeVisible();
  await press(page, 'Redo');
  await press(page, 'Keep');
  const { pack } = await exported(page, 'Gazette');
  expect(Object.keys(pack.cards!)).toEqual(['title', 'credits', 'strip', 'captions', 'list', 'ticker', 'quote']);
  expect(pack.colours).toMatchObject({ paper: '#fbf3dd', ink: '#0a0a0a' });
  expect(pack.transitions!.map(({ id }) => id)).toEqual(['BookFlip']);
});

test('how long shots and cards take is set, gone back on, and gone by in a video', async ({ page }) => {
  await begin(page);
  await press(page, 'Transitions');
  const [shots, cards] = [number(page, 'From one shot to the next'), number(page, 'To and from a card')];
  await expect(shots).toHaveValue('');
  await expect(cards).toHaveValue('');
  // By letters it is changed once they are all there, and that is one step.
  await shots.click();
  await page.keyboard.type('0.5');
  await page.keyboard.press('Tab');
  await expect(cards).toBeFocused();
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await press(page, 'Undo');
  await expect(cards).toHaveValue('');
  await expect(shots).toHaveValue('0.5');
  await press(page, 'Undo');
  await expect(shots).toHaveValue('');
  await expect(maker(page).getByRole('button', { name: 'Undo' })).toBeDisabled();
  await press(page, 'Redo');
  await press(page, 'Redo');
  await expect(cards).toHaveValue('0');
  // More than there can be is brought to the most, and what is no number changes nothing.
  await cards.fill('9');
  await cards.press('Enter');
  await expect(cards).toHaveValue('5');
  await cards.press('ControlOrMeta+a');
  await page.keyboard.type('-');
  await page.keyboard.press('Enter');
  await expect(cards).toHaveValue('5');
  await cards.fill('0');
  await cards.press('Enter');
  // They are there whatever is on offer.
  await maker(page).getByLabel('Every transition there is, and any to come').check();
  await expect(shots).toHaveValue('0.5');
  await press(page, 'Keep');
  expect((await exported(page, 'My pack')).pack.joins).toEqual({ shots: 15, cards: 0 });

  await page.getByRole('button', { name: 'Use My pack' }).click();
  await page.getByLabel('Add files').first().setInputFiles(['smoke/clips/thirty.mp4', 'smoke/clips/twenty-four.mp4']);
  await expect.poll(async () => (await project(page)).layers[1]!.items.length).toBe(2);
  await page.locator('#cards').getByRole('button', { name: 'Credits', exact: true }).click();
  const [one, two, credits] = (await project(page)).layers[1]!.items as [Item, Item, Item];
  expect([one.at + one.lasts - two.at, two.at + two.lasts - credits.at]).toEqual([15, 0]);

  // Emptied, it is as usual again, and the pack says nothing of it.
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'Edit My pack' }).click();
  await press(page, 'Transitions');
  for (const one of [shots, cards]) {
    await one.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Tab');
    await expect(one).toHaveValue('');
  }
  await press(page, 'Keep');
  expect((await exported(page, 'My pack')).pack).not.toHaveProperty('joins');
});

test('one that is changed changes no video until it is updated, and nothing is lost by the way', async ({ page }) => {
  await begin(page);
  await press(page, 'Keep');
  await page.getByRole('button', { name: 'Use My pack' }).click();
  await page.locator('#cards').getByRole('button', { name: 'Title' }).click();
  const before = await picture(page);
  await page.getByRole('tab', { name: 'Files' }).click();
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'Edit My pack' }).click();
  await page.getByLabel('Paper, behind words').fill('#ffcc00');
  // Escape asks first, and goes on with it.
  await page.keyboard.press('Escape');
  await expect(status(page)).toHaveText('It has changes that are not kept.');
  await press(page, 'Go on with it');
  await expect(page.getByLabel('Paper, behind words')).toHaveValue('#ffcc00');
  await press(page, 'Cards');
  await press(page, 'Add words');
  await press(page, 'Keep');
  await expect(page.locator('#packs-said')).toHaveText('My pack is kept. This video is as it was until you press Update, in Settings.'); // prettier-ignore
  await page.locator('#packs-close').click();
  expect(await picture(page)).toBe(before);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Update to what the pack is now' }).click();
  // What is new on the card is asked for right there, and the card is still chosen.
  await page.locator('#settings').getByLabel('What you do').fill('Writer');
  await page.getByRole('button', { name: 'Back to editing' }).click();
  await expect(page.locator('.item').first()).toHaveAttribute('aria-pressed', 'true');
  expect((await project(page)).pack!.always).toEqual({ role: 'Writer' });
  expect((await project(page)).pack!.colours.paper).toBe('#ffcc00');
  expect(await picture(page)).not.toBe(before);

  // A file that was taken out is not kept for ever.
  const files = () =>
    page.evaluate(
      () =>
        new Promise<number>((done) => {
          const asked = indexedDB.open('cutup packs', 1);
          asked.onsuccess = () => {
            const all = asked.result.transaction('packs').objectStore('packs').getAll();
            all.onsuccess = () => {
              asked.result.close();
              done(Object.keys((all.result as { files: object }[])[0]!.files).length);
            };
          };
        }),
    );
  await page.locator('#wearing').click();
  await page.getByRole('button', { name: 'Edit My pack' }).click();
  await press(page, 'Files');
  await page.getByLabel('Add files').last().setInputFiles('smoke/fonts/blocks.ttf');
  await expect(status(page)).toHaveText('blocks.ttf was added');
  await press(page, 'Keep');
  await expect(maker(page)).toBeHidden();
  expect(await files()).toBe(1);
  await page.getByRole('button', { name: 'Edit My pack' }).click();
  await press(page, 'Files');
  await press(page, 'Take out blocks.ttf');
  await press(page, 'Keep');
  await expect(maker(page)).toBeHidden();
  expect(await files()).toBe(0);

  // Let go of, it is as it was, and so it is once the page is loaded again.
  await page.getByRole('button', { name: 'Edit My pack' }).click();
  await page.getByLabel('Name of the pack').fill('Other');
  await press(page, 'Close');
  await press(page, 'Let go of the changes');
  await expect(maker(page)).toBeHidden();
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  await page.locator('#wearing').click();
  await expect(page.getByRole('button', { name: 'Edit My pack' })).toBeVisible();
});

for (const width of [1280, 375, 320])
  test(`all of its page fits and has a name, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await begin(page);
    for (const place of ['Look', 'Cards', 'Transitions', 'Effects', 'Files', 'From a description']) {
      await press(page, place);
      if (place === 'Cards') await press(page, 'The card’s own words');
      const wrong = await page.evaluate((least) => {
        const dialog = document.getElementById('making')!;
        const all = [...dialog.querySelectorAll<HTMLElement>('button, .button, select, input:not([type="file"]), textarea')].filter((one) => one.checkVisibility()); // prettier-ignore
        const named = (one: HTMLElement) => one.getAttribute('aria-label') ?? (one as HTMLInputElement).labels?.[0]?.textContent ?? one.textContent; // prettier-ignore
        return [
          ...(dialog.scrollWidth > dialog.clientWidth ? [`${dialog.scrollWidth - dialog.clientWidth} too wide`] : []),
          ...all.filter((one) => !named(one)?.trim()).map((one) => `no name: ${one.outerHTML.slice(0, 80)}`),
          ...all.filter((one) => !one.matches('.piece, [type="checkbox"], [type="range"]') && (one.offsetHeight < least || one.offsetWidth < least)).map((one) => `small: ${one.outerHTML.slice(0, 80)}`), // prettier-ignore
        ];
      }, width < 900 ? 44 : 24); // prettier-ignore
      expect(wrong, place).toEqual([]);
      if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/maker-${width}-${place.split(' ')[0]}.png`, await page.screenshot()); // prettier-ignore
    }
  });

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 700 } });
  test('the first touch chooses, and what is chosen is dragged', async ({ page }) => {
    await begin(page);
    await press(page, 'Cards');
    const words = piece(page, 'The card’s own words');
    const client = await page.context().newCDPSession(page);
    const drag = async (by: number) => {
      const { x, y } = (await words.boundingBox())!;
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', to?: number) =>
        client.send('Input.dispatchTouchEvent', { type, touchPoints: to === undefined ? [] : [{ x: x + 60 + to, y: y + 40 }] }); // prettier-ignore
      await touch('touchStart', 0);
      for (let i = 1; i <= 6; i++) await touch('touchMove', (by * i) / 6);
      await touch('touchEnd');
    };
    await drag(30);
    await expect(maker(page).getByRole('button', { name: 'Undo' })).toBeDisabled();
    await words.tap();
    await expect(words).toHaveAttribute('aria-pressed', 'true');
    await drag(30);
    expect((await box(page))[0]).toBeGreaterThan(200);
  });
});
