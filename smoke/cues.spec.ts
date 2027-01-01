/** The sounds that come with transitions and titles: a file of clips opened, those a video needs put in, set, heard and kept. */
import type { Locator, Page } from '@playwright/test';
import { clipOf, type Clip } from '../src/core/library';
import { writeClipsFile } from '../src/page/bundle';
import { chooser, expect, item, lay, LEAVES, open, project, settings, test } from './app';

/** A second of a tone as a file, by the bytes a WAV has. */
function tone(hertz: number): Buffer {
  const bytes = Buffer.alloc(44 + 96_000);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + 96_000, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(48_000, 24);
  bytes.writeUInt32LE(96_000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(96_000, 40);
  for (let i = 0; i < 48_000; i++) bytes.writeInt16LE(Math.round(9000 * Math.sin((i * hertz * 2 * Math.PI) / 48_000)), 44 + i * 2); // prettier-ignore
  return bytes;
}
const effect = (id: string, of: string, name: string): Clip => ({ ...clipOf(id, 1, { kind: 'sound', name: `${id}.wav`, lasts: 3000, width: 0, height: 0, heard: true, cue: { of, hit: 600, gain: 100 } }), name }); // prettier-ignore
const TONES: Record<string, number> = { a: 300, b: 500, c: 700, d: 900 };
const shelf = async () => {
  const clips = [effect('a', 'whoosh', 'Whoosh 1'), effect('b', 'whoosh', 'Whoosh 2'), effect('c', 'impact', 'Impact 1'), { ...effect('d', 'pop', 'Song'), media: { ...effect('d', 'pop', '').media, cue: undefined as never } }]; // prettier-ignore
  const file = await writeClipsFile(clips, (id) => new Blob([new Uint8Array(tone(TONES[id]!))], { type: 'audio/wav' })); // prettier-ignore
  return { name: 'Sounds.cutupclips', mimeType: '', buffer: Buffer.from(await file.arrayBuffer()) };
};
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
/** Goes there by the button at the top, as there are others of that name, and comes back. */
const setting = async (page: Page, work: (on: Locator) => Promise<unknown>) => {
  await page.locator('#to-settings').click();
  await work(settings(page));
  await press(page, 'Back to editing');
};
const status = (page: Page) => page.locator('#status');
const cues = async (page: Page) => (await project(page)).media.flatMap(({ name, cue }) => (cue ? [`${cue.of}: ${name}`] : [])); // prettier-ignore
/** How loud the mix is at a frame, and how often it goes through nought in the half second after it, by which a tone is known. */
const heard = (page: Page, frame: number) =>
  page.evaluate((frame) => {
    const all = window.cutup.playing.mix?.left.slice(frame * 1600, frame * 1600 + 24_000) ?? [];
    let [turns, most] = [0, 0];
    all.forEach((one, i) => {
      most = Math.max(most, Math.abs(one));
      if (i && one >= 0 !== all[i - 1]! >= 0) turns++;
    });
    return most > 0.01 ? Math.round(turns / 50) * 50 : 0;
  }, frame);

test('a file of sounds is opened once, and every transition and title is heard from then on', async ({ page }) => {
  const files = page.getByLabel('Add files');
  await files.setInputFiles(await shelf());
  await expect(status(page)).toHaveText(/^4 from Sounds\.cutupclips are in the library\. Transitions and titles have sounds now\./); // prettier-ignore
  expect((await project(page)).cues).toEqual({ volume: 1 });
  // A video that is still to begin has no file that it does not need.
  expect((await project(page)).media).toEqual([]);

  const [leaves] = (await open(page, LEAVES)) as [string];
  const image = { kind: 'image', media: leaves } as const;
  await lay(page, [item('n101', 0, 60, image), item('n102', 40, 100, image, { transition: { id: 'WhipPan', settings: {} } })]); // prettier-ignore
  await page.evaluate(() => window.cutup.editor.edit((from) => ({ ...from, cues: { volume: 1 } })));
  await expect.poll(() => cues(page)).toEqual(['whoosh: Whoosh 1']);
  // It is not listed with the files of the video.
  await expect(page.locator('#bin').getByRole('listitem')).toHaveCount(1);
  // Its hit is 6 frames in and the middle is at 50, so it begins at 44.
  await expect.poll(() => heard(page, 46)).toBe(300);
  expect(await heard(page, 20)).toBe(0);

  // Another, by the page of settings, which is one step back.
  await setting(page, async () => {
    await chooser(page, 'Whoosh').selectOption('Whoosh 2');
    await expect.poll(() => cues(page)).toEqual(['whoosh: Whoosh 2']);
    await expect(chooser(page, 'Impact')).toBeHidden();
  });
  await expect.poll(() => heard(page, 46)).toBe(500);

  // None for this one alone, in the details of the join.
  await page.evaluate(() => window.cutup.editor.choose({ kind: 'join', id: 'n102' }));
  await page.getByRole('tab', { name: 'Details' }).click();
  const own = page.locator('#details-panel .row').filter({ hasText: 'Sound as it comes' }).locator('select');
  await expect(own.locator('option').first()).toHaveText('As usual, Whoosh');
  await own.selectOption('None');
  await expect.poll(() => heard(page, 46)).toBe(0);
  await press(page, 'Undo');
  await expect.poll(() => heard(page, 46)).toBe(500);
  // A kind that the library has nothing for is said.
  await own.selectOption('Burn');
  await setting(page, async (on) => {
    await expect(on.locator('#settings-sounds').getByRole('status')).toHaveText(/^The library has no sound for Burn\./);
    await on.getByLabel('Play sounds on transitions and titles').uncheck();
    await expect(on.getByLabel('How loud they are').first()).toBeHidden();
  });
  await expect(own).toBeHidden();

  // All of it is there as the page comes back.
  await press(page, 'Undo');
  await press(page, 'Undo');
  await page.evaluate(() => window.cutup.keeping.flush());
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect(await cues(page)).toEqual(['whoosh: Whoosh 2']);
  await expect.poll(() => heard(page, 46)).toBe(500);
});

test('the library says what each sound is for, has one used in a video, and takes the same file once', async ({
  page,
}) => {
  await press(page, 'Library');
  const view = page.locator('#library');
  const put = async () => view.getByLabel('Put files in the library').setInputFiles(await shelf());
  await put();
  await expect(view.locator('#library-said')).toHaveText(/^4 from Sounds\.cutupclips are in the library\./);
  await put();
  await expect(view.locator('#library-said')).toHaveText(/^0 from Sounds\.cutupclips are in the library\. 4 were there already\./); // prettier-ignore
  await expect(view.getByRole('listitem')).toHaveCount(4);
  await expect(view.getByRole('listitem').first()).toContainText('for Whoosh');
  await press(page, 'Use Impact 1 in this video');
  await expect(view.locator('#library-said')).toHaveText('Impact 1 is what Impact sounds like in this video.');
  expect(await cues(page)).toEqual(['impact: Impact 1']);
  // Music is put under the picture as ever.
  await press(page, 'Add Song to the timeline');
  await expect.poll(async () => (await project(page)).layers.flatMap(({ items }) => items).length).toBe(1);
  await view.getByLabel('Put files in the library').setInputFiles({ name: 'odd.cutupclips', mimeType: '', buffer: Buffer.from('no') }); // prettier-ignore
  await expect(view.locator('#library-said')).toHaveText(/^odd\.cutupclips could not be opened\. It is not a file of Cutup clips/); // prettier-ignore
});
