/**
 * Where the beats are in music, for a cut to fall on one. What begins in a sound is heard as it gets louder anywhere from the
 * lowest to the highest, and the beats are the even steps that most of that falls on. Music of no clear beat has none, and that is
 * said: marks that are wrong would be worse than no marks. All of it is worked out from the sound alone, so it is always the same.
 */

/** How many moments to a second it is listened to at, which is what `asSpeech` makes of a sound. */
const HEARD = 16_000;
/** How many times to a second it is asked what begins. */
export const STEPS = 100;
const HOP = HEARD / STEPS;
/** How many moments each of those is worked out from. */
const WINDOW = 1024;
/** How many bands there are from low to high, and up to which of them is the bass and the drum that goes with it. */
export const BANDS = 32;
const LOW = 5;
/** So much louder than it was so many steps before is what counts as something that begins. */
const BACK = 2;

/** How much begins at each step, in all of it and in what is low. */
export interface Onsets {
  readonly all: Float32Array<ArrayBuffer>;
  readonly low: Float32Array<ArrayBuffer>;
  /** How much there is of each of the twelve notes at each step, one step after another. */
  readonly notes: Float32Array<ArrayBuffer>;
  /** How loud each band is at each step, in the same way, for `turns.ts` to tell what changes. */
  readonly bands: Float32Array<ArrayBuffer>;
}

const TURNS = {
  re: Float64Array.from({ length: WINDOW / 2 }, (_, k) => Math.cos((2 * Math.PI * k) / WINDOW)),
  im: Float64Array.from({ length: WINDOW / 2 }, (_, k) => -Math.sin((2 * Math.PI * k) / WINDOW)),
};
/** The strengths of the waves in a window of a sound, by the usual quick way of halves of halves. */
function waves(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j]!, re[i]!, im[j]!, im[i]!];
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const [c, s] = [TURNS.re[(k * n) / size]!, TURNS.im[(k * n) / size]!];
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const x = re[b]! * c - im[b]! * s;
        const y = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - x;
        im[b] = im[a]! - y;
        re[a]! += x;
        im[a]! += y;
      }
    }
  }
}

const SHAPE = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / WINDOW));
/** Where each band begins, in waves of the window: as ears have it, close together where it is low. */
const EDGES = Array.from({ length: BANDS + 1 }, (_, i) => {
  const mel = (hertz: number) => 1127 * Math.log(1 + hertz / 700);
  const at = mel(30) + ((mel(HEARD / 2) - mel(30)) * i) / BANDS;
  return Math.max(i + 1, Math.round(((Math.exp(at / 1127) - 1) * 700 * WINDOW) / HEARD));
});

/** From which wave to which the notes are, from a bass to a high voice, and which of the twelve each of those is. */
const SUNG = [7, 128] as const;
const NOTE = Array.from(
  { length: SUNG[1] },
  (_, k) => k && ((Math.round(12 * Math.log2((k * HEARD) / WINDOW / 440)) % 12) + 12) % 12,
);
/** How many moments of a sound have to be there before and after the steps that are asked for. */
export const AROUND = (WINDOW + BACK * HOP) / HEARD;
/**
 * What begins at each step of a part of a sound, which is given with `AROUND` seconds more at each end of it, so that a long one
 * can be gone through part by part.
 */
export function onsetsOf(sound: Float32Array, steps: number): Onsets {
  const [all, low] = [new Float32Array(steps), new Float32Array(steps)];
  const notes = new Float32Array(steps * 12);
  const loud = new Float32Array(steps * BANDS);
  const before: Float64Array[] = [];
  const first = Math.round(AROUND * HEARD);
  for (let step = -BACK; step < steps; step++) {
    const [re, im] = [new Float64Array(WINDOW), new Float64Array(WINDOW)];
    const from = first + step * HOP - WINDOW / 2;
    for (let i = 0; i < WINDOW; i++) re[i] = (sound[from + i] ?? 0) * SHAPE[i]!;
    waves(re, im);
    const bands = new Float64Array(BANDS);
    for (let band = 0; band < BANDS; band++) {
      let sum = 0;
      for (let k = EDGES[band]!; k < EDGES[band + 1]!; k++) sum += Math.hypot(re[k]!, im[k]!);
      const mean = sum / (EDGES[band + 1]! - EDGES[band]!);
      if (step >= 0) loud[step * BANDS + band] = mean;
      bands[band] = Math.log1p(10 * mean);
    }
    before.push(bands);
    const was = before.length > BACK ? before.shift()! : undefined;
    if (!was || step < 0) continue;
    for (let k = SUNG[0]; k < SUNG[1]; k++) notes[step * 12 + NOTE[k]!]! += Math.hypot(re[k]!, im[k]!);
    for (let band = 0; band < BANDS; band++) {
      const more = Math.max(0, bands[band]! - was[band]!);
      all[step]! += more / BANDS;
      if (band < LOW) low[step]! += more / LOW;
    }
  }
  return { all, low, notes, bands: loud };
}

