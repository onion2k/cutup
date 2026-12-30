import { defineConfig } from '@playwright/test';
import smoke from './playwright.config';

/** How fast it is, on the real graphics card, and so by itself: `npm run speed`. */
export default defineConfig(smoke, {
  testDir: 'speed',
  workers: 1,
  // Anything else that uses the graphics card meanwhile makes it slower. It has to be fast enough once.
  retries: 2,
  globalSetup: './speed/clips.ts',
  use: {
    // Large enough for the frame to be drawn whole, at 1920 by 1080.
    viewport: { width: 2600, height: 1700 },
    channel: 'chromium',
    launchOptions: {
      args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
    },
  },
});
