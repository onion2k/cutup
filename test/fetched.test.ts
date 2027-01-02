/** A model that the browser brings: whole, or not at all, and once. */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetched, Unfetched } from '../src/voices/fetched';
import { MODELS } from '../src/voices/models';

const GOOD = new Uint8Array(1000).map((_, i) => i % 251);
const { url } = MODELS.wren;
/** What was asked of the network, and what the browser keeps. */
let asked: (readonly [unknown, RequestInit | undefined])[];
let kept: Map<string, Uint8Array<ArrayBuffer>>;
let gives: () => Response | Promise<Response>;
const shelf = {
  keys: () => Promise.resolve([...kept.keys()].map((url) => ({ url }))),
  delete: (url: string) => Promise.resolve(kept.delete(url)),
  match: (url: string) => Promise.resolve(kept.has(url) ? new Response(kept.get(url)) : undefined),
  put: async (url: string, it: Response) => void kept.set(url, new Uint8Array(await it.arrayBuffer())),
};

beforeEach(() => {
  asked = [];
  kept = new Map();
  gives = () => new Response(GOOD);
  const row = MODELS.wren as { size: number; sha256: string };
  vi.spyOn(row, 'size', 'get').mockReturnValue(GOOD.length);
  vi.spyOn(row, 'sha256', 'get').mockReturnValue(createHash('sha256').update(GOOD).digest('hex'));
  vi.stubGlobal('fetch', (to: unknown, how?: RequestInit) => {
    asked.push([to, how]);
    return Promise.resolve().then(gives);
  });
  vi.stubGlobal('caches', { open: () => Promise.resolve(shelf) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('is fetched once, says how much has come, and tells nobody who asks', async () => {
  const progress: number[] = [];
  expect(await fetched('wren', (part) => progress.push(part))).toEqual(GOOD);
  expect([progress[0], progress.at(-1)]).toEqual([0, 1]);
  expect(asked).toEqual([[url, { credentials: 'omit', referrerPolicy: 'no-referrer' }]]);
  expect(await fetched('wren')).toEqual(GOOD);
  expect(asked).toHaveLength(1);
});
it.each([
  ['is cut short', () => new Response(GOOD.slice(0, 900))],
  ['is longer', () => new Response(new Uint8Array(1001))],
  ['is another', () => new Response(new Uint8Array(1000))],
  ['is refused', () => new Response('no', { status: 404 })],
  ['does not come', () => Promise.reject(new TypeError('Failed to fetch'))],
])('is not taken where it %s, nor kept, and comes the next time', async (_, bad) => {
  gives = bad;
  await expect(fetched('wren')).rejects.toBeInstanceOf(Unfetched);
  expect(kept.size).toBe(0);
  gives = () => new Response(GOOD);
  expect(await fetched('wren')).toEqual(GOOD);
});
it('is fetched again where what is kept is damaged, and lets go of one that nothing asks for any more', async () => {
  kept.set(url, new Uint8Array(1000)).set('https://huggingface.co/old', GOOD);
  expect(await fetched('wren')).toEqual(GOOD);
  expect([...kept]).toEqual([[url, GOOD]]);
});
it('comes in a browser that keeps nothing, or has no room', async () => {
  vi.stubGlobal('caches', {
    open: () => Promise.resolve({ ...shelf, put: () => Promise.reject(new Error('no room')) }),
  });
  expect(await fetched('wren')).toEqual(GOOD);
  vi.stubGlobal('caches', undefined);
  expect(await fetched('wren')).toEqual(GOOD);
});
