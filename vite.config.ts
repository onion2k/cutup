import { readFileSync } from 'node:fs';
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

/**
 * The page wants to know of each transition only what its comments say, and the worker that draws has the whole of it. Vite
 * makes the two apart, and only the page by this, so that no shader is downloaded twice.
 */
const HEAD = /^\/\/ (@|Name:|Author:|Alpha:)/;
const shaders = (name: string, keeps: (line: string) => boolean): Plugin => ({
  name,
  apply: 'build',
  enforce: 'pre',
  load(id) {
    const [path, query] = id.split('?');
    if (!path!.endsWith('.glsl') || query !== 'raw') return undefined;
    const lines = readFileSync(path!, 'utf8').split('\n').map((line) => line.trimStart()).filter(keeps); // prettier-ignore
    return `export default ${JSON.stringify(lines.join('\n'))}`;
  },
});
const headsOnly = shaders('heads-only', (line) => HEAD.test(line) || line.startsWith('uniform '));
/** What their authors wrote for whoever reads them is not downloaded. Their licence is in `licences.txt`. */
const withoutWords = shaders('without-words', (line) => line !== '' && (HEAD.test(line) || !line.startsWith('//')));

export default defineConfig({
  plugins: [headsOnly],
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  // There is one script and nothing to load before it.
  build: { modulePreload: { polyfill: false } },
  worker: { format: 'es', plugins: () => [withoutWords] },
  preview: { headers: liveHeaders() },
  // Those of the browser's own decoders are run by vitest.browser.config.ts.
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/**/*.browser.test.ts', 'node_modules/**'],
    testTimeout: 60_000,
  },
});
