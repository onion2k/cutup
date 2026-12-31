/** How the page asks what hears words: one stretch at a time, called off at once, and begun afresh after it failed. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHearing } from '../src/page/hearing';
import type { FromHearing, ToHearing } from '../src/page/hearing.worker';

/** A worker that does as the test says, and is asked what came of it. */
class Fake extends EventTarget {
  static all: Fake[] = [];
  asked: ToHearing[] = [];
  ended = false;
  constructor() {
    super();
    Fake.all.push(this);
  }
  postMessage(message: ToHearing) {
    this.asked.push(message);
  }
  terminate() {
    this.ended = true;
  }
  say(...all: FromHearing[]) {
    for (const data of all) this.dispatchEvent(new MessageEvent('message', { data }));
  }
}
beforeEach(() => {
  Fake.all = [];
  vi.stubGlobal('Worker', Fake);
});
afterEach(() => vi.unstubAllGlobals());

const turn = () => new Promise((resolve) => setTimeout(resolve));
const word = (says: string) => ({ says, from: 0, to: 1 });
/** Sounds of so many moments, and a list of which were asked for. */
function sounds(...sizes: number[]) {
  const asked: number[] = [];
  return { asked, all: sizes.map((size) => () => (asked.push(size), Promise.resolve(new Float32Array(size)))) };
}

it('asks for each sound as the one before is done, and says how far it is', async () => {
  const { asked, all } = sounds(1, 2);
  const told: [string, number][] = [];
  const hearing = createHearing();
  const heard = hearing.hear(all, new AbortController().signal, (what, part) => told.push([what, part]));
  await turn();
  const [worker] = Fake.all;
  expect([worker!.asked, asked]).toEqual([[{ type: 'open' }], []]);
  worker!.say({ type: 'fetching', part: 0.5 }, { type: 'open' });
  await turn();
  expect(asked).toEqual([1]);
  worker!.say({ type: 'heard', words: [word('one')] });
  await turn();
  expect(asked).toEqual([1, 2]);
  worker!.say({ type: 'heard', words: [] });
  expect(await heard).toEqual([[word('one')], []]);
  expect(told).toEqual([['fetching', 0.5], ['hearing', 0], ['hearing', 0.5], ['hearing', 1]]); // prettier-ignore

  // It stays open, and has nothing to fetch the next time.
  void hearing.hear(sounds(3).all, new AbortController().signal, () => {});
  await turn();
  expect([Fake.all.length, worker!.asked.at(-1)!.type, worker!.ended]).toEqual([1, 'hear', false]);
});
it('is called off at once, whatever it is at, and begins afresh', async () => {
  const hearing = createHearing();
  const off = new AbortController();
  const heard = hearing.hear(sounds(1).all, off.signal, () => {});
  await turn();
  Fake.all[0]!.say({ type: 'open' });
  await turn();
  off.abort();
  expect(await heard).toBeUndefined();
  expect(Fake.all[0]!.ended).toBe(true);
  void hearing.hear(sounds(1).all, new AbortController().signal, () => {});
  await turn();
  expect(Fake.all[1]!.asked).toEqual([{ type: 'open' }]);
});
it('is not begun where it was called off before, or there is nothing to hear', async () => {
  const hearing = createHearing();
  expect(await hearing.hear(sounds(1).all, AbortSignal.abort(), () => {})).toBeUndefined();
  expect(await hearing.hear([], new AbortController().signal, () => {})).toEqual([]);
  expect(Fake.all).toEqual([]);
});
it('keeps its worker where it is called off as a sound is waited for', async () => {
  const hearing = createHearing();
  const off = new AbortController();
  const heard = hearing.hear([() => new Promise(() => {})], off.signal, () => {});
  await turn();
  Fake.all[0]!.say({ type: 'open' });
  await turn();
  off.abort();
  expect(await heard).toBeUndefined();
  expect(Fake.all[0]!.ended).toBe(false);
  // Though that sound never came, the next is heard.
  void hearing.hear(sounds(3).all, new AbortController().signal, () => {});
  await turn();
  expect(Fake.all[0]!.asked).toHaveLength(2);
});
it('says so when it fails, and has another worker the next time', async () => {
  const hearing = createHearing();
  for (const [i, fail] of [
    (worker: Fake) => worker.dispatchEvent(new Event('error')),
    (worker: Fake) => worker.say({ type: 'failed' }),
  ].entries()) {
    const heard = hearing.hear(sounds(1).all, new AbortController().signal, () => {});
    const failed = expect(heard).rejects.toThrow('What hears the words could not be fetched.');
    await turn();
    fail(Fake.all[i]!);
    await failed;
    expect(Fake.all[i]!.ended).toBe(true);
  }
  const heard = hearing.hear(sounds(1).all, new AbortController().signal, () => {});
  const failed = expect(heard).rejects.toThrow('The words could not be heard.');
  await turn();
  Fake.all[2]!.say({ type: 'open' });
  await turn();
  Fake.all[2]!.say({ type: 'failed' });
  await failed;
  // A sound that cannot be had is no fault of the worker's.
  const other = hearing.hear([() => Promise.reject(new Error('No sound.'))], new AbortController().signal, () => {});
  const lacks = expect(other).rejects.toThrow('No sound.');
  await turn();
  Fake.all[3]!.say({ type: 'open' });
  await lacks;
  expect(Fake.all[3]!.ended).toBe(false);
});
it('hears one lot after another', async () => {
  const hearing = createHearing();
  const [first, second] = [sounds(1), sounds(2)];
  const one = hearing.hear(first.all, new AbortController().signal, () => {});
  const two = hearing.hear(second.all, new AbortController().signal, () => {});
  await turn();
  Fake.all[0]!.say({ type: 'open' });
  await turn();
  expect([first.asked, second.asked]).toEqual([[1], []]);
  Fake.all[0]!.say({ type: 'heard', words: [word('one')] });
  expect(await one).toEqual([[word('one')]]);
  await turn();
  Fake.all[0]!.say({ type: 'heard', words: [word('two')] });
  expect(await two).toEqual([[word('two')]]);
  expect(Fake.all).toHaveLength(1);
});
