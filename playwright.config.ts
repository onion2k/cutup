import { defineConfig } from '@playwright/test';

/** The built page, headless, in a real browser. See smoke/. Another worktree at the same work needs another port. */
const PORT = Number(process.env.SMOKE_PORT ?? 5257);

export default defineConfig({
  testDir: 'smoke',
  outputDir: 'test-results',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Small, as WebGL is done here in software, there being no graphics card.
    viewport: { width: 420, height: 560 },
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