/** Those of one part after another, as one. */
export function joined(parts: readonly Onsets[]): Onsets {
  const all = (key: keyof Onsets) => {
    const whole = new Float32Array(parts.reduce((sum, one) => sum + one[key].length, 0));
    let at = 0;
    for (const { [key]: its } of parts) {
      whole.set(its, at);
      at += its.length;
    }
    return whole;
  };
  return { all: all('all'), low: all('low'), notes: all('notes'), bands: all('bands') };
}

/** The fewest and the most beats to a minute, and the most usual. One that is found twice or half as fast as somebody counts can be changed. */
const SLOWEST = 60;
const FASTEST = 180;
const USUAL = 115;
/** How many steps about each what begins is held against, as music gets louder and quieter. */
const NEAR = 50;
/** How firmly beats are as far from each other as the one before was. */
const FIRM = 100;
/** How many beats to each side one is put right by. */
const EVEN = 8;

/** What stands out of what is about it, all through as much as where it is loudest. */
function standing(onsets: Float32Array): Float32Array {
  const sums = new Float64Array(onsets.length + 1);
  const squares = new Float64Array(onsets.length + 1);
  onsets.forEach((value, i) => {
    sums[i + 1] = sums[i]! + value;
    squares[i + 1] = squares[i]! + value * value;
  });
  const whole = Math.sqrt(squares[onsets.length]! / Math.max(1, onsets.length));
  return onsets.map((value, i) => {
    const [from, to] = [Math.max(0, i - NEAR), Math.min(onsets.length, i + NEAR + 1)];
    const mean = (sums[to]! - sums[from]!) / (to - from);
    const spread = Math.sqrt(Math.max(0, (squares[to]! - squares[from]!) / (to - from) - mean * mean));
    return Math.max(0, value - mean) / (spread + whole * 0.1 + 1e-9);
  });
}

/** How alike it is to itself so many steps later, from 0 to 1. */
function alike(strength: Float32Array, most: number): Float64Array {
  let all = 1e-9;
  for (const value of strength) all += value * value;
  return Float64Array.from({ length: most }, (_, by) => {
    let sum = 0;
    for (let i = by; i < strength.length; i++) sum += strength[i]! * strength[i - by]!;
    return (sum / all) * (strength.length / Math.max(1, strength.length - by));
  });
}

/** What there is between two steps. */
const between = (all: ArrayLike<number>, at: number): number => {
  const i = Math.floor(at);
  return (all[i] ?? 0) * (1 - at + i) + (all[i + 1] ?? 0) * (at - i);
};

/** How many steps there are from beat to beat, as most of it has it. */
function paceOf(strength: Float32Array): { pace: number; sure: number } {
  const itself = alike(strength, Math.ceil((STEPS * 60 * 8) / SLOWEST) + 2);
  let [pace, best, sure] = [0, 0, 0];
  for (let rate = SLOWEST; rate <= FASTEST; rate += 0.25) {
    const by = (STEPS * 60) / rate;
    const each = [1, 2, 4, 8].map((k) => between(itself, by * k));
    const score = (each[0]! + each[1]! + each[2]! + each[3]!) / 4;
    const liked = score * Math.exp(-0.5 * (Math.log2(rate / USUAL) / 0.9) ** 2);
    if (liked > best) [pace, best, sure] = [by, liked, score];
  }
  return { pace, sure };
}

/** The beats that what begins falls on best, each about as far from the one before as the pace has it. */
function follow(strength: Float32Array, pace: number): number[] {
  const { length } = strength;
  const score = new Float64Array(length);
  const back = new Int32Array(length).fill(-1);
  const [least, most] = [Math.round(pace / 1.5), Math.round(pace * 1.5)];
  const costs = Float64Array.from({ length: most + 1 }, (_, by) => FIRM * Math.log(by / pace) ** 2);
  for (let i = 0; i < length; i++) {
    let best = 0;
    for (let by = least; by <= most && by <= i; by++) {
      const got = score[i - by]! - costs[by]!;
      if (got > best) [best, back[i]] = [got, i - by];
    }
    score[i] = strength[i]! + best;
  }
  let last = Math.max(0, length - Math.ceil(pace));
  for (let i = last; i < length; i++) if (score[i]! > score[last]!) last = i;
  const beats: number[] = [];
  for (let i = last; i >= 0; i = back[i]!) beats.unshift(i);
  return beats;
}

