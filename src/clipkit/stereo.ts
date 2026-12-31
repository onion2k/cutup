/**
 * Sound as left and right, at one rate: whatever a file holds is made into this before it is mixed, played or encoded.
 * All of it is counted in moments, of which there are 48,000 to a second.
 */

export const MOMENTS = 48000;
export const momentsOf = (seconds: number): number => Math.round(seconds * MOMENTS);

export interface Stereo {
  readonly left: Float32Array<ArrayBuffer>;
  readonly right: Float32Array<ArrayBuffer>;
}

/** Part of the sound of a file. */
export interface Sound extends Stereo {
  /** Which moment of the file it begins at. */
  readonly from: number;
  /** Where the sound of the file ends, which may be past what there is of it here. */
  readonly ends: number;
}

/** As left and right, from however many there are: one, two, or the six of a film, whose fourth is only for a low rumble. */
export function asStereo(channels: readonly Float32Array<ArrayBuffer>[]): Stereo {
  const [left, right = left, middle, , leftBehind, rightBehind] = channels;
  if (!left) return { left: new Float32Array(0), right: new Float32Array(0) };
  if (channels.length < 6) return { left, right: right! };
  const with_ = (side: Float32Array, behind: Float32Array) =>
    side.map((value, i) => value + Math.SQRT1_2 * (middle![i]! + behind[i]!));
  return { left: with_(left, leftBehind!), right: with_(right!, rightBehind!) };
}

/** How many of the moments on each side one is worked out from. */
const REACH = 16;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * Sound of another rate at 48,000 to a second: what the file has from its moment `begins`, at its own rate, as what there
 * is from the moment `from`. By a smooth sum of those about each, as drawing lines between them would dull it.
 */
export function resampled(side: Float32Array<ArrayBuffer>, rate: number, begins: number, from: number, length: number) {
  if (rate === MOMENTS && begins === from && side.length === length) return side;
  const out = new Float32Array(length);
  const by = gcd(rate, MOMENTS);
  const [up, down] = [MOMENTS / by, rate / by];
  // What is too high to be held at the lower of the two rates is left out, or it would come back as something else.
  const band = Math.min(1, MOMENTS / rate);
  const reach = Math.ceil(REACH / band);
  const wide = reach * 2;
  const table = new Float32Array(up * wide);
  for (let phase = 0; phase < up; phase++) {
    let sum = 0;
    for (let k = 0; k < wide; k++) {
      const off = k - reach + 1 - phase / up;
      const x = Math.PI * off * band;
      const window = 0.42 + 0.5 * Math.cos((Math.PI * off) / reach) + 0.08 * Math.cos((2 * Math.PI * off) / reach);
      sum += table[phase * wide + k] = (x ? Math.sin(x) / x : 1) * (Math.abs(off) < reach ? window : 0);
    }
    for (let k = 0; k < wide; k++) table[phase * wide + k]! /= sum;
  }
  for (let i = 0; i < length; i++) {
    const at = (from + i) * down;
    const whole = Math.floor(at / up);
    const row = (at - whole * up) * wide;
    const first = whole - begins - reach + 1;
    let sum = 0;
    for (let k = Math.max(0, -first); k < wide && first + k < side.length; k++)
      sum += side[first + k]! * table[row + k]!;
    out[i] = sum;
  }
  return out;
}

/** How many moments to a second speech is listened to at, and how many of ours go to one of those. */
const SPEECH = 16_000;
const TO_ONE = MOMENTS / SPEECH;
/** A stretch of a sound, in seconds of its file, as one channel at 16,000 moments to a second. There is silence where it has none. */
export function asSpeech({ left, right, from: begins }: Omit<Sound, 'ends'>, from: number, to: number) {
  const [first, length] = [Math.round(from * SPEECH), Math.max(0, Math.round((to - from) * SPEECH))];
  // Only as much as is wanted, and what is worked out from beside it.
  const start = Math.max(0, first * TO_ONE - begins - MOMENTS / 100);
  const end = Math.max(start, (first + length) * TO_ONE - begins + MOMENTS / 100);
  const both = left.slice(start, end);
  if (right !== left) for (let i = 0; i < both.length; i++) both[i] = (both[i]! + right[start + i]!) / 2;
  // It goes by how the two rates are to each other alone, so three times ours is made ours as ours is made a third of it.
  return resampled(both, MOMENTS * TO_ONE, begins + start, first, length);
}
