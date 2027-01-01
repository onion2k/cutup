/** Chance that comes out the same for the same seed. */
export interface Random {
  /** From 0 up to 1. */
  (): number;
}
export function randomFrom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (random: Random, least: number, most: number) =>
  least + Math.floor(random() * (most - least + 1));
export const oneOf = <T>(random: Random, all: readonly T[]): T => all[Math.floor(random() * all.length)]!;

/** How long so many seeds may take before they are called stuck, in milliseconds. A busy machine takes several times as long as a quiet one, and that is no fault found. */
export const timeFor = (first: number, last: number): number => Math.max(60_000, (last - first + 1) * 250);
