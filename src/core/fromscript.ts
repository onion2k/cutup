/**
 * Captions begun from what was written: the words of a script, or of a voice, cut into what is read at a glance and laid over
 * where somebody speaks. When each word is said is not known, so it is by how many letters there are, and by the silences,
 * which the ends of sentences are near. How right that is can only be seen, and what is not is put right by hand.
 */
import { letters, putCaptions } from './captions';
import { plainWord, writtenIn } from './following';
import {
  cutShort,
  LONGEST_CAPTION,
  MOST_CAPTIONS,
  PARTS,
  RATE,
  SPEEDS,
  type Caption,
  type Item,
  type Media,
  type Project,
} from './project';
import { silencesIn, type Hush } from './silences';
import { sentencesOf, speaks } from './voice';

/** How many letters of a caption are read at a glance: two lines, or one where the frame is wide. */
export const GLANCE = 42;
/** One as short as this goes with what is beside it, or it would be gone before it was read. */
const SHORT = 12;
/** A rest between two sentences, which is shorter than what is worth cutting out. */
const REST: Hush = { level: 0.1, least: 6, spare: 1 };
/** How far off the end of a sentence can be from a rest and still be taken to be it, in hundredths of a frame. */
const NEAR = RATE * PARTS;

/** Words shared out over as few captions as hold them, each with about as much. */
function evenly(text: string): string[] {
  const words = text.split(' ').flatMap((word) => {
    if (word.length <= LONGEST_CAPTION / 2) return [word];
    // No word at all, but writing that has no spaces.
    const all = [];
    for (let left = word; left; left = left.slice(all.at(-1)!.length)) all.push(cutShort(left, GLANCE) || left);
    return all;
  });
  const lines = [''];
  const few = Math.ceil(text.length / GLANCE);
  const most = text.length / few;
  for (const word of words) {
    const last = lines.at(-1)!;
    const longer = last ? `${last} ${word}` : word;
    // Over by half a word is nearer to even than short by a whole one.
    if (last && (longer.length > GLANCE || (lines.length < few && longer.length - word.length / 2 > most)))
      lines.push(word); // prettier-ignore
    else lines[lines.length - 1] = longer;
  }
  // One word left over by itself takes the last of the line before along.
  const [before, last] = [lines.at(-2)?.split(' ') ?? [], lines.at(-1)!];
  if (before.length > 2 && !last.includes(' ')) lines.splice(-2, 2, before.slice(0, -1).join(' '), `${before.at(-1)} ${last}`); // prettier-ignore
  return lines;
}
/** One caption's worth of what is said, and whether a sentence ends with it. */
interface Piece {
  readonly says: string;
  readonly stops: boolean;
}
/** Text as the captions it is to be: cut where a sentence ends, or else at a comma, or else between words. */
export function piecesOf(text: string): Piece[] {
  const all: Piece[] = [];
  const add = (says: string, stops: boolean) => {
    const last = all.at(-1);
    const both = last ? `${last.says} ${says}` : says;
    if (last?.stops && both.length <= GLANCE && Math.min(last.says.length, says.length) <= SHORT) all.pop();
    else return void all.push({ says, stops });
    all.push({ says: both, stops });
  };
  for (const sentence of sentencesOf(text)) {
    const parts: string[] = [];
    for (const one of sentence.length <= GLANCE ? [sentence] : sentence.split(/(?<=[,;:–—]["”’)]*)\s+/)) {
      const last = parts.at(-1);
      if (last !== undefined && last.length + 1 + one.length <= GLANCE) parts[parts.length - 1] = `${last} ${one}`;
      else parts.push(one);
    }
    const lines = parts.flatMap(evenly);
    lines.forEach((says, i) => add(says, i === lines.length - 1));
  }
  return all;
}

/** A stretch of a file. */
interface Stretch {
  readonly media: string;
  readonly from: number;
  readonly to: number;
}
/** What is left of a stretch without some others. */
const less = (one: Stretch, others: readonly Stretch[]): Stretch[] =>
  others.reduce<Stretch[]>(
    (left, { media, from, to }) =>
      left.flatMap((its) => {
        if (its.media !== media || from >= its.to || to <= its.from) return [its];
        return [
          { ...its, to: from },
          { ...its, from: to },
        ].filter((part) => part.to > part.from);
      }),
    [one],
  );
function grouped<T>(all: readonly T[], by: (one: T) => string): ReadonlyMap<string, readonly T[]> {
  const groups = new Map<string, T[]>();
  for (const one of all) groups.set(by(one), [...(groups.get(by(one)) ?? []), one]);
  return groups;
}
/** What one part of the script says, and where that is heard: in order, and in pieces where it was cut. */
interface Take {
  readonly says: string;
  readonly over: readonly Stretch[];
}

/** How long a caption goes on being there after its last word, where the next is not there yet, in hundredths of a frame. */
const LINGERS = (RATE * PARTS) / 2;
/** With less than this between two there is none, which would be seen as a blink. */
const BLINK = 10 * PARTS;
/** Pieces at just the times that their words are said, or nothing where those are not known of every one of them. */
function timed(
  pieces: readonly Piece[],
  over: readonly Stretch[],
  media: Project['media'],
): (Caption & { readonly media: string })[] | undefined {
  const [one, more] = over;
  if (!one || more) return undefined;
  // Those that are heard for the most part. An item has whole frames alone, so that the last word of a voice can go on past it.
  const heard = (media.find(({ id }) => id === one.media)?.words ?? []).filter(({ from, to }) => from + to >= 2 * one.from && from + to < 2 * one.to); // prettier-ignore
  const said = (words: readonly string[]) => words.map(plainWord).filter(Boolean);
  const all = pieces.map(({ says }) => said(writtenIn(says)));
  const known = heard.filter(({ says }) => plainWord(says));
  if (!known.length || all.flat().join(' ') !== said(known.map(({ says }) => says)).join(' ')) return undefined;
  let so = 0;
  const spans = all.map(({ length }) => {
    const [first, last] = [known[so], known[(so += length) - 1]];
    return first && last && { from: first.from, to: last.to };
  });
  return pieces.flatMap(({ says }, i) => {
    const its = spans[i];
    if (!its) return [];
    const next = spans.slice(i + 1).find(Boolean)?.from ?? one.to;
    return [{ media: one.media, says, from: Math.max(one.from, its.from), to: Math.min(next, its.to + LINGERS) }];
  });
}

/** Where captions would begin from: each item that somebody speaks in, by what is known of its words. */
function takesOf(project: Project): Take[] {
  const files = new Map(project.media.map((one) => [one.id, one]));
  const heard = ({ volume }: Item, { heard }: Media) => !heard || (typeof volume === 'number' ? volume > 0 : volume.some(({ value }) => value > 0)); // prettier-ignore
  const all = project.layers.flatMap(({ kind, items, under }) =>
    items.flatMap((item) => {
      const { what } = item;
      const file = 'speed' in what ? files.get(what.media) : undefined;
      if (!file || !('speed' in what) || !heard(item, file)) return [];
      const over = { media: file.id, from: what.from, to: Math.min(file.lasts, what.from + item.lasts * what.speed) };
      return over.to > over.from ? [{ item, kind, under, file, over }] : [];
    }),
  );
  all.sort((a, b) => a.item.at - b.item.at);
  /** What is taken by one before is not said again by the next. */
  const taken: Stretch[] = [];
  const free = (over: readonly Stretch[]) =>
    over.flatMap((one) => {
      const left = less(one, taken);
      taken.push(...left);
      return left;
    });

  const script = (project.script ?? []).filter(speaks);
  const shots = new Map(script.map((shot) => [shot.id, shot]));
  const voices = all.filter(({ file }) => file.voice);
  const linked = all.filter(({ item, file }) => !file.voice && item.shot !== undefined && shots.has(item.shot));
  if (voices.length || linked.length) {
    // A shot that is heard by itself is not to be said by its picture as well.
    const said = new Set([...voices, ...linked.filter(({ kind }) => kind === 'sound')].map(({ item }) => item.shot));
    const spoken = linked.filter(({ item, kind }) => kind === 'sound' || !said.has(item.shot));
    const together = grouped(spoken, ({ item, file }) => `${item.shot} ${file.id}`);
    return [
      ...voices.flatMap(({ over, file }) =>
        file.voice!.parts.flatMap(({ says, ends }, i, parts): Take[] => {
          const [from, to] = [Math.max(over.from, parts[i - 1]?.ends ?? 0), Math.min(over.to, ends)];
          return to > from ? [{ says, over: [{ ...over, from, to }] }] : [];
        }),
      ),
      ...[...together.values()].map((pieces) => ({ says: shots.get(pieces[0]!.item.shot!)!.says, over: pieces.map(({ over }) => over) })), // prettier-ignore
    ].map(({ says, over }) => ({ says, over: free(over) }));
  }
  // Nothing says what is said where, so it is taken to be all of it, from the first clip to the last.
  const clips = all.filter(({ kind }) => kind === 'picture');
  const over = (clips.length ? clips : all.filter(({ under }) => under === undefined)).map((one) => one.over);
  return script.length ? [{ says: script.map(({ says }) => says).join('\n'), over: free(over) }] : [];
}

/** The files that captions would be begun in, whose loudness is to be known by then. */
export const filesToHear = (project: Project): readonly string[] => [
  ...new Set(takesOf(project).flatMap(({ over }) => over.map(({ media }) => media))),
];

/** The stretches without what is silent in them, or as they are where that is all of it. */
function spokenIn(
  over: readonly Stretch[],
  loud: (media: string) => ArrayLike<number> | undefined,
): readonly Stretch[] {
  // prettier-ignore
  const all = over.flatMap((one): Stretch[] => {
    const its = loud(one.media);
    const lasts = Math.floor((one.to - one.from) / PARTS);
    if (!its || !lasts) return [one];
    // As an item of the file as it is, each of whose frames is one of the file.
    const what = { kind: 'sound', media: one.media, from: one.from, speed: SPEEDS.usual } as const;
    const quiet = silencesIn({ what, lasts } as Item, its, REST).map(({ from, to }) => ({ media: one.media, from: one.from + from * PARTS, to: to === lasts ? one.to : one.from + to * PARTS })); // prettier-ignore
    return less(one, quiet);
  });
  return all.length ? all : over;
}

/** Lays pieces over where somebody speaks, one after another. */
function laid(pieces: readonly Piece[], over: readonly Stretch[]): (Caption & { readonly media: string })[] {
  /** Where each stretch begins, in what is spoken alone, and last of all where that ends. */
  const starts = [0];
  for (const { from, to } of over) starts.push(starts.at(-1)! + to - from);
  const whole = starts.at(-1)!;
  const sizes = pieces.map(({ says }) => letters(says) + 1);
  const sum = sizes.reduce((all, one) => all + one, 0);
  let so = 0;
  const wanted = [0, ...sizes.map((size) => (whole * (so += size)) / sum)];

  // The ends of sentences that a rest is near are put there, and all between two of those goes along.
  const fixed: [i: number, to: number][] = [[0, 0]];
  const rests = starts.slice(1, -1);
  pieces.forEach(({ stops }, k) => {
    if (!stops || k === pieces.length - 1) return;
    const [i, at] = [k + 1, wanted[k + 1]!];
    const near = rests.filter((rest) => rest > fixed.at(-1)![1] && Math.abs(rest - at) <= NEAR);
    if (near.length) fixed.push([i, near.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a))]);
  });
  fixed.push([pieces.length, whole]);
  const ends = wanted.map((at, i) => {
    const k = Math.max(
      1,
      fixed.findIndex(([other]) => other >= i),
    );
    const [[i0, to0], [i1, to1]] = [fixed[k - 1]!, fixed[k]!];
    const [a, b] = [wanted[i0]!, wanted[i1]!];
    return b > a ? to0 + ((at - a) * (to1 - to0)) / (b - a) : to1;
  });

  return pieces.flatMap(({ says }, i) => {
    const [a, b] = [ends[i]!, ends[i + 1]!];
    // It is of the file that most of it is in, and in no other.
    const middle = (a + b) / 2;
    const its =
      over[
        Math.max(
          0,
          starts.findLastIndex((start) => start <= middle && start < whole),
        )
      ]!;
    const mine = over.map((one, k) => ({ ...one, start: starts[k]! })).filter(({ media }) => media === its.media);
    // It begins after a rest that it is at, and ends before one.
    const first = mine.find(({ start, from, to }) => a < start + to - from) ?? mine.at(-1)!;
    const last = mine.findLast(({ start }) => b > start) ?? mine[0]!;
    const from = Math.round(Math.max(first.from, first.from + a - first.start));
    const to = Math.round(Math.min(last.to, last.from + b - last.start));
    return to > from ? [{ media: its.media, says, from, to }] : [];
  });
}

/**
 * Has captions for all that is known to be said, in place of those that were there. `loud` is how loud a file is at each of
 * its frames, where that is known. Where there are more of them than a file can have, nothing is changed. With `only`, it is of
 * those files alone.
 */
export function begun(
  project: Project,
  loud: (media: string) => ArrayLike<number> | undefined,
  only?: ReadonlySet<string>,
): Project {
  const takes = takesOf(project).flatMap(({ says, over }) => {
    const its = only ? over.filter(({ media }) => only.has(media)) : over;
    return its.length ? [{ says, over: its }] : [];
  });
  const fresh = takes.flatMap(({ says, over }) => {
    const pieces = piecesOf(says);
    return pieces.length ? (timed(pieces, over, project.media) ?? laid(pieces, spokenIn(over, loud))) : [];
  });
  let next = project;
  for (const [media, own] of grouped(fresh, (one) => one.media)) {
    const over = [...takes.flatMap((take) => take.over), ...own].filter((one) => one.media === media);
    const was = project.media.find(({ id }) => id === media)!.captions ?? [];
    const left = was.filter(({ from, to }) => !over.some((one) => one.from < to && from < one.to));
    const all = [...left, ...own.map(({ says, from, to }) => ({ says, from, to }))].sort((a, b) => a.from - b.from);
    // One that goes on over what was cut out of it can reach into that.
    const apart = all.map((one, i) => {
      const next = all[i + 1]?.from ?? Infinity;
      return { ...one, to: next - one.to < BLINK ? next : one.to };
    });
    const good = apart.filter(({ from, to }) => to > from);
    if (good.length > MOST_CAPTIONS) return project;
    next = putCaptions(next, media, good);
  }
  return next;
}
