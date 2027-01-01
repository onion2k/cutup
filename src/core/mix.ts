/**
 * The sound of a project, made as one piece: the page plays it and the file holds it, so that the two cannot differ. All
 * of it is counted in moments, of which there are 48,000 to a second and so 1,600 to a frame.
 */
import type { Heard } from './at';
import { rises } from './fades';
import { RATE } from './project';
import { dipsFor } from './under';
import { valueAt } from './varying';

export const MOMENTS = 48000;
const TO_A_FRAME = MOMENTS / RATE;

export interface Stereo {
  readonly left: Float32Array<ArrayBuffer>;
  readonly right: Float32Array<ArrayBuffer>;
}
/** Part of the sound of a file, in the shape that `clipkit` reads it in. */
export interface Sound extends Stereo {
  /** Which moment of the file it begins at. */
  readonly from: number;
  /** Where the sound of the file ends, which may be past what there is of it here. */
  readonly ends: number;
}

/** How long a cut takes, in moments: a hundredth of a second, or it would be heard as a click. */
const RAMP = MOMENTS / 100;
/** As loud as it may be. The encoder can go a little over what it is given. */
const LOUDEST = 0.95;
/** How much is mixed at a time. */
const SLICE = MOMENTS;
/** How many moments on each side one is worked out from, where a file goes at another speed. */
const REACH = 16;
/** Speeds are in hundredths, so there are at most so many places between two moments of a file to be at. */
const PHASES = 100;

interface Weights {
  readonly reach: number;
  /** For each place between two moments, how much of each of those about it there is. */
  readonly rows: readonly Float32Array[];
}
/** What is too high to be held once it goes faster is left out, or it would come back as something else. */
function weightsFor(speed: number): Weights {
  const band = Math.min(1, 1 / speed);
  const reach = Math.ceil(REACH / band);
  const rows = Array.from({ length: PHASES }, (_, phase) => {
    const row = new Float32Array(reach * 2);
    let sum = 0;
    row.forEach((_, k) => {
      const off = k - reach + 1 - phase / PHASES;
      const x = Math.PI * off * band;
      const window = 0.42 + 0.5 * Math.cos((Math.PI * off) / reach) + 0.08 * Math.cos((2 * Math.PI * off) / reach);
      sum += row[k] = (x ? Math.sin(x) / x : 1) * (Math.abs(off) < reach ? window : 0);
    });
    return row.map((value) => value / sum);
  });
  return { reach, rows };
}

function read(side: Float32Array, at: number, phase: number, { reach, rows }: Weights): number {
  const row = rows[phase]!;
  const first = at - reach + 1;
  let sum = 0;
  for (let k = Math.max(0, -first); k < row.length && first + k < side.length; k++) sum += side[first + k]! * row[k]!;
  return sum;
}

