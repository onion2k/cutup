/**
 * How loud all of a video is to whoever hears it, and the same video as loud as every other, or one would be turned up for and
 * the next turned down. It is measured as broadcasters and the sites that play videos do, by ITU-R BS.1770: what the ear
 * hears less of counts for less, and what is nearly silent counts for nothing.
 */
import { MOMENTS, type Stereo } from './mix';

/** What most sites that play videos turn them to, in LUFS. */
export const LOUD = -14;
/** The highest a moment may be. What a player makes between two of them, and what the encoder adds, goes a little over it. */
export const CEILING = 0.84;
/** The most that one is turned up, in decibels, as what is all but silent is meant to be, or is only noise. */
const MOST_UP = 20;

/** How much is measured at once, a tenth of a second, and how many of those are one stretch. */
const HOP = MOMENTS / 10;
const STRETCH = 4;
/** Quieter than this is silence, in LUFS, and so is what is so far below the rest. */
const SILENT = -70;
const BELOW = -10;

/** For the loud peaks alone it is turned down, by steps of a thousandth of a second. */
const STEP = MOMENTS / 1000;
const factor = (decibels: number) => 10 ** (decibels / 20);
/** How fast it goes down before a peak, and comes back after it, for each step. */
const [DOWN, BACK] = [factor(-1), factor(0.06)];
/** How often it is measured again, as turning down the peaks takes some of the loudness, and how near is near enough. */
const ROUNDS = 4;
const NEAR = 0.1;

/** The two filters of the standard at 48,000 to a second: one for the head, one that takes what is too low to hear. */
const FILTERS = [
  [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
  [1, -2, 1, -1.99004745483398, 0.99007225036621],
] as const;

/** How much is turned to at each step, going evenly from one to the next. */
type Gains = (moment: number) => number;

/** How loud it is in LUFS, or nothing where all of it is silent, or there is too little of it to tell. */
export function* loudnessOf({ left, right }: Stereo, gains: Gains = () => 1): Generator<undefined, number | undefined> {
  const hops = Math.floor(left.length / HOP);
  const powers = new Float64Array(hops);
  for (const side of [left, right]) {
    const [[a0, a1, a2, a3, a4], [b0, b1, b2, b3, b4]] = FILTERS;
    let [p1, p2, q1, q2] = [0, 0, 0, 0];
    for (let hop = 0; hop < hops; hop++) {
      let sum = 0;
      for (let i = hop * HOP; i < (hop + 1) * HOP; i++) {
        const x = side[i]! * gains(i);
        const p = x - a3 * p1 - a4 * p2;
        const y = a0 * p + a1 * p1 + a2 * p2;
        [p2, p1] = [p1, p];
        const q = y - b3 * q1 - b4 * q2;
        const z = b0 * q + b1 * q1 + b2 * q2;
        [q2, q1] = [q1, q];
        sum += z * z;
      }
      powers[hop]! += sum / HOP;
      if (hop % 100 === 99) yield;
    }
  }
  const stretches: number[] = [];
  for (let i = 0; i + STRETCH <= hops; i++) {
    let sum = 0;
    for (let k = 0; k < STRETCH; k++) sum += powers[i + k]!;
    stretches.push(sum / STRETCH);
  }
  const lufs = (power: number) => -0.691 + 10 * Math.log10(power);
  const mean = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
  const heard = stretches.filter((power) => lufs(power) > SILENT);
  if (!heard.length) return undefined;
  const gate = lufs(mean(heard)) + BELOW;
  return lufs(mean(heard.filter((power) => lufs(power) > gate)));
}

/** So much louder all through, and down again for the peaks alone, a moment before each. */
function gainsFor(peaks: Float32Array, up: number): Gains {
  // From one step to the next it is never over what either has room for.
  const at = new Float32Array(peaks.length + 1).fill(up);
  peaks.forEach((peak, i) => {
    const room = Math.min(up, CEILING / peak);
    at[i] = Math.min(at[i]!, room);
    at[i + 1] = room;
  });
  for (let i = 1; i < at.length; i++) at[i] = Math.min(at[i]!, at[i - 1]! * BACK);
  for (let i = at.length - 2; i >= 0; i--) at[i] = Math.min(at[i]!, at[i + 1]! / DOWN);
  return (moment) => {
    const step = Math.floor(moment / STEP);
    return at[step]! + (at[step + 1]! - at[step]!) * (moment / STEP - step);
  };
}

/** Makes a mix as loud as every other, in its place. One that is silent stays so. It gives nothing until it is done, as `mixing` does. */
export function* evening(mix: Stereo): Generator<undefined, void> {
  const { left, right } = mix;
  const was = yield* loudnessOf(mix);
  if (was === undefined) return;
  const peaks = new Float32Array(Math.ceil(left.length / STEP));
  for (let i = 0; i < left.length; i++) {
    const step = Math.floor(i / STEP);
    peaks[step] = Math.max(peaks[step]!, Math.abs(left[i]!), Math.abs(right[i]!));
  }
  let up = Math.min(MOST_UP, LOUD - was);
  let gains = gainsFor(peaks, factor(up));
  for (let round = 1; round < ROUNDS && up < MOST_UP; round++) {
    const off = LOUD - ((yield* loudnessOf(mix, gains)) ?? LOUD);
    if (Math.abs(off) < NEAR) break;
    up = Math.min(MOST_UP, up + off);
    gains = gainsFor(peaks, factor(up));
  }
  for (const side of new Set([left, right]))
    for (let i = 0; i < side.length; i++) {
      side[i]! *= gains(i);
      if (i % (10 * MOMENTS) === 0) yield;
    }
}
