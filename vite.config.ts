import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { maker, makerAt } from './build/maker';
import { squeezed } from './build/squeeze';

/** The headers that are sent with every page, so that the built site is tried under them. */
function liveHeaders(): Record<string, string> {
  const section = readFileSync('netlify.toml', 'utf8')
    .split('[[headers]]')
    .find((part) => part.includes('for = "/*"'));
  return Object.fromEntries(
    [...(section ?? '').matchAll(/^ +([A-Z][\w-]+) = "(.*)"$/gm)].map(([, name, value]) => [name!, value!]),
  );
}

/**
 * The same, but where this computer has what makes sounds: there the page may ask the server that it came from, which is on the
 * same computer, beside where the models are. What the user hands over goes nowhere else either way.
 */
function servedHeaders(): Record<string, string> {
  const all = liveHeaders();
  const [policy, may] = ['Content-Security-Policy', 'connect-src https:'];
  if (!makerAt()) return all;
  if (!all[policy]?.includes(may)) throw new Error('The page may ask its own server already, or is said to otherwise.');
  return { ...all, [policy]: all[policy].replace(may, "connect-src 'self' https:") };
}

/** Shaders as `build/squeeze.ts` writes them, which is at half their length. */
const shaders: Plugin = {
  name: 'shaders',
  apply: 'build',
  transform(code, id) {
    if (!id.endsWith('.glsl?raw')) return undefined;
    const source = JSON.parse(/^export default (".*")/s.exec(code)![1]!) as string;
    return { code: `export default ${JSON.stringify(squeezed(source))}`, map: null };
  },
};

const scriptOf = (path: string) =>
  `export default '${deflateRawSync(readFileSync(path), { level: 9 }).toString('base64')}'`;
/** A file as a script that has its bytes, squeezed, as text. `bytesOf` in `src/voices/bytes.ts` makes them bytes again. */
const bytes: Plugin = {
  name: 'bytes',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('?bytes')) return undefined;
    return { code: scriptOf(id.slice(0, -'?bytes'.length)), map: null };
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

/** The ways that Phonon and ONNX Runtime have to their own engines, which the build would follow, and have 20 MB that nothing asks for: they are handed over. */
const WAYS: Readonly<Record<string, string>> = {
  '/phonon-tts/wasm/phonon_tts.js': "new URL('phonon_tts_bg.wasm', import.meta.url)",
  '/ort.wasm.bundle.min.mjs': 'new URL("ort-wasm-simd-threaded.wasm",import.meta.url).href',
};
const handed: Plugin = {
  name: 'handed',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    const way = Object.entries(WAYS).find(([path]) => id.includes(path))?.[1];
    if (!way) return undefined;
    const less = code.replaceAll(way, 'undefined');
    if (less === code) throw new Error(`${id} asks for its engine in another way than it did.`);
    return { code: less, map: null };
  },
};

export default defineConfig({
  plugins: [shaders, bytes, noFiles, handed, maker()],
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  // There is one script and nothing to load before it.
  // It makes 13 KB less of the scripts, squeezed, than what Vite has for it.
  build: {
    minify: 'terser',
    terserOptions: { compress: { passes: 2 } },
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 8000,
  }, // The engine of Kokoro is one, fetched as it is wanted.
  worker: { format: 'es', plugins: () => [bytes, noFiles, handed] },
  preview: { headers: servedHeaders() },
  // Those of the browser's own decoders are run by vitest.browser.config.ts.
  test: {
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/models.ts'],
    exclude: [
      ...['test/**/*.browser.test.ts', 'node_modules/**'],
      // Those that take a minute are for the full check alone.
      ...(process.env.SLOW ? [] : ['test/**/*.slow.test.ts']),
    ],
    // Their engines are files that `bytes` makes scripts of, which it does of no package that is left to node.
    // The one that draws lines as a hand does leaves out the endings of its imports, which node does not take.
    server: { deps: { inline: ['phonon-tts', 'onnxruntime-web', 'roughjs'] } },
    testTimeout: 60_000,
  },
});
