/**
 * What is worth a look before a video is saved, as it would be seen by everybody but whoever made it: nothing to see for a
 * while, a part of the script that is not in it. None of it is wrong for certain, so it is said and never put right by itself.
 */
import { endOf, lengthOf, RATE, type Project } from './project';
import { speaks } from './voice';

/** Less than this of nothing, in frames, is seen as a blink. */
const BLINK = 6;

/** Stretches of the video where there is nothing to see, each from a frame up to another. */
export function gapsIn(project: Project): readonly { readonly from: number; readonly to: number }[] {
  const all = project.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items : []));
  const gaps = [];
  let seen = 0;
  for (const one of [...all].sort((a, b) => a.at - b.at)) {
    if (one.at - seen >= BLINK) gaps.push({ from: seen, to: one.at });
    seen = Math.max(seen, endOf(one));
  }
  const ends = lengthOf(project);
  if (ends - seen >= BLINK) gaps.push({ from: seen, to: ends });
  return gaps;
}
/** The shots that are written and are nowhere in the video, by their numbers from 1. */
export function leftOut(project: Project): readonly number[] {
  const there = new Set(project.layers.flatMap(({ items }) => items.map(({ shot }) => shot)));
  return (project.script ?? []).flatMap((shot, i) => (speaks(shot) && !there.has(shot.id) ? [i + 1] : []));
}
/** Whether there is anything to hear in all of it. */
export const isSilent = ({ layers, media }: Project): boolean =>
  !layers.some(
    ({ items }) =>
    items.some(({ what, volume }) => 'speed' in what && volume !== 0 && !!media.find(({ id }) => id === what.media)?.heard), // prettier-ignore
  );
export interface Check {
  readonly words: string;
  /** Where it is, where it is somewhere. */
  readonly at?: number;
  /** Whether it is put right in the script. */
  readonly script?: true;
}
export function checksOf(project: Project): readonly Check[] {
  const [gaps, out] = [gapsIn(project), leftOut(project)];
  const longest = gaps.toSorted((a, b) => b.to - b.from - (a.to - a.from))[0];
  const seconds = (frames: number) => `${(frames / RATE).toFixed(1)} s`;
  return [
    ...(out.length ? [{ words: out.length === 1 ? `Shot ${out[0]} of the script is not in it.` : `Shots ${out.slice(0, -1).join(', ')} and ${out.at(-1)} of the script are not in it.`, script: true as const }] : []), // prettier-ignore
    ...(longest ? [{ words: gaps.length === 1 ? `The picture is black for ${seconds(longest.to - longest.from)}.` : `The picture is black ${gaps.length} times, for ${seconds(longest.to - longest.from)} at most.`, at: longest.from }] : []), // prettier-ignore
    ...(lengthOf(project) && isSilent(project) ? [{ words: 'There is no sound in it.' }] : []),
  ];
}
