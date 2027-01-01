/**
 * Where music changes, for a cut to go with it: where a part of it begins or ends, drums or a bass come in or leave off, it breaks
 * off or comes back, or a cymbal is struck that rings over all else. Those are few, and a steady beat is none of them. Each is put
 * where it is heard to begin. Music that only goes on has none, and that is said. As `beats.ts`, it goes by the sound alone.
 */
import { BANDS, STEPS, type Found, type Onsets } from './beats';

/** In seconds and in order, and how much each stands out: at 1 and over it is worth a mark, and below that only for whoever asks for more. */
export interface Turn {
  readonly at: number;
  readonly size: number;
}

/** How loud each band is, by steps, as ears have it, and made even between pieces that are quiet and loud. */
interface Heard {
  readonly steps: number;
  readonly bands: Float32Array;
  /** All before each step together, so that the mean of any stretch is soon known. */
  readonly sums: Float64Array;
  /** And of how much begins in each band at each step, which is what drums are, as little as is heard of some. */
  readonly strokes: Float64Array;
}

/** What comes near the start or the end, in steps, is the start or the end. */
const ENDS = 1.5 * STEPS;
/** What is held against what: a part before with one after it, in steps, each as so many short ones, half over one another. */
const PART = 5 * STEPS;
const SHORT = 0.5 * STEPS;
const STRIDE = SHORT / 2;
/** So much of a change is in any music, and how many times the usual one of a piece is worth a mark. */
const ALWAYS = 0.02;
const WORTH = 1.35;
/** How much what begins counts beside how loud it is. */
const STROKES = 7;
/** The bands a cymbal rings in, for how long at least, in steps, and how much louder than is usual about it. */
const HIGH = 20;
const RINGS = 0.8 * STEPS;
const ABOUT = 6 * STEPS;
const RUNG = 0.03;
/** Changes that are nearer to each other than this, in steps, are one. */
const APART = 1.5 * STEPS;
/** What is less than this is not kept for whoever asks for more. */
const LEAST = 0.4;

const middleOf = (all: readonly number[]): number => [...all].sort((a, b) => a - b)[all.length >> 1] ?? 0;

function heardFrom({ bands: loud }: Onsets): Heard | undefined {
  const steps = loud.length / BANDS;
  let squares = 0;
  for (const value of loud) squares += value * value;
  const mean = Math.sqrt(squares / Math.max(1, loud.length));
  if (!(mean > 1e-4) || steps < 2 * ENDS + 2 * PART) return undefined;
  const bands = loud.map((value) => Math.log1p((10 * value) / mean));
  const most = Array.from({ length: Math.ceil(steps / 10) }, (_, i) => {
    let top = 0;
    for (let band = 0; band < BANDS; band++) top = Math.max(top, bands[i * 10 * BANDS + band]!);
    return top;
  }).sort((a, b) => a - b);
  const high = most[Math.floor(most.length * 0.95)] || 1;
  const sums = new Float64Array((steps + 1) * BANDS);
  for (let i = 0; i < bands.length; i++) sums[i + BANDS] = sums[i]! + (bands[i]! /= high);
  const strokes = new Float64Array(sums.length);
  for (let i = 0; i < bands.length; i++)
    strokes[i + BANDS] = strokes[i]! + Math.max(0, bands[i]! - (bands[i - 2 * BANDS] ?? bands[i]!));
  return { steps, bands, sums, strokes };
}
/** The mean of a band from one step up to another. */
const meanOf = ({ sums }: Pick<Heard, 'sums'>, band: number, from: number, to: number): number =>
  (sums[to * BANDS + band]! - sums[from * BANDS + band]!) / Math.max(1, to - from);

/** The highest of what is about each, in order. */
function tops(all: readonly number[], about: number): number[] {
  return all.flatMap((value, i) => {
    for (let k = Math.max(0, i - about); k <= Math.min(all.length - 1, i + about); k++)
      if (all[k]! > value || (all[k] === value && k < i)) return [];
    return value > 0 ? [i] : [];
  });
}

