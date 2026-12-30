/** The speaker on a real sound context: how the picture is told to keep in step with what is playing. */
import { expect, it } from 'vitest';
import { createSpeaker } from '../../src/clipkit/speaker';
import { MOMENTS } from '../../src/clipkit/stereo';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const quiet = { left: new Float32Array(MOMENTS * 4), right: new Float32Array(MOMENTS * 4) };

it('has the picture go with the sound, sends the sound to a picture far off, and says nothing when it is stopped', async () => {
  const speaker = createSpeaker();
  speaker.wake();
  speaker.play(quiet, 1, true);
  // A browser can take a good while to begin the first sound there is, and none of it has been heard until then.
  for (let tries = 0; tries < 300 && speaker.step(1) < 0.005; tries++) await wait(10);
  const start = performance.now();
  let picture = 1.1;
  for (let i = 0; i < 40; i++) picture += speaker.step(picture);
  // It has come to where the sound is, some way after the second it was begun at.
  expect(picture).toBeGreaterThan(1.02);
  expect(picture).toBeLessThan(1.5);
  await wait(300);
  const passed = (performance.now() - start) / 1000;
  for (let i = 0; i < 40; i++) {
    const step = speaker.step(picture);
    expect(step).toBeGreaterThanOrEqual(0);
    picture += step;
  }
  expect(Math.abs(picture - 1.1 - passed)).toBeLessThan(0.15);

  // The picture has been put ahead: the sound comes to it, and it is not moved.
  expect(speaker.step(3)).toBe(0);
  expect(Math.abs(speaker.step(3))).toBeLessThan(0.02);
  // And goes on from there.
  await wait(250);
  expect(speaker.step(3)).toBeGreaterThan(0.12);

  speaker.doubt();
  expect(speaker.step(0)).toBe(0);
  speaker.stop();
  await wait(150);
  expect(speaker.step(2)).toBe(0);
});
