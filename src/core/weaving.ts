/**
 * The script and the captions as one thing, in the order they are said: under each sentence the captions that say it, and beside
 * it what comes on the screen meanwhile. They are
 * kept apart, as captions belong to a file and can be put right by hand, so here is worked out which belong together. Nothing
 * of it is saved.
 */
import { backdropsIn, isWaiting, placesIn } from './backdrop';
import { captionsIn, type Captioned } from './captions';
import { matched, plainWord, writtenIn } from './following';
import { endOf, RATE, type Project, type Shot } from './project';
import { itemsOf, mainOf } from './shots';
import { sentencesOf } from './voice';

/** Something that is on the screen, for as long as it is there. */
export interface Sight {
  /** Its item. The background behind a voice is none. */
  readonly item?: string;
  readonly kind: 'video' | 'image' | 'card' | 'background' | 'empty';
  readonly at: number;
  readonly lasts: number;
  /** That it lies over another, and is not what the video goes on with. */
  readonly over?: true;
  /** That it has effects on it. */
  readonly changed?: true;
  /** By which transition it comes. */
  readonly by?: string;
}
/** A part of what is said in a shot, with the captions that say it. */
export interface Strand {
  /** Where it is in the words of the shot. The space after it is of none. */
  readonly from: number;
  readonly to: number;
  /** When it is said, where that is known. */
  readonly at?: number;
  /** By their places among all captions. */
  readonly captions: readonly number[];
  /** What comes on the screen while it is said. */
  readonly sights: readonly Sight[];
}
export type Woven =
  | {
      readonly shot: Shot;
      /** From when to when it is there, if it is on the timeline at all. */
      readonly at?: number;
      readonly ends?: number;
      readonly strands: readonly Strand[];
    }
  /** What is in no shot, between two that are: captions, or one thing on the screen. */
  | { readonly shot?: undefined; readonly captions: readonly number[]; readonly sights: readonly Sight[] };

/** The shot that each caption is said in, if it is in one. */
function shotsOf(project: Project, captions: readonly Captioned[]): readonly (string | undefined)[] {
  const known = new Set(project.script?.map(({ id }) => id));
  const items = project.layers.flatMap(({ items }) =>
    items.filter(({ shot }) => shot !== undefined && known.has(shot)),
  );
  return captions.map(({ media, at }) => items.find((one) => 'media' in one.what && one.what.media === media && one.at <= at && at < endOf(one))?.shot); // prettier-ignore
}

/** Cuts what is said where a sentence begins that has captions of its own, and the one before it has too. */
export function strandsOf(says: string, captions: readonly string[]): readonly Omit<Strand, 'at' | 'sights'>[] {
  const all = { from: 0, to: says.length, captions: captions.map((_, i) => i) };
  const places = [...says.matchAll(/\S+/g)].map((one) => ({ from: one.index, to: one.index + one[0].length }));
  const sentences = sentencesOf(says).map((one) => writtenIn(one).length);
  if (sentences.length < 2 || captions.length < 2 || sentences.reduce((a, b) => a + b, 0) !== places.length)
    return [all];
  const words = captions.flatMap((one, caption) => writtenIn(one).map((word) => ({ word: plainWord(word), caption })));
  const its = matched(writtenIn(says).map(plainWord), words.map(({ word }) => word)); // prettier-ignore
  /** The first word of the script that each caption says. */
  const first = new Map<number, number>();
  for (const [i, j] of its) if (!first.has(words[j]!.caption)) first.set(words[j]!.caption, i);
  const strands: { from: number; to: number; captions: number[] }[] = [];
  let [word, next] = [0, 0];
  for (const many of sentences) {
    const end = word + many;
    const mine: number[] = [];
    // One that says nothing of the script goes with the one before it.
    while (next < captions.length && (first.get(next) ?? -1) < end) mine.push(next++);
    const last = strands.at(-1);
    if (last && (!mine.length || !last.captions.length)) {
      last.to = places[end - 1]!.to;
      last.captions.push(...mine);
    } else strands.push({ from: places[word]!.from, to: places[end - 1]!.to, captions: mine });
    word = end;
  }
  strands.at(-1)!.captions.push(...all.captions.slice(next));
  // What is typed before the first word, or after the last, is still of it.
  strands[0]!.from = 0;
  strands.at(-1)!.to = says.length;
  return strands;
}

