/**
 * The script and the captions as one thing, in the order they are said: under each sentence the captions that say it. They are
 * kept apart, as captions belong to a file and can be put right by hand, so here is worked out which belong together. Nothing
 * of it is saved.
 */
import { captionsIn, type Captioned } from './captions';
import { matched, plainWord, writtenIn } from './following';
import { endOf, type Project, type Shot } from './project';
import { itemsOf } from './shots';
import { sentencesOf } from './voice';

/** A part of what is said in a shot, with the captions that say it. */
export interface Strand {
  /** Where it is in the words of the shot. The space after it is of none. */
  readonly from: number;
  readonly to: number;
  /** When it is said, where that is known. */
  readonly at?: number;
  /** By their places among all captions. */
  readonly captions: readonly number[];
}
export type Woven =
  | {
      readonly shot: Shot;
      /** From when to when it is there, if it is on the timeline at all. */
      readonly at?: number;
      readonly ends?: number;
      readonly strands: readonly Strand[];
    }
  /** Captions of what is in no shot, between two that are. */
  | { readonly shot?: undefined; readonly captions: readonly number[] };

/** The shot that each caption is said in, if it is in one. */
function shotsOf(project: Project, captions: readonly Captioned[]): readonly (string | undefined)[] {
  const known = new Set(project.script?.map(({ id }) => id));
  const items = project.layers.flatMap(({ items }) =>
    items.filter(({ shot }) => shot !== undefined && known.has(shot)),
  );
  return captions.map(({ media, at }) => items.find((one) => 'media' in one.what && one.what.media === media && one.at <= at && at < endOf(one))?.shot); // prettier-ignore
}

/** Cuts what is said where a sentence begins that has captions of its own, and the one before it has too. */
export function strandsOf(says: string, captions: readonly string[]): readonly Omit<Strand, 'at'>[] {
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

/** All of the script, in its order, with the captions. Those of no shot come where they are said. */
export function woven(project: Project, captions: readonly Captioned[] = captionsIn(project)): readonly Woven[] {
  const shots = shotsOf(project, captions);
  const all: Woven[] = (project.script ?? []).map((shot) => {
    const items = itemsOf(project, shot.id);
    const mine = captions.flatMap((_, k) => (shots[k] === shot.id ? [k] : []));
    const at = items.length ? Math.min(...items.map((one) => one.at)) : undefined;
    const strands = strandsOf(shot.says, mine.map((k) => captions[k]!.says)).map((one, i): Strand => {
      const its = one.captions.map((k) => mine[k]!);
      const from = i ? captions[its[0]!]?.at : at;
      return { ...one, captions: its, ...(from === undefined ? {} : { at: from }) };
    }); // prettier-ignore
    return at === undefined ? { shot, strands } : { shot, at, ends: Math.max(...items.map(endOf)), strands };
  });
  for (const [k, { at }] of captions.entries()) {
    if (shots[k] !== undefined) continue;
    const before = all.findIndex((one) => (one.shot ? one.at : captions[one.captions[0]!]!.at)! > at);
    const i = before < 0 ? all.length : before;
    const last = all[i - 1];
    if (last && !last.shot) all[i - 1] = { captions: [...last.captions, k] };
    else all.splice(i, 0, { captions: [k] });
  }
  return all;
}
