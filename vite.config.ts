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
const headsOnly: Plugin = {
  name: 'heads-only',
  apply: 'build',
  enforce: 'pre',
  load(id) {
    const [path, query] = id.split('?');
    if (!path!.endsWith('.glsl') || query !== 'raw') return undefined;
    const lines = readFileSync(path!, 'utf8').split('\n').filter((line) => /^\/\/ (@|Name:|Author:|Alpha:)|^uniform /.test(line)); // prettier-ignore
    return `export default ${JSON.stringify(lines.join('\n'))}`;
  },
};

export default defineConfig({
  plugins: [headsOnly],
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  worker: { format: 'es' },
  preview: { headers: liveHeaders() },
  // Those of the browser's own decoders are run by vitest.browser.config.ts.
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/**/*.browser.test.ts', 'node_modules/**'],
    testTimeout: 60_000,
  },
});
