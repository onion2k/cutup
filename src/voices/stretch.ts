/**
 * Speech made faster or slower, as high as it was. It is taken apart into short pieces, which are laid over each other closer or
 * farther apart than they were, each from a little before or after its place, where it goes on best from the one before.
 */
import type { Said } from './openers';

/** How long a piece is, and how far from its place one may be taken, in seconds. The lowest voices swing 80 times in one. */
const [PIECE, ABOUT] = [0.03, 0.008];
/** How many moments are gone by at first, in looking for the best place. The best is then looked for beside that one. */
const COARSE = 6;

export function stretched(sound: Float32Array<ArrayBuffer>, speed: number, rate: number): Float32Array<ArrayBuffer> {
  if (speed === 1 || !sound.length) return sound;
  const half = Math.round((PIECE * rate) / 2);
  const about = Math.round(ABOUT * rate);
  const at = (i: number) => sound[i] ?? 0;
  /** How alike what is at two places is, for half a piece, whatever the loudness of the second. */
  const alike = (a: number, b: number, step: number) => {
    let [both, second] = [0, 1e-9];
    for (let i = 0; i < half; i += step) {
      const its = at(b + i);
      both += at(a + i) * its;
      second += its * its;
    }
    return both / Math.sqrt(second);
  };
  const best = (from: number, to: number, step: number, next: number) => {
    let [most, where] = [-Infinity, from];
    for (let i = from; i <= to; i += step) {
      const so = alike(next, i, step > 1 ? 3 : 1);
      if (so > most) [most, where] = [so, i];
    }
    return where;
  };
  const made = new Float32Array(Math.round(sound.length / speed));
  /** Where the last piece was from. The first is at the beginning of both. */
  let was = 0;
  for (let i = 0; i < Math.min(half, made.length); i++) made[i] = at(i);
  for (let to = half; to < made.length; to += half) {
    // What came right after the last piece in the sound is what goes on from it best, and it is laid over just that.
    const next = was + half;
    const place = Math.round(to * speed);
    const near = best(Math.max(0, place - about), place + about, COARSE, next);
    was = best(Math.max(0, near - COARSE), near + COARSE, 1, next);
    for (let i = 0; i < half && to + i < made.length; i++) {
      const share = 0.5 - 0.5 * Math.cos((Math.PI * i) / half);
      made[to + i] = at(next + i) * (1 - share) + at(was + i) * share;
    }
  }
  return made;
}

/** What was said, with its words, at another speed than it was said at. */
export function atSpeed({ sound, words }: Said, speed: number, rate: number): Said {
  const later = (when: number) => Math.round(when / speed);
  return {
    sound: stretched(sound, speed, rate),
    ...(words?.length ? { words: words.map((one) => ({ ...one, from: later(one.from), to: later(one.to) })) } : {}),
  };
}
