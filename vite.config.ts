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

export default defineConfig({
  plugins: [shaders],
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  // There is one script and nothing to load before it.
  build: { modulePreload: { polyfill: false } },
  worker: { format: 'es' },
  preview: { headers: liveHeaders() },
  // Those of the browser's own decoders are run by vitest.browser.config.ts.
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/**/*.browser.test.ts', 'node_modules/**'],
    testTimeout: 60_000,
  },
});
