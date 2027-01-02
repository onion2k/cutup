import { register } from 'node:module';
import { defineConfig } from '@playwright/test';

// The tests take in some of `src/core/`, and so rough.js, whose files name each other without their endings, which node does not find.
// By `register`, as older versions of node do not have `registerHooks`.
register(
  `data:text/javascript,${encodeURIComponent(`
    export const resolve = (name, context, next) => {
      const ours = name.startsWith('roughjs/') || (context.parentURL?.includes('/roughjs/') && name.startsWith('.'));
      return next(ours && !name.endsWith('.js') ? name + '.js' : name, context);
    };`)}`,
);

/** The built page, headless, in a real browser. See smoke/. Another worktree at the same work needs another port. */
const PORT = Number(process.env.SMOKE_PORT ?? 5257);

/** And the same page by a server beside which something makes sounds, or stands in for it. */
const MAKER = PORT + 1;

export default defineConfig({
  testDir: 'smoke',
  outputDir: 'test-results',
  fullyParallel: true,
  // Only for what is stuck, as each thing a test waits for has a limit of its own. The longest take 22 s on a quiet machine,
  // where WebGL and the encoder are software, and a busy one is no fault.
  timeout: 90_000,
  reporter: [['list']],
  // `smoke/run.mjs` has the second wait until the first is done.
  projects: [
    { name: 'page', testIgnore: 'play.spec.ts' },
    { name: 'timed', testMatch: 'play.spec.ts', fullyParallel: false, workers: 1 },
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Small, as WebGL is done here in software, there being no graphics card.
    viewport: { width: 420, height: 560 },
    screenshot: 'only-on-failure',
    // What an edit moved is to be where it goes at once, for a test to take hold of it there. `alive.spec.ts` has what moves.
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  // Neither is to find the model that whoever runs this may have.
  webServer: [
    { port: PORT, sounds: 'none' },
    { port: MAKER, sounds: 'smoke/maker.mjs' },
  ].map(({ port, sounds }) => ({
    command: `npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    env: { CUTUP_SOUNDS: sounds },
    reuseExistingServer: false,
  })),
});
