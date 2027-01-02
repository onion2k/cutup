/** The page with files in it, and what can be read off what it draws. */
import { createReadStream, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test as base, type Page, type Locator, type Route } from '@playwright/test';
import type { Seen, Shown } from '../src/core/at';
import type { Item, Media, Project, What } from '../src/core/project';
import type {} from '../src/page/api';
import { MODELS, type ModelId } from '../src/voices/models';
import { modelAt, modelHere } from '../build/models';

const TYPES = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  png: 'image/png',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
} as const;

const FOLDS = ['move', 'clips', 'tools', 'tracks'];

/**
 * Has one that is over some 75 MB given out by a server of our own, as the browser takes no more from a test. The policy of the
 * page would not have it go there, so the worker that asks goes without one: what is asked is for the test to count.
 */
export async function giveBig(page: Page, id: ModelId): Promise<void> {
  await page.route('**/assets/reading.worker-*.js', async (route) => {
    const answer = await route.fetch();
    const headers = Object.entries(answer.headers()).filter(([name]) => name !== 'content-security-policy');
    await route.fulfill({ response: answer, headers: Object.fromEntries(headers) });
  });
  const path = await modelHere(id);
  const server = createServer((_, answer) => {
    answer.writeHead(200, { 'access-control-allow-origin': '*' });
    createReadStream(path).pipe(answer);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  page.on('close', () => server.close());
  const location = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  await page.route(MODELS[id].url, (route) =>
    route.fulfill({ status: 302, headers: { location, 'access-control-allow-origin': '*' } }),
  );
}
/** Gives a model out of `models/`, where Hugging Face would, so that the tests need no connection. */
async function giveModel(route: Route): Promise<void> {
  const id = modelAt(route.request().url());
  if (!id) return route.abort();
  await route.fulfill({ path: await modelHere(id), headers: { 'access-control-allow-origin': '*' } });
}

/** Every test fails on an error that the page says to the console, unless it says that it will. */
export const test = base.extend<{ wrong: string[] }>({
  wrong: [
    async ({ page }, use) => {
      const wrong: string[] = [];
      page.on('pageerror', ({ message }) => wrong.push(message));
      page.on('console', (message) => message.type() === 'error' && wrong.push(message.text()));
      await page.route('https://huggingface.co/**', giveModel);
      // All is unfolded, as somebody has it who uses all of it. How it is folded at first has a test of its own.
      await page.addInitScript((all) => {
        // What is no page of ours, such as one that failed, has no such thing.
        if (location.protocol === 'http:') localStorage.setItem('cutup folds', JSON.stringify(all));
      }, FOLDS);
      await page.goto('/');
      await page.waitForFunction(() => 'cutup' in window);
      await use(wrong);
      expect(wrong).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Saves it in the shape that is on show, by the button at the top and the one of what that opens. */
export async function save(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Export video' }).click();
  await page.getByRole('button', { name: 'Export 1 video' }).click();
}

/** Opens clips by name, or pictures as the text of an SVG, and gives the ids they are known by. */
export async function open(page: Page, ...names: string[]): Promise<string[]> {
  const files = names.map((name) => {
    const drawn = name.startsWith('<svg');
    const bytes = drawn
      ? Buffer.from(name)
      : readFileSync(name.endsWith('.ttf') ? `smoke/fonts/${name}` : `smoke/clips/${name}`);
    const ending = drawn ? 'svg' : (name.split('.').at(-1) as keyof typeof TYPES);
    return { name: drawn ? 'picture.svg' : name, type: TYPES[ending], text: bytes.toString('base64') };
  });
  return page.evaluate((files) => {
    const all = files.map(({ name, type, text }) => {
      const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
      return new File([bytes], name, { type });
    });
    return window.cutup.open(all);
  }, files);
}

export const svg = (inside: string, size = 'width="320" height="180"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 320 180">${inside}</svg>`;
/** Two pictures that have nothing in common, neither of them the same any way round. */
export const LEAVES = svg(
  '<rect width="320" height="180" fill="#174"/><circle cx="70" cy="50" r="40" fill="#fe4"/><path d="M160 180L320 60v120z" fill="#9f6"/>',
);
export const BRICKS = svg(
  '<rect width="320" height="180" fill="#c52"/><rect x="20" y="110" width="90" height="50" fill="#12c"/><circle cx="240" cy="40" r="25" fill="#fff"/>',
);

export const PLACE = { x: 0.5, y: 0.5, size: 1, turn: 0 };
export const item = (id: string, at: number, lasts: number, what: What, more: Partial<Item> = {}): Item => ({
  ...{ id, at, lasts, what, place: PLACE, opacity: 1, volume: 1, effects: [] },
  ...more,
});
export const video = (media: string, from = 0, speed = 100): What => ({ kind: 'video', media, from, speed });

/** Goes on with these items, each list a layer of pictures, with the files that are open. */
export function lay(page: Page, ...layers: (readonly Item[])[]): Promise<readonly string[]> {
  return page.evaluate((layers) => {
    const { media } = window.cutup.project();
    const all = layers.map((items, i) => ({ id: `n${900 + i}`, kind: 'picture', items }));
    return window.cutup.load({ version: 1, frame: 'wide', made: 999, media, layers: all });
  }, layers);
}
export const project = (page: Page): Promise<Project> => page.evaluate(() => window.cutup.project());
export const mediaOf = async (page: Page): Promise<readonly Media[]> => (await project(page)).media;
/** Holds back a part of the page's code that comes only when it is wanted, as a slow line does, until what this gives is called. */
export async function late(page: Page, name: string): Promise<() => void> {
  let come = () => {};
  const waits = new Promise<void>((done) => (come = done));
  await page.route(new RegExp(`assets/${name}-.*\\.js`), async (route) => {
    await waits;
    await route.continue();
  });
  return come;
}
export const go = (page: Page, frame: number) => page.evaluate((frame) => window.cutup.go(frame), frame);

export const shown = (item: string, what: What, more: Partial<Shown> = {}): Shown => ({
  ...{ item, what, seconds: 0, clock: 0, place: PLACE, opacity: 1, effects: [] },
  ...more,
});
export interface Drawn {
  readonly width: number;
  readonly height: number;
  readonly data: Buffer;
}
/** What is drawn for each of these, whatever the project is. */
export async function see(page: Page, ...all: (readonly Seen[])[]): Promise<Drawn[]> {
  const got = await page.evaluate(async (all) => {
    const out: { width: number; height: number; text: string }[] = [];
    for (const seen of all) {
      const { data, width, height } = await window.cutup.stage.see(seen);
      let text = '';
      for (let i = 0; i < data.length; i += 30_000) text += String.fromCharCode(...data.subarray(i, i + 30_000));
      out.push({ width, height, text: btoa(text) });
    }
    return out;
  }, all as Seen[][]);
  return got.map(({ width, height, text }) => ({ width, height, data: Buffer.from(text, 'base64') }));
}
/** What the preview shows at a frame of the project. */
export async function preview(page: Page, frame: number): Promise<Drawn> {
  const { width, height, text } = await page.evaluate(async (frame) => {
    await window.cutup.go(frame);
    const { data, width, height } = await window.cutup.pixels();
    let text = '';
    for (let i = 0; i < data.length; i += 30_000) text += String.fromCharCode(...data.subarray(i, i + 30_000));
    return { width, height, text: btoa(text) };
  }, frame);
  return { width, height, data: Buffer.from(text, 'base64') };
}
export const colourAt = ({ width, height, data }: Drawn, x: number, y: number) => {
  const from = (Math.floor(y * height) * width + Math.floor(x * width)) * 4;
  // No more than the three, as all after them is millions.
  return [...data.subarray(from, from + 3)];
};
/** The most that any part of any pixel differs by, and how much they differ by on the whole. */
export function apart(a: Drawn, b: Drawn): { most: number; mean: number } {
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  let [most, sum] = [0, 0];
  for (let i = 0; i < a.data.length; i++) {
    const by = Math.abs(a.data[i]! - b.data[i]!);
    most = Math.max(most, by);
    sum += by;
  }
  return { most, mean: sum / a.data.length };
}

/** Where a clip of 160 by 96 is, whole in a frame of 16 by 9. */
export const WHOLE = { x: 0.5 - 0.9375 / 2, y: 0, width: 0.9375, height: 1 };
/**
 * Which frame of its clip each of these places shows, as each says in eight bars along its top, light or dark, the least
 * first. It is by the lightest of them, as a clip on its way in or out is dark. With it, which frame of the video it was.
 */
export function numbers(page: Page, ...places: (typeof WHOLE)[]): Promise<{ frame: number; numbers: number[] }> {
  return page.evaluate(async (places) => {
    const { data, width, height, frame } = await window.cutup.pixels();
    const numbers = places.map((place) => {
      const y = Math.floor((place.y + place.height / 6) * height);
      const bars = Array.from({ length: 8 }, (_, i) => {
        const x = Math.floor((place.x + (place.width * (i + 0.5)) / 8) * width);
        return data[(y * width + x) * 4]!;
      });
      const light = Math.max(...bars) / 2;
      return bars.reduce((sum, bar, i) => sum + (bar > light ? 1 << i : 0), 0);
    });
    return { frame, numbers };
  }, places);
}
/** A sound of so many tenths of a second, each as loud as is said, from 0 to 9. */
export function talk(loud: string): { name: string; mimeType: string; buffer: Buffer<ArrayBuffer> } {
  const each = 4800;
  const bytes = Buffer.alloc(44 + loud.length * each * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(48000, 24);
  bytes.writeUInt32LE(96000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let i = 0; i < loud.length * each; i++)
    bytes.writeInt16LE(Math.round(Number(loud[Math.floor(i / each)]) * 3000 * Math.sin(i / 20)), 44 + i * 2);
  return { name: 'Talk.wav', mimeType: 'audio/wav', buffer: bytes };
}

/** The page of settings, whose rows can be asked for what they show also while it is not open. */
export const settings = (page: Page) => page.locator('#settings');
/** What a row there is chosen by, whose name the browser would not say while it is out of sight. */
export const chooser = (page: Page, name: string) => settings(page).locator('.row, label').filter({ hasText: new RegExp(`^${name}`) }).locator('select'); // prettier-ignore
/** Goes there by the button at the top, or by one that says `words`, does what is to be done, and comes back. */
export async function further(page: Page, work: (settings: Locator) => Promise<unknown>, words = 'More settings') {
  await page.getByRole('button', { name: words, exact: true }).click();
  await work(settings(page));
  await page.getByRole('button', { name: 'Back to editing' }).click();
}

/**
 * Has every player say that it has loaded before it has any picture to give, which Chrome does now and then for a moment, and
 * here for all of them and for longer. To ask for one until then is refused, in Chrome's own words.
 */
export const lateFirst = (page: Page) =>
  page.evaluate(() => {
    const Real = window.VideoFrame;
    const there = new WeakSet<HTMLVideoElement>();
    const tell = HTMLVideoElement.prototype.requestVideoFrameCallback; // eslint-disable-line @typescript-eslint/unbound-method
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (told) {
      return tell.call(this, (...its) => {
        if (there.has(this)) return told(...its);
        setTimeout(() => {
          there.add(this);
          told(...its);
        }, 150);
      });
    };
    window.VideoFrame = new Proxy(Real, {
      construct: (_, [of, more]: [HTMLVideoElement, VideoFrameInit | undefined]) => {
        if (of instanceof HTMLVideoElement && !there.has(of))
          throw new DOMException("Failed to construct 'VideoFrame': Invalid source state", 'InvalidStateError');
        return new Real(of, more);
      },
    });
  });
