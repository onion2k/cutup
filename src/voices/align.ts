/**
 * When each word is said in a sound that does not tell, by another voice that says the same and does. The two are laid beside
 * each other, stretched here and there so that what is alike in them comes together, and each word begins where it does in the other.
 */
import type { Heard, Said } from './openers';

/** How often it is looked at how it sounds, and for how long each time, in seconds. */
const [STEP, LONG] = [0.01, 0.025];
/** Into how many bands of pitch that is parted, from the lowest to the highest there is speech in, and how many numbers are made of those. */
const [BANDS, LOWEST, HIGHEST, NUMBERS] = [26, 80, 7600, 13];
/** What it costs to stay in one of the two while the other goes on, beside how unlike they are. */
const STAYS = 0.6;

/** How strong each pitch is, by the usual transform: `real` and `more` are 2ⁿ long, and changed. */
function transform(real: Float64Array, more: Float64Array): void {
  const { length } = real;
  for (let i = 1, j = 0; i < length; i++) {
    let bit = length >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [real[i], real[j]] = [real[j]!, real[i]!];
  }
  for (let size = 2; size <= length; size *= 2) {
    for (let k = 0; k < size / 2; k++) {
      const [cos, sin] = [Math.cos((2 * Math.PI * k) / size), -Math.sin((2 * Math.PI * k) / size)];
      for (let i = k; i < length; i += size) {
        const j = i + size / 2;
        const [a, b] = [real[j]! * cos - more[j]! * sin, real[j]! * sin + more[j]! * cos];
        [real[j], more[j]] = [real[i]! - a, more[i]! - b];
        [real[i], more[i]] = [real[i]! + a, more[i]! + b];
      }
    }
  }
}
/** How it sounds at each step: a row of numbers for each, which say the shape of its pitches and how that changes, whoever speaks. */
function rowsOf(sound: Float32Array, rate: number): Float32Array[] {
  const long = Math.round(LONG * rate);
  let size = 2;
  while (size < long) size *= 2;
  const mel = (pitch: number) => Math.log(1 + pitch / 700);
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => {
    const at = mel(LOWEST) + ((mel(HIGHEST) - mel(LOWEST)) * i) / (BANDS + 1);
    return ((700 * (Math.exp(at) - 1)) / rate) * size;
  });
  const [real, more] = [new Float64Array(size), new Float64Array(size)];
  const plain = Array.from({ length: Math.ceil(sound.length / rate / STEP) }, (_, i) => {
    const from = Math.round(i * STEP * rate - long / 2);
    more.fill(0);
    for (let k = 0; k < size; k++) {
      const its = k < long ? (sound[from + k] ?? 0) - 0.97 * (sound[from + k - 1] ?? 0) : 0;
      real[k] = its * (0.54 - 0.46 * Math.cos((2 * Math.PI * k) / long));
    }
    transform(real, more);
    const bands = Array.from({ length: BANDS }, (_, band) => {
      const [a, b, c] = [edges[band]!, edges[band + 1]!, edges[band + 2]!];
      let sum = 0;
      for (let k = Math.ceil(a); k < c; k++)
        sum += (k < b ? (k - a) / (b - a) : (c - k) / (c - b)) * (real[k]! ** 2 + more[k]! ** 2);
      // A little is always there, or a quiet that nobody hears would be unlike another.
      return Math.log(sum + 1e-3);
    });
    return Array.from({ length: NUMBERS }, (_, n) =>
      bands.reduce((sum, one, band) => sum + one * Math.cos((Math.PI * n * (band + 0.5)) / BANDS), 0),
    );
  });
  // How it changes says where one sound goes over into another.
  const all = plain.map((row, i) => {
    const [before, after] = [plain[Math.max(0, i - 2)]!, plain[Math.min(plain.length - 1, i + 2)]!];
    return Float32Array.from([...row, ...row.map((_, n) => after[n]! - before[n]!)]);
  });
  // Each number as far from its usual as it mostly is, by which one voice is as another.
  for (let n = 0; n < NUMBERS * 2; n++) {
    const mean = all.reduce((sum, row) => sum + row[n]!, 0) / all.length;
    const far = Math.sqrt(all.reduce((sum, row) => sum + (row[n]! - mean) ** 2, 0) / all.length) || 1;
    for (const row of all) row[n] = (row[n]! - mean) / far;
  }
  return all;
}

/** For each step of one, the middle of the steps of the other that go with it. */
function beside(a: readonly Float32Array[], b: readonly Float32Array[]): number[] {
  const wide = b.length;
  let before = new Float64Array(wide).fill(Infinity);
  const ways = new Uint8Array(a.length * wide);
  for (let i = 0; i < a.length; i++) {
    const now = new Float64Array(wide);
    for (let j = 0; j < wide; j++) {
      let sum = 0;
      for (let n = 0; n < NUMBERS * 2; n++) sum += (a[i]![n]! - b[j]![n]!) ** 2;
      const cost = Math.sqrt(sum);
      const both = i && j ? before[j - 1]! : i || j ? Infinity : 0;
      const [one, other] = [i ? before[j]! + STAYS : Infinity, j ? now[j - 1]! + STAYS : Infinity];
      const least = Math.min(both, one, other);
      ways[i * wide + j] = least === both ? 0 : least === one ? 1 : 2;
      now[j] = least + cost;
    }
    before = now;
  }
  const [first, last] = [new Array<number>(a.length), new Array<number>(a.length)];
  for (let [i, j] = [a.length - 1, wide - 1]; i >= 0 && j >= 0;) {
    last[i] ??= j;
    first[i] = j;
    const way = ways[i * wide + j];
    if (way !== 2) i--;
    if (way !== 1) j--;
  }
  return first.map((from, i) => (from + last[i]!) / 2);
}

/** Quieter than this nothing is said yet, or any more. */
const HUSH = 0.01;
/** The words of `known`, at the moments of `sound` at which they are said there. Both are the same text at one rate. */
export function wordsBeside(known: Said, sound: Float32Array, rate: number): readonly Heard[] {
  const said = (one: Float32Array): readonly [from: number, to: number] => [
    one.findIndex((value) => Math.abs(value) > HUSH),
    one.findLastIndex((value) => Math.abs(value) > HUSH) + 1,
  ];
  const [[from, to], [first, last]] = [said(known.sound), said(sound)];
  if (!known.words || from < 0 || first < 0) return [];
  const rows = beside(rowsOf(known.sound.subarray(from, to), rate), rowsOf(sound.subarray(first, last), rate));
  const placed = (at: number) => {
    if (at <= from) return first;
    if (at >= to) return last;
    const step = (at - from) / rate / STEP;
    const [i, share] = [Math.min(rows.length - 1, Math.floor(step)), step % 1];
    const its = rows[i]! + ((rows[i + 1] ?? rows[i]!) - rows[i]!) * share;
    return Math.min(last, first + Math.round(its * STEP * rate));
  };
  return known.words.map((word) => ({ ...word, from: placed(word.from), to: placed(word.to) }));
}
