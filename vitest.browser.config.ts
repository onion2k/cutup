import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/** What needs the browser's own decoders and its sound, in Chromium with no window. */
export default defineConfig({
  test: {
    include: ['test/clipkit/**/*.browser.test.ts'],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      // A test may start sound with no press before it.
      provider: playwright({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } }),
      instances: [{ browser: 'chromium' }],
    },
  },
});
