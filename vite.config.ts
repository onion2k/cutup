import { readFileSync } from 'node:fs';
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

export default defineConfig({
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  // clipkit is taken in from the folder beside this one, until it has a release of its own.
  server: { fs: { allow: ['.', '../clipkit'] } },
  worker: { format: 'es' },
  preview: { headers: liveHeaders() },
  test: { include: ['test/**/*.test.ts'], testTimeout: 60_000 },
});
