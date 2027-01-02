/** The tools an assistant works the page by, through the page as it is built, and what whoever sits there sees of that. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { BRICKS, expect, item, lay, LEAVES, open, test, video } from './app';

type Its = Readonly<Record<string, unknown>> & {
  done?: string;
  refused?: string;
  goes_on?: string;
  changed?: string[];
  changed_by_somebody_else?: string[];
};
const call = (page: Page, name: string, input?: unknown): Promise<Its> =>
  page.evaluate(async ([name, input]) => (await window.cutup.assistant()).call(name as string, input), [name, input]);
const project = (page: Page) => page.evaluate(() => window.cutup.project());
const drawn = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
const SHOTS = [
  { says: 'One thing is here.', sees: 'Leaves' },
  { says: 'Another is there.', sees: 'Bricks' },
];

test('a video from nothing by the tools alone, each call one step on the timeline', async ({ page }) => {
  test.setTimeout(90_000);
  expect((await call(page, 'begin', { shape: 'tall', name: 'Two things' })).done).toContain('Two things');
  await expect(page.getByLabel('Name of the project')).toHaveValue('Two things');
  const wrote = await call(page, 'write_script', { shots: SHOTS });
  expect(wrote.changed?.length).toBeGreaterThan(0);

  const { hand_over } = await call(page, 'files');
  expect(hand_over).toContain('Files for the assistant');
  await page.getByLabel('Files for the assistant').setInputFiles([drawn('leaves.svg', LEAVES), drawn('bricks.svg', BRICKS)]); // prettier-ignore
  const came = await call(page, 'files');
  expect(came.done).toMatch(/is leaves\.svg.*is bricks\.svg/);
  const { media, script, layers } = await project(page);
  expect(media.map(({ name }) => name)).toEqual(['leaves.svg', 'bricks.svg']);
  expect(layers.flatMap(({ items }) => items)).toEqual([]);

  // A voice is made on the processor, which can outlast a call.
  let read = await call(page, 'read_aloud');
  while (read.goes_on) {
    await page.waitForTimeout(500);
    const state = await call(page, 'state');
    if (!state.going_on) read = state.came_of_the_last as Its;
  }
  expect(read.done).toContain('2 shots were read');
  const shots = script!.map(({ id }, i) => ({ shot: id, file: media[i]!.id }));
  const before = await project(page);
  const put = await call(page, 'film', { shots });
  expect(put.refused).toBeUndefined();
  const after = await project(page);
  expect(after.layers.flatMap(({ items }) => items).filter(({ shot }) => shot).length).toBeGreaterThanOrEqual(2);
  await call(page, 'caption', { from: 'script' });

  // Whoever sits there sees it said, and one Undo takes back all of the last call.
  await expect(page.getByRole('region', { name: 'Assistant', exact: true })).toContainText('Assistant:');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await project(page)).layers).toEqual(after.layers);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await project(page)).layers).toEqual(before.layers);
});

test('what cannot be done is said, and leaves everything as it was', async ({ page }) => {
  const [leaves] = await open(page, LEAVES);
  const before = await project(page);
  for (const [name, input, words] of [
    ['film', { shots: [{ shot: 'n99', file: leaves }] }, /n99/],
    [
      'edit',
      {
        edits: [
          { do: 'shape', shape: 'tall' },
          { do: 'remove', ids: ['n99'] },
        ],
      },
      /n99/,
    ],
    ['edit', { edits: 'all' }, /list/],
    ['look', {}, /nothing on the timeline/],
    ['save', {}, /nothing on the timeline/],
    ['pack', { pack: 'None such' }, /None such/],
    ['files', { clips: ['none'] }, /no clip/],
    ['undo', {}, /nothing/],
    ['caption', { from: 'speech' }, /heard/],
    ['post', {}, /no tool/],
    ['constructor', {}, /no tool/],
  ] as const) {
    const answer = await call(page, name, input);
    expect(answer.refused, name).toMatch(words);
    expect(answer.changed, name).toBeUndefined();
  }
  expect(await project(page)).toEqual(before);
  const names = await page.evaluate(async () => (await window.cutup.assistant()).tools.map(({ name }) => name));
  expect(names).toEqual(['state', 'choices', 'begin', 'again', 'pack', 'write_script', 'files', 'film', 'read_aloud', 'line_up', 'caption', 'edit', 'look', 'undo', 'save']); // prettier-ignore
});

test('it takes back what it did, and never what somebody did since', async ({ page }) => {
  const [leaves] = await open(page, LEAVES);
  const start = await project(page);
  const add = () => call(page, 'edit', { edits: [{ do: 'add', file: leaves, at: 0 }, { do: 'shape', shape: 'tall' }] }); // prettier-ignore
  expect((await add()).refused).toBeUndefined();
  await page.getByRole('button', { name: 'Undo that' }).click();
  await expect(page.getByRole('button', { name: 'Undo that' })).toBeHidden();
  expect(await project(page)).toEqual(start);

  await add();
  const [one] = (await project(page)).layers.flatMap(({ items }) => items);
  // As somebody does it at the page.
  await page.evaluate(() => {
    const { editor } = window.cutup;
    editor.edit((from) => ({ ...from, frame: 'square' }));
  });
  const theirs = await project(page);
  const refused = await call(page, 'undo');
  expect(refused.refused).toContain('Somebody at the page changed something');
  expect(refused.changed_by_somebody_else?.join(' ')).toMatch(/square/);
  expect(await project(page)).toEqual(theirs);
  const next = await call(page, 'edit', { edits: [{ do: 'opacity', id: one!.id, opacity: 0.5 }] });
  expect(next.refused).toBeUndefined();
  expect(next.changed).toHaveLength(1);
  expect(next.changed_by_somebody_else).toBeUndefined();
  expect((await call(page, 'undo')).done).toBeDefined();
  expect(await project(page)).toEqual(theirs);
});

test('what is said is listened to before it is cut by that', async ({ page }) => {
  const [said] = await open(page, 'said.mp4');
  // In one lot, so that nobody has had the time to listen to it.
  const cut = await call(page, 'edit', { edits: [{ do: 'add', file: said, at: 0 }, { do: 'cut_silences' }] });
  expect(cut.refused).toBeUndefined();
  expect(cut.done).toMatch(/silence/);
});

test('a drag is let go of before anything is changed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const [leaves] = await open(page, LEAVES);
  await call(page, 'edit', { edits: [{ do: 'add', file: leaves, at: 0 }] });
  const block = (await page.locator('.item').first().boundingBox())!;
  await page.mouse.move(block.x + block.width / 2, block.y + block.height / 2);
  await page.mouse.down();
  await page.mouse.move(block.x + block.width / 2 + 60, block.y + block.height / 2, { steps: 4 });
  expect(await page.evaluate(() => window.cutup.editor.drags)).toBe(true);
  const change = call(page, 'edit', { edits: [{ do: 'shape', shape: 'tall' }] });
  await page.waitForTimeout(300);
  expect((await project(page)).frame).toBe('wide');
  await page.mouse.up();
  expect((await change).refused).toBeUndefined();
  const after = await project(page);
  expect(after.frame).toBe('tall');
  expect(after.layers.flatMap(({ items }) => items)[0]!.at).toBeGreaterThan(0);
});

test('it sees moments as they will be, each with its time', async ({ page }) => {
  const [leaves, bricks, clip] = await open(page, LEAVES, BRICKS, 'thirty.mp4');
  const wrong = await lay(page, [
    item('n51', 0, 30, { kind: 'image', media: leaves! }),
    item('n52', 30, 30, { kind: 'image', media: bricks! }),
    item('n53', 60, 20, video(clip!)),
  ]);
  expect(wrong).toEqual([]);
  const looked = await call(page, 'look');
  expect(looked.done).toContain('What the assistant looked at');
  expect(looked.moments).toMatchObject([0.47, 1.47, 2.3].map((at) => ({ at: expect.closeTo(at, 1) }))); // prettier-ignore
  const sheet = page.getByRole('img', { name: 'What the assistant looked at' });
  await expect(sheet).toBeVisible();
  // The three of them, by their own background, and not one of them three times over.
  const seen = await sheet.evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const at = (x: number, y: number) => [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data.slice(0, 3)];
    return { width, height, first: at(12, 12) };
  });
  expect(seen.width).toBeLessThanOrEqual(1240);
  expect(seen.height).toBeLessThanOrEqual(860);
  for (const [i, is] of [0x11, 0x77, 0x44].entries()) expect(Math.abs(seen.first[i]! - is)).toBeLessThan(6);
  const one = await call(page, 'look', { at: [1.5], shape: 'tall' });
  expect(one.moments).toHaveLength(1);
  const size = await sheet.evaluate(({ width, height }: HTMLCanvasElement) => width / height);
  expect(size).toBeLessThan(0.7);
  expect((await call(page, 'look', { at: [9] })).refused).toContain('9');
  expect((await project(page)).frame).toBe('wide');
});

test('a plain picture is made, once for each colour, and goes behind all of it', async ({ page }) => {
  const [leaves] = await open(page, LEAVES);
  await call(page, 'edit', { edits: [{ do: 'add', file: leaves, at: 0 }] });
  const made = await call(page, 'files', { plain: 'ink' });
  expect(made.done).toMatch(/^n\d+ is Plain #[0-9a-f]{6}\.svg\.$/);
  expect((await call(page, 'files', { plain: 'ink' })).done).toBe(made.done);
  expect((await call(page, 'files', { plain: 'paper;' })).refused).toContain('no colour');
  const file = made.done!.split(' ')[0];
  expect((await call(page, 'edit', { edits: [{ do: 'background', file }] })).refused).toBeUndefined();
  expect((await project(page)).layers[0]!.items).toMatchObject([{ at: 0, what: { media: file }, fit: 'cover' }]);
});

test('a new project leaves the one that was open where it is kept', async ({ page }) => {
  await open(page, LEAVES);
  await page.evaluate(() => window.cutup.keeping.flush());
  const id = await page.evaluate(() => window.cutup.keeping.id);
  const loaded = page.waitForEvent('load');
  expect((await call(page, 'begin', { shape: 'square' })).done).toContain('once more');
  await loaded;
  await page.waitForFunction(() => 'cutup' in window);
  expect((await call(page, 'begin', { shape: 'square' })).done).toContain('square');
  expect(await page.evaluate(() => window.cutup.keeping.id)).not.toBe(id);
  expect(await project(page)).toMatchObject({ frame: 'square', media: [] });
  await page.goto(`/#project=${id}`);
  await page.waitForFunction((id) => window.cutup?.keeping.id === id, id);
  expect((await project(page)).media).toHaveLength(1);
});

test('it saves a file, and says how far that is', async ({ page }) => {
  const [leaves] = await open(page, LEAVES);
  await lay(page, [item('n51', 0, 10, { kind: 'image', media: leaves! })]);
  const file = page.waitForEvent('download');
  expect((await call(page, 'save', { shapes: ['wide'] })).done).toContain('state');
  expect((await file).suggestedFilename()).toMatch(/\.mp4$/);
  await expect.poll(async () => (await call(page, 'state')).saving).toMatch(/Exported/);
  expect((await call(page, 'save', { shapes: ['round'] })).refused).toContain('round');
  expect((await call(page, 'save', { hide: ['n999'] })).refused).toMatch(/no layer "?n999"? with a picture/);
  expect((await call(page, 'save', { mute: [(await project(page)).layers[0]!.id] })).refused).toContain('with a sound');
  expect((await call(page, 'save', { size: 'huge' })).refused).toContain('best, smaller');
  await lay(page, [item('n51', 0, 9000, { kind: 'image', media: leaves! })]);
  expect((await call(page, 'save', { under: 5 })).refused).toMatch(
    /too long to be a file of 5 MB.*least it can be is 17 MB/,
  );
  // What it asks for is for this once, and not for the person's next.
  await lay(page, [item('n51', 0, 10, { kind: 'image', media: leaves! })]);
  const cover = page.waitForEvent('download', (down) => down.suggestedFilename().endsWith('.jpg'));
  expect(
    (
      await call(page, 'save', {
        under: 5,
        cover: 'now',
        hide: [(await project(page)).layers.find(({ items }) => items.length)!.id],
      })
    ).done,
  ).toContain('state');
  await cover;
  await expect.poll(async () => (await call(page, 'state')).saving).toMatch(/Its cover is.* hidden\./);
  await page.getByRole('button', { name: 'Export video' }).click();
  await expect(page.locator('#tracks summary')).toHaveText('Tracks: all in the video');
  await expect(page.getByLabel('File size')).toHaveValue('best');
  await expect(page.getByLabel('Cover image')).toHaveValue('none');
});

test('every choice can be asked for, and nobody without an assistant has any of it', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.reload();
  await page.waitForFunction(() => 'cutup' in window);
  expect(asked.filter((one) => /assist/.test(one))).toEqual([]);
  await expect(page.getByLabel('Files for the assistant')).toHaveCount(0);
  for (const of of ['packs', 'cards', 'transitions', 'effects', 'clips', 'edits']) {
    const answer = await call(page, 'choices', { of });
    expect(answer.refused, of).toBeUndefined();
    if (!['packs', 'clips'].includes(of)) expect((answer[of] as unknown[]).length, of).toBeGreaterThan(3);
  }
  expect(asked.filter((one) => /assistant/.test(one))).toHaveLength(1);
  // It may ask for models where they are given out, and nobody else for anything, by the policy that it is served with.
  expect(readFileSync('netlify.toml', 'utf8')).toContain('; connect-src https://huggingface.co https://*.hf.co; ');
});
