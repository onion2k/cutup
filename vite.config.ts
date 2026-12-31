import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The headers that are sent with every page, so that the built site is tried under them. */
function liveHeaders(): Record<string, string> {
  const section = readFileSync('netlify.toml', 'utf8')
    .split('[[headers]]')
    .find((part) => part.includes('for = "/*"'));
  return Object.fromEntries(
    [...(section ?? '').matchAll(/^ +([A-Z][\w-]+) = "(.*)"$/gm)].map(([, name, value]) => [name!, value!]),
  );
}

/** Shaders without what is only for whoever reads them, which is a third of them. What `shaderFrom` reads is kept. */
const shaders: Plugin = {
  name: 'shaders',
  apply: 'build',
  transform(code, id) {
    if (!id.endsWith('.glsl?raw')) return undefined;
    const source = JSON.parse(/^export default (".*")/s.exec(code)![1]!) as string;
    const lines = source
      .split('\n')
      .map((line) =>
        /^uniform /.test(line) ? line : line.replace(/\/\/(?! (Name|Author|Alpha|Passes|Levels):|\s@).*/, ''),
      )
      .map((line) =>
        line
          .trim()
          .replace(
            / ?([-+*/=<>,;(){}?:]) ?/g,
            line.startsWith('//') || line.startsWith('uniform') || line.startsWith('#') ? '$&' : '$1',
          ),
      )
      .filter(Boolean);
    return { code: `export default ${JSON.stringify(lines.join('\n'))}`, map: null };
  },
};

/** A file as a script that has its bytes, squeezed, as text. `bytesOf` in `src/voices/bytes.ts` makes them bytes again. */
const bytes: Plugin = {
  name: 'bytes',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('?bytes')) return undefined;
    const text = deflateRawSync(readFileSync(id.slice(0, -'?bytes'.length)), { level: 9 }).toString('base64');
    return { code: `export default ${JSON.stringify(text)}`, map: null };
  },
};

/** What a voice reads its files by outside of a browser, which it never comes to here. */
const noFiles: Plugin = {
  name: 'no-files',
  apply: 'build',
  enforce: 'pre',
  resolveId: (id) => (id === 'node:fs' ? '\0no-files' : undefined),
  load: (id) => (id === '\0no-files' ? 'export {}' : undefined),
};

/** The model that hears words: 57 MB, too much to keep with the code, at one commit of where it is given out. */
const MODEL = {
  path: 'models/ggml-base.en-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en-q5_1.bin',
  size: 59_721_011,
  sha256: '4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f',
  part: 4_000_000,
};
const isModel = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex') === MODEL.sha256;

/** Has the model where it is looked for, fetched if it never was. It is by curl, which goes by the proxies there are. */
async function modelHere(): Promise<void> {
  if (existsSync(MODEL.path)) {
    if (isModel(MODEL.path)) return;
    throw new Error(`${MODEL.path} is not the model that it ought to be. Delete it, and it is fetched again.`);
  }
  // To another name first, so that one cut short is never taken for it, whoever else is at it.
  const coming = `${MODEL.path}.${process.pid}`;
  mkdirSync('models', { recursive: true });
  console.log(`Fetching the model that hears words, ${Math.round(MODEL.size / 1e6)} MB, once.`);
  try {
    await promisify(execFile)('curl', ['-sSfL', '--retry', '3', '-o', coming, MODEL.url]);
    if (!isModel(coming)) throw new Error('what came is not what was asked for');
    renameSync(coming, MODEL.path);
  } catch (error) {
    throw new Error(`The model that hears words could not be fetched from ${MODEL.url}: ${String(error)}`);
  } finally {
    rmSync(coming, { force: true });
  }
}
let modelIsHere: Promise<void> | undefined;

/**
 * That model as scripts of 4 MB, as the page may open no connection to fetch it by, and as one script of all of it would take
 * a browser, and the build, more than there is room for. It is not squeezed, as that would save a tenth and take long.
 */
const model: Plugin = {
  name: 'model',
  enforce: 'pre',
  // The last of its name is what the build calls the script.
  resolveId: (id) => (/^virtual:ears-model(\/ears-\d+)?$/.test(id) ? `\0${id}` : undefined),
  async load(id) {
    if (!id.startsWith('\0virtual:ears-model')) return undefined;
    await (modelIsHere ??= modelHere().catch((error: unknown) => {
      modelIsHere = undefined;
      throw error;
    }));
    const which = /\d+$/.exec(id);
    if (!which) {
      const parts = Array.from({ length: Math.ceil(MODEL.size / MODEL.part) }, (_, i) => {
        return `{ at: ${i * MODEL.part}, get: () => import('virtual:ears-model/ears-${i}') }`;
      });
      return { code: `export const size = ${MODEL.size};\nexport const parts = [${parts.join(', ')}];`, map: null };
    }
    const bytes = Buffer.alloc(MODEL.part);
    const file = openSync(MODEL.path, 'r');
    const length = readSync(file, bytes, 0, MODEL.part, Number(which[0]) * MODEL.part);
    closeSync(file);
    return { code: `export default '${bytes.toString('base64', 0, length)}'`, map: null };
  },
};

export default defineConfig({
  plugins: [shaders, bytes, noFiles, model],
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  // There is one script and nothing to load before it.
  build: { modulePreload: { polyfill: false }, chunkSizeWarningLimit: 5400 }, // A part of what hears words is one, fetched as it is wanted.
  worker: { format: 'es', plugins: () => [bytes, noFiles, model] },
  preview: { headers: liveHeaders() },
  // Those of the browser's own decoders are run by vitest.browser.config.ts.
  test: {
    include: ['test/**/*.test.ts'],
    exclude: [
      ...['test/**/*.browser.test.ts', 'node_modules/**'],
      // Those that take a minute are for the full check alone.
      ...(process.env.SLOW ? [] : ['test/**/*.slow.test.ts']),
    ],
    testTimeout: 60_000,
  },
});
