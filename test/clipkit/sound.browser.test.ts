/**
 * Sound by the browser's own decoder and encoder. heard.mp4 has a tone of 1000 Hz for 20 ms at each half second from the
 * first on, and heard.mov one of 3000.
 */
import { describe, expect, it } from 'vitest';
import { writeMp4 } from '../../src/clipkit/mp4';
import { canEncode, decodedSound, reelOf, soundTrack } from '../../src/clipkit/sound';
import { momentsOf, MOMENTS, type Stereo } from '../../src/clipkit/stereo';
import { clip } from './clip';

/** Where each tone begins, in seconds, and how high it is. */
function tonesIn(side: Float32Array, from = 0) {
  const tones: { at: number; hertz: number }[] = [];
  for (let i = 0; i < side.length; i++) {
    if (Math.abs(side[i]!) < 0.15) continue;
    let ups = 0;
    for (let k = i + 48; k < i + 48 + 720; k++) if (side[k - 1]! < 0 && side[k]! >= 0) ups++;
    tones.push({ at: (from + i) / MOMENTS, hertz: Math.round(ups / 0.015 / 500) * 500 });
    i += MOMENTS / 10;
  }
  return tones;
}
const reel = async (file: File) => {
  const found = await reelOf(file);
  if (!found || found === 'none') throw new Error('It has no sound.');
  return found;
};

describe('the sound of a clip', () => {
  it.each([
    ['heard.mp4', 1000],
    ['heard.mov', 3000],
  ])('is found where it is in the file: %s', async (name, hertz) => {
    const file = await clip(name);
    const { left, from } = await decodedSound(file, await reel(file), 0, 1.4);
    const tones = tonesIn(left, from).slice(0, 2);
    expect(tones.map((one) => one.hertz)).toEqual([hertz, hertz]);
    tones.forEach(({ at }, i) => expect(Math.abs(at - 0.5 * (i + 1))).toBeLessThan(0.003));
  });

  it('is the same decoded in part as in whole', async () => {
    const file = await clip('heard.mp4');
    const its = await reel(file);
    const whole = await decodedSound(file, its, 0, 60);
    const part = await decodedSound(file, its, 0.9, 1.2);
    expect(part.from).toBeGreaterThan(0);
    expect(part.from).toBeLessThanOrEqual(momentsOf(0.9));
    expect(part.ends).toBe(Infinity);
    let worst = 0;
    for (let i = momentsOf(0.9); i < momentsOf(1.2); i++)
      worst = Math.max(worst, Math.abs(part.left[i - part.from]! - whole.left[i - whole.from]!));
    expect(worst).toBeLessThan(0.001);
  });

  it('is none where there is none, and not known where the file is not', async () => {
    expect(await reelOf(await clip('sixty.mov'))).toBe('none');
    expect(await reelOf(await clip('heard.webm'))).toBeUndefined();
  });
});

describe('sound that is written', () => {
  const at = [0.1, 0.75, 1.5];
  const mix: Stereo = { left: new Float32Array(MOMENTS * 2), right: new Float32Array(MOMENTS * 2) };
  for (const start of at)
    for (let i = 0; i < 960; i++) mix.left[momentsOf(start) + i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / MOMENTS);

  it('is heard from the file when it was in the mix, on its own side and as loud', async () => {
    expect(await canEncode()).toBe(true);
    const sound = (await soundTrack(mix, () => false))!;
    const samples = Array.from({ length: 60 }, (_, i) => ({ data: new Uint8Array(9), key: i % 30 === 0 }));
    const description = Uint8Array.from([1, 100, 0, 40, 255, 225]);
    const bytes = writeMp4({ width: 64, height: 48, rate: 30, samples, description, sound });
    const file = new File([bytes.slice()], 'made.mp4');
    const { left, right, from } = await decodedSound(file, await reel(file), 0, 2);
    const tones = tonesIn(left, from);
    expect(tones.map(({ hertz }) => hertz)).toEqual([1000, 1000, 1000]);
    tones.forEach((one, i) => expect(Math.abs(one.at - at[i]!)).toBeLessThan(0.002));
    expect(left.reduce((most, one) => Math.max(most, Math.abs(one)), 0)).toBeCloseTo(0.5, 1);
    expect(right.reduce((most, one) => Math.max(most, Math.abs(one)), 0)).toBeLessThan(0.02);
  });

  it('is left off when it is called off', async () => {
    expect(await soundTrack(mix, () => true)).toBeUndefined();
  });
});
