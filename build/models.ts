/**
 * The models on this computer, for the tests, which would otherwise ask Hugging Face for 265 MB each time. Each is fetched into
 * `models/` once. The page has nothing to do with these: it fetches its own, by `src/voices/fetched.ts`.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { extname } from 'node:path';
import { promisify } from 'node:util';
import { MODELS, type ModelId } from '../src/voices/models';

/** Has one where it is looked for. It is by curl, which goes by the proxies there are. */
async function bring(id: ModelId): Promise<string> {
  const { url, size, sha256 } = MODELS[id];
  const path = `models/${id}${extname(url)}`;
  const isIt = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex') === sha256;
  if (existsSync(path)) {
    if (isIt(path)) return path;
    throw new Error(`${path} is not the model that it ought to be. Delete it, and it is fetched again.`);
  }
  // To another name first, so that one cut short is never taken for it, whoever else is at it.
  const coming = `${path}.${process.pid}`;
  mkdirSync('models', { recursive: true });
  console.log(`Fetching the model ${id}, ${Math.round(size / 1e6)} MB, once.`);
  try {
    await promisify(execFile)('curl', ['-sSfL', '--retry', '5', '-o', coming, url]);
    if (!isIt(coming)) throw new Error('what came is not what was asked for');
    renameSync(coming, path);
    return path;
  } catch (error) {
    throw new Error(`The model ${id} could not be fetched from ${url}: ${String(error)}`);
  } finally {
    rmSync(coming, { force: true });
  }
}
/** One after another, as whoever gives them out turns away many at once. One that failed is tried again when it is next wanted. */
const here = new Map<ModelId, Promise<string>>();
let last: Promise<unknown> = Promise.resolve();
export function modelHere(id: ModelId): Promise<string> {
  const is = here.get(id) ?? last.then(() => bring(id));
  here.set(id, is);
  last = is.catch(() => here.delete(id));
  return is;
}
/** Which one is asked for at an address, if any is. */
export const modelAt = (url: string): ModelId | undefined =>
  (Object.keys(MODELS) as ModelId[]).find((id) => MODELS[id].url === url);
