/**
 * What is worth a look before a video is saved, as it would be seen by everybody but whoever made it: nothing to see for a
 * while, a part of the script that is not in it, a shot that goes on after its words.
 * What only a picture of it tells is found by `drawnChecks`, of moments that the page has drawn. None of it is wrong for certain, so it is said and never put right by itself.
 */
import { heardIn, layersAt, captionShown, type Seen } from './at';
import { captionsIn } from './captions';
import { endOf, lengthOf, overlapAt, RATE, type Project } from './project';
import { speaks, voiceOf } from './voice';

/** Less than this of nothing, in frames, is seen as a blink. */
const BLINK = 6;
/** Longer than this with nothing to hear in a shot that is spoken, in frames, sounds as if something had gone wrong. A guess. */
const HUSH = 1.5 * RATE;
/** How much of a caption can lie over a picture before it is said. A guess too. */
const OVER = 0.1;
/** As much of the frame as this is all of it: a picture that covers it is meant to have captions on it, and what is bare besides is not said. */
const ALL = 0.95;
/** The most moments that are drawn to be looked at. */
const MOST = 40;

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
/** Stretches in shots with a voice in which nothing at all is heard, music neither, each from a frame up to another. */
export function hushesIn(project: Project): readonly { readonly from: number; readonly to: number }[] {
  const heard = heardIn(project).filter(({ volume }) => volume !== 0).sort((a, b) => a.at - b.at); // prettier-ignore
  const all: { from: number; to: number }[] = [];
  for (const { kind, items } of project.layers) {
    if (kind !== 'picture') continue;
    items.forEach((item, i) => {
      if (item.shot === undefined || !voiceOf(project, item.shot)) return;
      // Up to where the next begins to come, which is a pause between two things and not in one.
      const ends = endOf(item) - overlapAt(items, i + 1);
      let from = item.at + overlapAt(items, i);
      for (const one of [...heard, { at: ends, lasts: 0 }]) {
        const to = Math.min(one.at, ends);
        if (to - from > HUSH && !all.some((was) => was.from < to && from < was.to)) all.push({ from, to });
        from = Math.max(from, one.at + one.lasts);
      }
    });
  }
  return all.sort((a, b) => a.from - b.from);
}

/** What is to be drawn to find out how one item lies: all there is then but the caption, that item alone, and the caption. */
export interface Moment {
  readonly at: number;
  readonly all: readonly Seen[];
  readonly alone: readonly Seen[];
  readonly caption?: Seen;
}
/** A moment for each picture and clip while nothing else is becoming it, and as something is said where that is so. */
export function momentsOf(project: Project): readonly Moment[] {
  const captions = captionsIn(project);
  const moments = project.layers.flatMap(({ kind, items }) =>
    items.flatMap((item, i): Moment[] => {
      if (kind !== 'picture' || item.what.kind === 'title') return [];
      const [from, to] = [item.at + overlapAt(items, i), endOf(item) - overlapAt(items, i + 1)];
      if (to <= from) return [];
      const said = captions.find(({ at, ends }) => at < to && ends > from);
      const at = Math.floor((Math.max(from, said?.at ?? from) + Math.min(to, said?.ends ?? to) - 1) / 2);
      const all = layersAt(project, at);
      const one = captionShown(project, at);
      return [
        {
          ...{ at, all },
          alone: all.filter((seen) => 'one' in seen && seen.one.item === item.id),
          // As it lies once it has come.
          ...(one
            ? { caption: { layer: 'captions', one: { ...one, arriving: undefined, following: undefined } } }
            : {}),
        },
      ];
    }),
  );
  return moments.filter((_, i) => moments.length <= MOST || Math.floor((i * MOST) / moments.length) !== Math.floor(((i - 1) * MOST) / moments.length)); // prettier-ignore
}
/** For each dot of a moment whether anything covers it. */
export interface Drawn {
  readonly at: number;
  readonly all: readonly boolean[];
  readonly alone: readonly boolean[];
  readonly caption?: readonly boolean[];
}
/** What is worth a look of moments that were drawn, each kind said once. */
export function drawnChecks(drawn: readonly Drawn[]): readonly Check[] {
  const share = (all: readonly boolean[]) => all.filter(Boolean).length / Math.max(1, all.length);
  const bare = drawn.filter(({ all }) => share(all) < ALL);
  const over = drawn.filter(({ alone, caption }) => {
    if (!caption || share(alone) >= ALL) return false;
    const on = caption.flatMap((is, i) => (is ? [alone[i]!] : []));
    return share(on) > OVER;
  });
  const times = (all: readonly Drawn[]) => (all.length > 1 ? ` ${all.length} times` : '');
  return [
    ...(over.length ? [{ words: `The captions lie over the picture${times(over)}.`, at: over[0]!.at }] : []), // prettier-ignore
    ...(bare.length ? [{ words: `There is black round the picture${times(bare)}, as nothing covers all of the frame.`, at: bare[0]!.at }] : []), // prettier-ignore
  ];
}
export interface Check {
  readonly words: string;
  /** Where it is, where it is somewhere. */
  readonly at?: number;
  /** Whether it is put right in the script. */
  readonly script?: true;
}
export function checksOf(project: Project): readonly Check[] {
  const [gaps, hushes, out] = [gapsIn(project), hushesIn(project), leftOut(project)];
  const [longest, quiet] = [gaps, hushes].map((all) => all.toSorted((a, b) => b.to - b.from - (a.to - a.from))[0]);
  const seconds = (frames: number) => `${(frames / RATE).toFixed(1)} s`;
  return [
    ...(out.length ? [{ words: out.length === 1 ? `Shot ${out[0]} of the script is not in it.` : `Shots ${out.slice(0, -1).join(', ')} and ${out.at(-1)} of the script are not in it.`, script: true as const }] : []), // prettier-ignore
    ...(longest ? [{ words: gaps.length === 1 ? `The picture is black for ${seconds(longest.to - longest.from)}.` : `The picture is black ${gaps.length} times, for ${seconds(longest.to - longest.from)} at most.`, at: longest.from }] : []), // prettier-ignore
    ...(quiet ? [{ words: hushes.length === 1 ? `Nothing is heard for ${seconds(quiet.to - quiet.from)} in a shot that is spoken.` : `Nothing is heard ${hushes.length} times in shots that are spoken, for ${seconds(quiet.to - quiet.from)} at most.`, at: quiet.from }] : []), // prettier-ignore
    ...(lengthOf(project) && isSilent(project) ? [{ words: 'There is no sound in it.' }] : []),
  ];
}
