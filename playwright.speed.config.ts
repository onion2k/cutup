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
    // Large enough for the frame to be drawn whole, at 1920 by 1080, beside two sides that are wider in a wider window.
    viewport: { width: 3000, height: 1900 },
    channel: 'chromium',
    // As somebody has it who has asked for nothing, with all that moves.
    contextOptions: { reducedMotion: 'no-preference' },
    launchOptions: {
      args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
    },
  },
});