function put(
  out: Stereo,
  one: Heard,
  sound: Sound,
  weights: Weights | undefined,
  begin: number,
  end: number,
  dips?: Float32Array,
): void {
  const starts = one.at * TO_A_FRAME;
  const long = one.lasts * TO_A_FRAME;
  const [comes, goes] = [one.comes * TO_A_FRAME, one.goes * TO_A_FRAME];
  const [gone, still] = [one.gone * TO_A_FRAME, one.left * TO_A_FRAME];
  // One that is cut off in the middle of its fade is not quiet there.
  const [cutIn, cutOff] = [(!comes || gone > 0) && !one.carriesOn, (!goes || still > 0) && !one.carriedOn];
  const source = Math.round(one.from * MOMENTS);
  const speed = Math.round(one.speed * PHASES);
  const [first, last] = [Math.max(begin, starts), Math.min(end, starts + long)];
  let [frame, now, next] = [-1, 0, 0];
  for (let i = first; i < last; i++) {
    const on = i - starts;
    const into = on * speed;
    const whole = Math.floor(into / PHASES);
    const its = source + whole;
    if (its >= sound.ends) break;
    const at = its - sound.from;
    if (at < 0 || at >= sound.left.length) continue;
    // Loudness goes evenly over each frame, so that a jump in it is no click.
    const which = Math.floor(on / TO_A_FRAME);
    if (which !== frame) {
      [frame, now, next] = [which, valueAt(one.volume, which), valueAt(one.volume, which + 1)];
    }
    let gain = now + (next - now) * (on / TO_A_FRAME - which);
    if (comes) gain *= rises((on + gone) / comes);
    if (cutIn && on < RAMP) gain *= on / RAMP;
    if (goes) gain *= rises((long - on + still) / goes);
    if (cutOff && long - on < RAMP) gain *= (long - on) / RAMP;
    if (dips) {
      const at = Math.floor(i / TO_A_FRAME);
      const down = dips[at]! + (dips[at + 1]! - dips[at]!) * (i / TO_A_FRAME - at);
      gain *= 1 - (1 - one.under!) * down;
    }
    // Where the file ends it need not be quiet.
    const left = (sound.ends - its) / one.speed;
    if (left < RAMP && !one.carriedOn) gain *= left / RAMP;
    const phase = into - whole * PHASES;
    out.left[i]! += gain * (weights ? read(sound.left, at, phase, weights) : sound.left[at]!);
    out.right[i]! += gain * (weights ? read(sound.right, at, phase, weights) : sound.right[at]!);
  }
}

/**
 * Mixes a video of so many frames a second at a time, giving nothing until the last, so that whoever asks can leave off or
 * see to something else between. Where all of it together is too loud, all of it is turned down.
 */
export function* mixing(
  frames: number,
  heard: readonly Heard[],
  /** By which file each is of. One that is not there is not heard. */
  sounds: ReadonlyMap<string, Sound>,
): Generator<undefined, Stereo> {
  const length = frames * TO_A_FRAME;
  const out: Stereo = { left: new Float32Array(length), right: new Float32Array(length) };
  const speeds = new Set(heard.map(({ speed }) => speed).filter((speed) => speed !== 1));
  const weights = new Map([...speeds].map((speed) => [speed, weightsFor(speed)]));
  // What makes way comes after all that it makes way for, by how loud those are together.
  const under = heard.filter((one) => one.under !== undefined);
  const over = under.length ? heard.filter((one) => one.under === undefined && !one.cue) : heard;
  // An effect is no speech, so nothing makes way for it, nor does it for anything.
  const last = [...under, ...heard.filter((one) => one.cue)];
  const loud = new Float32Array(under.length ? frames : 0);
  if (under.length)
    for (let begin = 0; begin < length; begin += SLICE) {
      const end = Math.min(length, begin + SLICE);
      for (const one of over) {
        const sound = sounds.get(one.media);
        if (sound) put(out, one, sound, weights.get(one.speed), begin, end);
      }
      for (let i = begin; i < end; i++) {
        const at = Math.floor(i / TO_A_FRAME);
        loud[at] = Math.max(loud[at]!, Math.abs(out.left[i]!), Math.abs(out.right[i]!));
      }
      yield;
    }
  const dips = under.length ? dipsFor(loud) : undefined;
  let peak = 0;
  for (let begin = 0; begin < length; begin += SLICE) {
    const end = Math.min(length, begin + SLICE);
    for (const one of dips ? last : over) {
      const sound = sounds.get(one.media);
      if (sound) put(out, one, sound, weights.get(one.speed), begin, end, one.cue ? undefined : dips);
    }
    for (let i = begin; i < end; i++) peak = Math.max(peak, Math.abs(out.left[i]!), Math.abs(out.right[i]!));
    yield;
  }
  if (peak > LOUDEST) {
    const down = LOUDEST / peak;
    for (const side of [out.left, out.right]) for (let i = 0; i < length; i++) side[i]! *= down;
  }
  return out;
}
