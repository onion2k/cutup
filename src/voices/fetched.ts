/**
 * Brings a model from where it is given out, the first time it is wanted, and keeps it in the browser for every time after. It is
 * all that the page ever asks of anyone but its own server, by what `netlify.toml` allows, and it sends nothing with it, not
 * even which page asks.
 */
import { MODELS, type ModelId } from './models';

/** Where the browser keeps them, apart from the projects. */
const KEPT = 'cutup models';
/** It did not come, as where there is no connection, which is no fault of what was to be done with it. */
export class Unfetched extends Error {}

async function isWhole(bytes: Uint8Array<ArrayBuffer>, sha256: string): Promise<boolean> {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(sum, (one) => one.toString(16).padStart(2, '0')).join('') === sha256;
}

/** What is kept, without what no voice asks for any more. Some browsers keep nothing, and then it is fetched each time. */
async function shelf(): Promise<Cache | undefined> {
  try {
    const its = await globalThis.caches.open(KEPT);
    const known = new Set(Object.values(MODELS).map(({ url }) => url));
    for (const { url } of await its.keys()) if (!known.has(url)) await its.delete(url);
    return its;
  } catch {
    return undefined;
  }
}

async function come(url: string, size: number, progress: (part: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const answer = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!answer.ok || !answer.body) throw new Error(`It answered ${answer.status}.`);
  const bytes = new Uint8Array(size);
  const reader = answer.body.getReader();
  let [got, told] = [0, 0];
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    if (got + next.value.length > size) throw new Error('It is longer than it ought to be.');
    bytes.set(next.value, got);
    got += next.value.length;
    // Once for each hundredth, as it comes in thousands of pieces.
    const part = Math.floor((got / size) * 100) / 100;
    if (part > told) progress((told = part));
  }
  return bytes;
}

/** All the bytes of one, saying how much of it there is, from 0 to 1. */
export async function fetched(
  id: ModelId,
  progress: (part: number) => void = () => {},
): Promise<Uint8Array<ArrayBuffer>> {
  const { url, size, sha256 } = MODELS[id];
  progress(0);
  const kept = await shelf();
  const had = await kept?.match(url).catch(() => undefined);
  if (had) {
    const bytes = new Uint8Array(await had.arrayBuffer());
    if (await isWhole(bytes, sha256)) {
      progress(1);
      return bytes;
    }
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await come(url, size, progress);
  } catch (error) {
    throw new Unfetched(`The model ${id} could not be fetched: ${String(error)}`);
  }
  if (!(await isWhole(bytes, sha256))) throw new Unfetched(`The model ${id} is not the one that it ought to be.`);
  // Where there is no room for it, it is fetched again the next time.
  await kept?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}
