/** What a drawing of the video tells is worth a look, as Save is opened, and to an assistant. */
import { BRICKS, expect, item, lay, open, svg, test, video } from './app';

test('a picture with nothing round it, and captions over it, are said, and not of a clip that fills the frame', async ({
  page,
}) => {
  const [round, bricks, clip] = await open(page, svg('<circle cx="160" cy="90" r="85" fill="#fe4"/>'), BRICKS, 'thirty.mp4'); // prettier-ignore
  const checks = page.getByRole('group', { name: 'Worth a look first' });
  const found = async () => {
    await page.getByRole('button', { name: 'Export video' }).click();
    const drawn = await page.evaluate(async () => (await (await window.cutup.assistant()).call('look')).worth_a_look);
    const said = (await checks.isVisible()) ? await checks.locator('p').allTextContents() : [];
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    return { drawn: drawn as string[], said };
  };
  const caption = (id: string) => page.evaluate((id) => {
    const { editor } = window.cutup;
    editor.edit((from) => ({ ...from, media: from.media.map((one) => (one.id === id ? { ...one, captions: [{ from: 0, to: 3000, says: 'What is said here goes on for a while.' }] } : one)) })); // prettier-ignore
  }, id); // prettier-ignore

  expect(await lay(page, [item('n50', 0, 30, video(clip!), { fit: 'fill' })])).toEqual([]);
  await caption(clip!);
  const none = await found();
  expect(none.drawn.join(' ')).not.toMatch(/black|captions/);
  expect(none.said.join(' ')).not.toMatch(/black|captions/);

  // One in a frame has the background round it, and that is not black.
  await page.locator('#timeline .item').first().click();
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('group', { name: 'Frame round it' }).getByRole('button', { name: 'Browser' }).click();
  expect((await found()).drawn.join(' ')).not.toMatch(/black/);

  // The clip is under it for its words alone, too small to be seen.
  const small = { place: { x: 0.02, y: 0.02, size: 0.02, turn: 0 } };
  await lay(page, [item('n50', 0, 30, video(clip!), small)], [item('n51', 0, 30, { kind: 'image', media: round! })]);
  await caption(clip!);
  const both = await found();
  expect(both.drawn.join(' ')).toMatch(/captions lie over the picture.*black round the picture/);
  expect(both.said).toHaveLength(both.drawn.length);

  // With something behind it, and out of the way of the words.
  await lay(page, [item('n52', 0, 30, { kind: 'image', media: bricks! }, { fit: 'fill' })], [item('n50', 0, 30, video(clip!), small)], [item('n51', 0, 30, { kind: 'image', media: round! }, { place: { x: 0.5, y: 0.35, size: 0.6, turn: 0 } })]); // prettier-ignore
  await caption(clip!);
  expect((await found()).drawn.join(' ')).not.toMatch(/black|captions/);
});
