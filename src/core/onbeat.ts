/**
 * The beats of the music in a project, by the frames of its video, for cuts to be put on. They belong to the file they were found
 * in, by their places there, so that a piece of music takes them along however it is moved, trimmed or made faster. What was
 * found goes in as no step of its own. That somebody counts twice or half as fast, or from another beat, is an edit.
 */
import type { Found } from './beats';
import { endOf, MOST_BEATS, PARTS, RATE, type Beats, type Item, type Media, type Project } from './project';

/** How many beats there are to a bar, and to four of them, which is as long as most tunes take to come round. */
export const BAR = 4;
export const ROUND = 16;
/** Nearer to each other than this, in hundredths of a frame, they are of no more use. */
const NEAREST = 6 * PARTS;

/** Whether a file can have beats: what is heard by itself, and is neither somebody speaking nor one short effect. */
const canHave = ({ heard, voice, cue }: Media) => heard && !voice && !cue;
/** Those on a sound layer that have not been listened to yet, or only by a version that heard no changes. */
export function unheard({ layers, media }: Project): readonly Media[] {
  const on = new Set(layers.flatMap(({ kind, items }) => (kind === 'sound' ? items.flatMap(({ what }) => ('speed' in what ? [what.media] : [])) : []))); // prettier-ignore
  return media.filter((one) => on.has(one.id) && !(one.beats && one.turns) && canHave(one));
}
/** What was found, which is in seconds, as a file has it. None at all is kept too, for it not to be listened to again. */
export function beatsFrom(found: Found | undefined, lasts: number): Beats {
  const at: number[] = [];
  for (const second of found?.at ?? []) {
    const place = Math.round(second * RATE * PARTS);
    if (place > (at.at(-1) ?? -1) && place <= lasts && at.length < MOST_BEATS) at.push(place);
  }
  return { at, bar: at.length ? Math.min(found!.bar, at.length - 1) : 0 };
}
/** Puts in what was found in some of its files. What a file has already is left, as somebody may have changed it. */
export function putHeard(
  project: Project,
  found: ReadonlyMap<string, Required<Pick<Media, 'beats' | 'turns'>>>,
): Project {
  const gets = (one: Media) => canHave(one) && !(one.beats && one.turns) && found.has(one.id);
  if (!project.media.some(gets)) return project;
  return {
    ...project,
    media: project.media.map((one) => {
      const its = gets(one) && found.get(one.id);
      return its ? { ...one, beats: one.beats ?? its.beats, turns: one.turns ?? its.turns } : one;
    }),
  };
}

const change = (project: Project, id: string, to: (beats: Beats) => Beats | undefined): Project => {
  const its = project.media.find((one) => one.id === id)?.beats;
  const beats = its?.at.length ? to(its) : undefined;
  return beats ? { ...project, media: project.media.map((one) => (one.id === id ? { ...one, beats } : one)) } : project;
};
/** One more between each two. */
export const twice = (project: Project, id: string): Project =>
  change(project, id, ({ at, bar }) => {
    const all = at.flatMap((place, i) => (i ? [Math.round((at[i - 1]! + place) / 2), place] : [place]));
    const near = all.some((place, i) => i > 0 && place - all[i - 1]! < NEAREST);
    return near || all.length > MOST_BEATS ? undefined : { at: all, bar: bar * 2 };
  });
/** Every other one, with that which begins a bar among them. */
export const half = (project: Project, id: string): Project =>
  change(project, id, ({ at, bar }) =>
    at.length < 2 * BAR ? undefined : { at: at.filter((_, i) => i % 2 === bar % 2), bar: bar >> 1 },
  );
/** Has each bar begin one beat later, and after the fourth time as it did. */
export const later = (project: Project, id: string): Project =>
  change(project, id, ({ at, bar }) => ({ at, bar: Math.min(at.length - 1, (bar + 1) % BAR) }));

/** How many there are to a minute, by the middle of how far they are apart, or nothing where there are none. */
export function rateOf({ at }: Beats): number | undefined {
  const apart = at.slice(1).map((place, i) => place - at[i]!).sort((a, b) => a - b); // prettier-ignore
  // Of those in the middle, as one alone is only known to a part of a frame.
  const some = apart.slice(apart.length >> 2, Math.ceil(apart.length * 0.75));
  return some.length ? (60 * RATE * PARTS * some.length) / some.reduce((sum, one) => sum + one, 0) : undefined;
}

export interface Beat {
  /** Which frame of the video it is heard at, or the nearest to it. */
  readonly at: number;
  /** How many beats it is from one like it: 1, or 4 where it begins a bar, or 16 where it begins four of them. */
  readonly each: 1 | 4 | 16;
}
/** Those that are heard in an item, in order. */
export function beatsOn({ media }: Pick<Project, 'media'>, item: Item): readonly Beat[] {
  const { what } = item;
  const its = what.kind === 'sound' ? media.find(({ id }) => id === what.media)?.beats : undefined;
  if (!its || what.kind !== 'sound') return [];
  const all: Beat[] = [];
  its.at.forEach((place, i) => {
    const at = item.at + Math.round((place - what.from) / what.speed);
    if (place < what.from || at > endOf(item)) return;
    const from = Math.abs(i - its.bar);
    all.push({ at, each: from % ROUND === 0 ? ROUND : from % BAR === 0 ? BAR : 1 });
  });
  return all;
}