/** The middle of what begins about a step, which is mostly between two of them. */
const middle = (strength: Float32Array, at: number): number => {
  let [sum, all] = [0, 0];
  for (let by = -3; by <= 3; by++) {
    const value = strength[at + by] ?? 0;
    [sum, all] = [sum + value * by, all + value];
  }
  return at + (all ? sum / all : 0);
};
/** Each as those on both sides of it have it by a straight line, as one drum can be early and a step is a hundredth of a second. */
const evened = (beats: readonly number[]): number[] =>
  beats.map((_, i) => {
    const [from, to] = [Math.max(0, i - EVEN), Math.min(beats.length, i + EVEN + 1)];
    const near = beats.slice(from, to);
    const [middle, mean] = [(near.length - 1) / 2, near.reduce((sum, at) => sum + at, 0) / near.length];
    let [over, under] = [0, 0];
    near.forEach((at, k) => {
      over += (k - middle) * (at - mean);
      under += (k - middle) ** 2;
    });
    return mean + (under ? over / under : 0) * (i - from - middle);
  });

/** In seconds, and which of them is the first of a bar. */
export interface Found {
  readonly at: readonly number[];
  readonly bar: number;
}
/** Beats stand out at least so far over what is between them, and are so alike from one to the next, or there are none. Music
 * with a beat had 7 and 0.7 at the least of 14 pieces, and speech and music without one 2 and 0.35 at the most of 4. */
const CLEAR = { over: 3, alike: 0.5 };
/** Fewer than this are no music. */
const FEWEST = 8;
/** How much earlier than it is heard something is found to begin, in steps, as the window is longer than a step. */
const EARLY = 0.9;
/** So much of what usually begins at a beat has to at the first and the last of them, or the music is not there yet, or is over. */
const FAINT = 0.1;

const meanOf = (all: readonly number[]) => all.reduce((sum, value) => sum + value, 0) / Math.max(1, all.length);
/** The most there is within two steps. */
const peak = (all: Float32Array, at: number) => {
  let most = 0;
  for (let i = Math.round(at) - 2; i <= Math.round(at) + 2; i++) most = Math.max(most, all[i] ?? 0);
  return most;
};

/**
 * Which of the first four beats a bar begins with, of bars of four: where the notes change most, as chords do, with what the
 * bass does. Music that is made or cut for a video mostly begins with a bar, so the first is taken where it is near enough.
 */
function barOf(beats: readonly number[], { low, notes }: Onsets): number {
  const unit = (all: Float64Array) => {
    const long = Math.hypot(...all) || 1;
    return all.map((value) => value / long);
  };
  const sung = beats.slice(0, -1).map((at, i) => {
    const sum = new Float64Array(12);
    for (let step = Math.round(at); step < Math.round(beats[i + 1]!); step++)
      unit(Float64Array.from(notes.subarray(step * 12, step * 12 + 12))).forEach((value, k) => (sum[k]! += value));
    return unit(sum);
  });
  /** Two beats together, as a tune goes on over a chord that stays. */
  const pair = (i: number) => unit(sung[i]!.map((value, k) => value + (sung[i + 1]?.[k] ?? value)));
  const turns = sung.map((_, i) => {
    if (i < 2) return undefined;
    const [was, is] = [pair(i - 2), pair(i)];
    return 1 - was.reduce((sum, value, k) => sum + value * is[k]!, 0);
  });
  const lows = standing(low);
  const share = (all: readonly number[]) => all.map((value) => value / (meanOf(all) || 1));
  const four = [0, 1, 2, 3];
  const changes = share(four.map((k) => meanOf(turns.flatMap((turn, i) => (i % 4 === k ? (turn ?? []) : [])))));
  const thumps = share(four.map((k) => meanOf(beats.flatMap((at, i) => (i % 4 === k ? [peak(lows, at)] : [])))));
  const score = four.map((k) => changes[k]! + 0.5 * thumps[k]! + (k ? 0 : 0.25));
  return score.indexOf(Math.max(...score));
}

/** The beats, or nothing where none are clear. */
export function beatsOf(onsets: Onsets): Found | undefined {
  const strength = standing(onsets.all);
  const smooth = strength.map((value, i) => ((strength[i - 1] ?? 0) + 2 * value + (strength[i + 1] ?? 0)) / 4);
  const { pace, sure } = paceOf(smooth);
  if (sure < CLEAR.alike) return undefined;
  const all = evened(follow(smooth, pace).map((at) => middle(smooth, at)));
  const on = meanOf(all.map((at) => peak(smooth, at)));
  const off = meanOf(all.flatMap((at) => [0.2, 0.35, 0.65, 0.8].map((part) => peak(smooth, at + pace * part))));
  if (on < CLEAR.over * off) return undefined;
  const there = (at: number) => at > -1 && peak(smooth, at) > FAINT * on;
  const beats = all.slice(all.findIndex(there), all.findLastIndex(there) + 1);
  if (beats.length < FEWEST) return undefined;
  return { at: beats.map((at) => Math.max(0, at + EARLY) / STEPS), bar: barOf(beats, onsets) };
}