/** All that is on the screen, with the shot of the script it is for. */
function sightsIn(project: Project): readonly { readonly sight: Sight; readonly shot?: string }[] {
  const known = new Set(project.script?.map(({ id }) => id));
  const main = mainOf(project);
  const items = project.layers.flatMap((layer) =>
    layer.kind !== 'picture' ? [] : layer.items.map((one) => {
      const media = 'media' in one.what ? one.what.media : undefined;
      const kind = one.what.kind === 'empty' ? 'empty' : media === undefined ? 'card' : project.media.find(({ id }) => id === media)?.kind === 'image' ? 'image' : 'video'; // prettier-ignore
      const sight: Sight = {
        ...{ item: one.id, kind, at: one.at, lasts: one.lasts },
        ...(layer === main ? {} : { over: true }),
        ...(one.effects.length ? { changed: true } : {}),
        ...(one.transition ? { by: one.transition.id } : {}),
      };
      return { sight, ...(one.shot !== undefined && known.has(one.shot) ? { shot: one.shot } : {}) };
    })); // prettier-ignore
  const shots = (project.script ?? []).flatMap(({ id }) => {
    const its = itemsOf(project, id);
    return its.length ? [{ id, at: Math.min(...its.map((one) => one.at)), ends: Math.max(...its.map(endOf)) }] : [];
  });
  const at = (frame: number) => shots.findLast((one) => one.at <= frame && frame < one.ends)?.id;
  const inShot = (shot: string | undefined) => (shot === undefined ? {} : { shot });
  // One background can go on behind several shots, and is said for each, but not for the moment before the first.
  // An empty place is one thing on the screen already.
  const places = placesIn(project);
  const behind = backdropsIn(project).filter((one) => !isWaiting(places, one)).flatMap(({ from, to }) => {
    const cuts = [from, ...new Set(shots.map((one) => one.at).filter((one) => one - from >= RATE / 2 && one < to).sort((a, b) => a - b))];
    return cuts.map((one, i) => {
      const ends = cuts[i + 1] ?? to;
      const its = at(one) ?? shots.find((shot) => shot.at > one && shot.at < ends)?.id;
      return { sight: { kind: 'background', at: one, lasts: ends - one } as const, ...inShot(its) };
    });
  }); // prettier-ignore
  return [
    // What lies over a shot is of it, whoever put it there.
    ...items.map((one) => (one.sight.over && !one.shot ? { ...one, ...inShot(at(one.sight.at)) } : one)),
    ...behind,
  ].sort((a, b) => a.sight.at - b.sight.at);
}

/** All of the script, in its order, with the captions and what is seen. What is of no shot comes where it is in the video. */
export function woven(project: Project, captions: readonly Captioned[] = captionsIn(project)): readonly Woven[] {
  const shots = shotsOf(project, captions);
  const sights = sightsIn(project);
  const all: Woven[] = (project.script ?? []).map((shot) => {
    const items = itemsOf(project, shot.id);
    const mine = captions.flatMap((_, k) => (shots[k] === shot.id ? [k] : []));
    const at = items.length ? Math.min(...items.map((one) => one.at)) : undefined;
    const cut = strandsOf(shot.says, mine.map((k) => captions[k]!.says)).map((one, i) => {
      const its = one.captions.map((k) => mine[k]!);
      const from = i ? captions[its[0]!]?.at : at;
      return { ...one, captions: its, ...(from === undefined ? {} : { at: from }) };
    }); // prettier-ignore
    const seen = sights.flatMap((one) => (one.shot === shot.id ? [one.sight] : []));
    const during = (one: Sight) => Math.max(0, cut.findLastIndex(({ at }) => at !== undefined && at <= one.at)); // prettier-ignore
    const strands: readonly Strand[] = cut.map((one, i) => ({
      ...one,
      sights: seen.filter((its) => during(its) === i),
    }));
    return at === undefined ? { shot, strands } : { shot, at, ends: Math.max(...items.map(endOf)), strands };
  });
  const when = (one: Woven) => one.shot ? one.at : (one.sights[0]?.at ?? captions[one.captions[0]!]!.at); // prettier-ignore
  const put = (one: Woven & { readonly shot?: undefined }, at: number) => {
    const before = all.findIndex((other) => when(other)! > at);
    const i = before < 0 ? all.length : before;
    const last = all[i - 1];
    if (one.captions.length && last && !last.shot && !last.sights.length)
      all[i - 1] = { captions: [...last.captions, ...one.captions], sights: [] }; // prettier-ignore
    else all.splice(i, 0, one);
  };
  for (const { sight, shot } of sights) if (shot === undefined) put({ captions: [], sights: [sight] }, sight.at);
  for (const [k, { at }] of captions.entries()) if (shots[k] === undefined) put({ captions: [k], sights: [] }, at);
  return all;
}