/**
 * How unlike what comes after is to what was before, over how unlike each of the two is to itself: chords that go round change
 * all the time, and so change nothing. Neighbouring bands are taken together, for a tune to count for less than what plays it.
 */
function parted(heard: Heard): Turn[] {
  const many = Math.floor((heard.steps - SHORT) / STRIDE) + 1;
  const short = Array.from({ length: many }, (_, i) => {
    const over = (sums: Float64Array, much: number) => {
      let all = Array.from({ length: BANDS }, (_, band) => much * meanOf({ sums }, band, i * STRIDE, i * STRIDE + SHORT)); // prettier-ignore
      for (let twice = 0; twice < 2; twice++)
        all = all.map((one, band) => ((all[band - 1] ?? one) + 2 * one + (all[band + 1] ?? one)) / 4);
      return all;
    };
    return [...over(heard.sums, 1), ...over(heard.strokes, STROKES)];
  });
  const wide = PART / STRIDE;
  const over = SHORT / STRIDE;
  const unlike = (from: number, to: number, other: number, last: number): number => {
    let [sum, count] = [0, 0];
    for (let a = from; a < to; a++)
      for (let b = other; b < last; b++) {
        let squares = 0;
        for (let k = 0; k < 2 * BANDS; k++) squares += (short[a]![k]! - short[b]![k]!) ** 2;
        sum += Math.sqrt(squares / BANDS);
        count++;
      }
    return sum / Math.max(1, count);
  };
  const first = ENDS / STRIDE;
  const all: number[] = [];
  for (let i = first; i <= many + over - 1 - first; i++) {
    const before = [Math.max(0, i - wide), i - over + 1] as const;
    const after = [i, Math.min(many, i + wide - over + 1)] as const;
    all.push(Math.max(0, 2 * unlike(...before, ...after) - unlike(...before, ...before) - unlike(...after, ...after)));
  }
  const usual = ALWAYS + middleOf(all);
  return tops(all, 12).map((i) => ({ at: (i + first) * STRIDE, size: all[i]! / usual / WORTH }));
}

/** Where what is high goes on ringing between the strokes of the drums, and about it does not. */
function rung(heard: Heard): Turn[] {
  const high = Array.from({ length: heard.steps }, (_, step) => {
    let sum = 0;
    for (let band = HIGH; band < BANDS; band++) sum += heard.bands[step * BANDS + band]!;
    return sum / (BANDS - HIGH);
  });
  const by = 10;
  const quiet: number[] = [];
  for (let from = 0; from + RINGS <= heard.steps; from += by)
    quiet.push(high.slice(from, from + RINGS).sort((a, b) => a - b)[RINGS * 0.2]!);
  const near = ABOUT / by;
  const over = quiet.map((value, i) => value - middleOf(quiet.slice(Math.max(0, i - near), i + near + 1)));
  // What rings is heard to begin a little after the quietest of it does, as a fifth of that may be before.
  return tops(over, 30).map((i) => ({ at: i * by + 0.3 * STEPS, size: over[i]! / RUNG }));
}

/** How much better a bar is to have begun a change than another beat, and that than what is between two. */
const ON = { bar: 2, beat: 1, off: 0.7 };
/** How many beats there are to a bar. */
const BAR = 4;
/** How far from where it was found it can have begun, in steps, and how long before and after that are held against each other. */
const SEEK = STEPS;
const BRIEF = STEPS / 2;
/** How near a beat something is to be on it, in steps, and how much earlier than it is heard something is found to begin. */
const NEAR = 6;
const EARLY = 0.9;
/** So much of what is loud to begin in a piece has to begin with a change, or it only fades, and is at no moment. */
const FAINT = 0.3;
/** What begins with so much of the most there is near it begins as clearly as any, or a drum on every other beat would always be it. */
const CLEARLY = 0.5;

