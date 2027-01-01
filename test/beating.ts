/** Music made for the tests: a drum at each beat, and a chord that changes as each bar begins. */
import { AROUND, joined, onsetsOf, STEPS } from '../src/core/beats';
import { RATE } from '../src/core/project';
import { randomFrom } from './random';

export interface Played {
  /** In seconds, and which of them begins a bar. */
  readonly at: readonly number[];
  readonly bar: number;
}
/** As many to a minute as `rate` says, from `from` to `to`, in seconds. */
export const evenly = (rate: number, from: number, to: number): number[] =>
  Array.from({ length: Math.ceil(((to - from) * rate) / 60) }, (_, i) => from + (i * 60) / rate);

/** One channel of so many moments to a second. */
export function played({ at, bar }: Played, lasts: number, hertz: number): Float32Array<ArrayBuffer> {
  const sound = new Float32Array(Math.round(lasts * hertz));
  const random = randomFrom(7);
  const CHORDS = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [165, 208, 247]]; // prettier-ignore
  at.forEach((time, i) => {
    const first = Math.round(time * hertz);
    const chord = CHORDS[(Math.floor((i - bar) / 4) + 400) % 4]!;
    const ends = Math.min(sound.length, Math.round((at[i + 1] ?? time + 0.5) * hertz));
    for (let k = first; k < ends; k++) {
      const gone = (k - first) / hertz;
      const drum = Math.exp(-gone * 50) * ((random() - 0.5) * 0.5 + 0.4 * Math.sin(2 * Math.PI * 60 * gone));
      sound[k] = drum + chord.reduce((sum, note) => sum + 0.03 * Math.sin((2 * Math.PI * note * k) / hertz), 0);
    }
  });
  return sound;
}

/** What is heard in a part of a piece, from so many seconds on: chords that go round, drums, a bass, or nothing. */
export interface Part {
  readonly from: number;
  readonly has: readonly ('chords' | 'drums' | 'bass' | 'crash')[];
}
/** A piece that changes from part to part, at 120 beats a minute, or with `beat` off as one long chord after another. */
export function arranged(parts: readonly Part[], lasts: number, hertz: number): Float32Array<ArrayBuffer> {
  const sound = new Float32Array(Math.round(lasts * hertz));
  const random = randomFrom(5);
  const CHORDS = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [165, 208, 247]]; // prettier-ignore
  const sine = (note: number, k: number) => Math.sin((2 * Math.PI * note * k) / hertz);
  for (let k = 0; k < sound.length; k++) {
    const time = k / hertz;
    const part = parts.findLast(({ from }) => from <= time);
    if (!part) continue;
    const [beat, gone] = [Math.floor(time * 2), (time * 2) % 1];
    const chord = CHORDS[Math.floor(beat / 4) % 4]!;
    const noise = random() - 0.5;
    if (part.has.includes('chords')) sound[k]! += chord.reduce((sum, note) => sum + 0.05 * sine(note, k), 0) * (1 - gone * 0.5); // prettier-ignore
    if (part.has.includes('bass')) sound[k]! += 0.25 * sine(chord[0]! / 4, k) * (1 - gone * 0.5);
    if (part.has.includes('drums')) sound[k]! += Math.exp(-gone * 25) * (noise * 0.5 + 0.4 * sine(60, k));
    if (part.has.includes('crash')) sound[k]! += Math.exp(-(time - part.from) * 2.5) * noise * 0.5;
  }
  return sound;
}

/** How many moments to a second music is listened to at. */
export const HERTZ = 16_000;
/** As the page has it, part by part, with silence round it. */
export function heard(sound: Float32Array, part = 10) {
  const spare = Math.round(AROUND * HERTZ);
  const whole = new Float32Array(sound.length + 2 * spare);
  whole.set(sound, spare);
  const all = [];
  for (let at = 0; at < sound.length; at += part * HERTZ) {
    const long = Math.min(part * HERTZ, sound.length - at);
    all.push(onsetsOf(whole.subarray(at, at + long + 2 * spare), Math.floor((long * STEPS) / HERTZ)));
  }
  return joined(all);
}

/** Such sound as a file, by the bytes a WAV has. */
export function wavOf(sound: Float32Array, hertz: number): Buffer<ArrayBuffer> {
  const bytes = Buffer.alloc(44 + sound.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + sound.length * 2, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(hertz, 24);
  bytes.writeUInt32LE(hertz * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((value, i) => bytes.writeInt16LE(Math.round(32_767 * Math.max(-1, Math.min(1, value))), 44 + i * 2));
  return bytes;
}
export const framesIn = (seconds: readonly number[]): number[] => seconds.map((one) => Math.round(one * RATE));