/** How much begins at a step, over two of them. */
const more = ({ bands }: Heard, step: number): number => {
  let sum = 0;
  for (let band = 0; band < BANDS; band++)
    sum += Math.max(0, bands[step * BANDS + band]! - (bands[(step - 2) * BANDS + band] ?? 0));
  return sum;
};
interface Place {
  readonly step: number;
  /** How well it would do, from 0 to 1, and which beat it is on, or -1. */
  readonly score: number;
  readonly beat: number;
}
/** Where it can have begun: where much begins at once just as it changes. */
function places(heard: Heard, at: number, beats: Found | undefined, usual: number): readonly Place[] {
  const { steps } = heard;
  const [from, to] = [Math.max(BRIEF, Math.round(at - SEEK)), Math.min(steps - BRIEF, Math.round(at + SEEK))];
  const all = Array.from({ length: Math.max(0, to - from) }, (_, i) => {
    const step = from + i;
    let squares = 0;
    for (let band = 0; band < BANDS; band++)
      squares += (meanOf(heard, band, step, step + BRIEF) - meanOf(heard, band, step - BRIEF, step)) ** 2;
    return { step, change: Math.sqrt(squares), more: more(heard, step) };
  });
  const most = (key: 'change' | 'more') => Math.max(1e-9, ...all.map((one) => one[key]));
  const [change, begun] = [most('change'), most('more')];
  if (begun < FAINT * usual) return [];
  const on = (beats?.at ?? []).flatMap((second, beat) => {
    const step = second * STEPS - EARLY;
    return step > from - NEAR && step < to + NEAR ? [{ step, beat }] : [];
  });
  return all.map((one) => ({
    step: one.step,
    score: (one.change / change) * (Math.min(1, one.more / begun / CLEARLY) + 0.05),
    beat: on.find(({ step }) => Math.abs(step - one.step) <= NEAR)?.beat ?? -1,
  }));
}
const best = (all: readonly Place[], of: (one: Place) => number): Place =>
  all.reduce((most, one) => (of(one) > of(most) ? one : most));

/** All there are, those that are worth no mark among them, or none where it is too short to have any. */
export function turnsOf(onsets: Onsets, beats: Found | undefined): readonly Turn[] {
  const heard = heardFrom(onsets);
  if (!heard) return [];
  const begun = Array.from({ length: Math.floor(heard.steps / 2) }, (_, i) => more(heard, 2 * i + 2));
  const usual = begun.sort((a, b) => a - b)[Math.floor(begun.length * 0.95)]!;
  const found = [...parted(heard), ...rung(heard)].flatMap(({ at, size }) => {
    // Of little that is before it or after it, it is less sure that it is another.
    const sure = size * Math.min(1, at / PART, (heard.steps - at) / PART);
    const all = sure >= LEAST ? places(heard, at, beats, usual) : [];
    return all.length ? [{ size: sure, all }] : [];
  });
  const bar = (beats?.bar ?? 0) % BAR;
  const turns: { at: number; size: number }[] = [];
  const put = found
    .map(({ size, all }) => {
      const on = ({ beat }: Place) => (!beats ? 1 : beat < 0 ? ON.off : beat % BAR === bar ? ON.bar : ON.beat);
      return { at: best(all, (one) => one.score * on(one)).step, size };
    })
    .filter(({ at }) => at >= ENDS && at <= heard.steps - ENDS)
    .sort((a, b) => b.size - a.size);
  for (const one of put) {
    const near = turns.find(({ at }) => Math.abs(at - one.at) < APART);
    // A cymbal that is struck as a part begins is one change, and a greater one.
    if (near) near.size += one.size;
    else turns.push({ ...one });
  }
  return turns.sort((a, b) => a.at - b.at).map(({ at, size }) => ({ at: (at + EARLY) / STEPS, size }));
}
