/**
 * A shot that is read again by another voice, or at another speed, in a video that is laid out already. The same words then
 * come at other moments, and everything that was put by them has to go along, or the pictures would be over before what is
 * said of them, and the captions would be of a file that is gone. So the time of the whole video is drawn out, or in, where the
 * voice is, word by word, and whatever is on the timeline goes by that: it begins and ends at the word that it did.
 */
import { isThroughout } from './appearing';
import { paced, put } from './edits';
import { matched, plainWord, wordsWithin } from './following';
import {
  endOf,
  footageOf,
  LONGEST,
  overlapAt,
  PARTS,
  SPEEDS,
  type Caption,
  type Item,
  type Layer,
  type Media,
  type Project,
  type Voice,
} from './project';
import { picturesEnd } from './tools';
import { isVoice, letGo, ME, plain, voiceOf } from './voice';

/** Where one moment came to be: of a file, or of the video. */
type Knot = readonly [was: number, is: number];
/** Those that go forward, in both, by which any moment can be looked up. */
function forward(all: readonly Knot[]): readonly Knot[] {
  const next: Knot[] = [];
  for (const [was, is] of all) {
    const last = next.at(-1);
    if (!last || was > last[0]) next.push([was, Math.max(is, last?.[1] ?? -Infinity)]);
  }
  return next;
}
/** Where a moment came to be. What is before the first knot, or after the last, is as far from it as it was. */
function along(knots: readonly Knot[], at: number): number {
  const i = knots.findIndex(([was]) => was >= at);
  if (i < 0) return at + knots.at(-1)![1] - knots.at(-1)![0];
  const [was, is] = knots[i]!;
  if (!i) return at + is - was;
  const [from, to] = knots[i - 1]!;
  return to + ((is - to) * (at - from)) / (was - from);
}

/** Where each moment of what was read came to be in what is read now: by its words, and by its sentences where those are not known. */
function between(was: Media, is: Media, words: readonly Caption[]): readonly Knot[] {
  const [before, after] = [was.words ?? [], words];
  const its = matched(before.map(({ says }) => plainWord(says)), after.map(({ says }) => plainWord(says))); // prettier-ignore
  const all: Knot[] = [...its].flatMap(([i, k]) => [
    [before[i]!.from, after[k]!.from],
    [before[i]!.to, after[k]!.to],
  ]);
  const [old, now] = [was.voice!.parts, is.voice!.parts];
  if (old.length === now.length) old.forEach(({ ends }, i) => all.push([ends, now[i]!.ends]));
  all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const inside = all.filter(([a, b]) => a > 0 && a < was.lasts && b > 0 && b < is.lasts);
  return forward([[0, 0], ...inside, [was.lasts, is.lasts]]);
}

/** Captions where their words are now, each there for a frame at least, in their order and within so long a file. */
function carried(captions: readonly Caption[], knots: readonly Knot[], lasts: number): readonly Caption[] {
  const all = captions.map((one) => ({ ...one, from: Math.round(along(knots, one.from)), to: Math.round(along(knots, one.to)) })); // prettier-ignore
  all.forEach((one, i) => {
    one.from = Math.max(one.from, all[i - 1]?.to ?? 0);
    one.to = Math.max(one.to, one.from + PARTS);
  });
  for (let i = all.length - 1; i >= 0; i--) {
    const one = all[i]!;
    one.to = Math.min(one.to, all[i + 1]?.from ?? lasts);
    one.from = Math.min(one.from, one.to - PARTS);
  }
  return all.filter(({ from }) => from >= 0);
}

/** The pieces of a voice, each saying what it did, and where every moment of the video came to be by that. */
function said(items: readonly Item[], file: Media, knots: readonly Knot[]) {
  const all: Item[] = [];
  const moments: Knot[] = [];
  items.forEach((one, i) => {
    if (one.what.kind !== 'sound') return;
    const { from, speed } = one.what;
    const [before, last] = [items[i - 1], all.at(-1)];
    const till = from + one.lasts * speed;
    // One that went on from where that before it was cut goes on doing so, or a little would be heard twice.
    const on = before?.what.kind === 'sound' && before.what.from + before.lasts * before.what.speed === from && last?.what.kind === 'sound'; // prettier-ignore
    const begins = Math.min(file.lasts - speed, on ? last.what.from + last.lasts * last.what.speed : Math.round(along(knots, from))); // prettier-ignore
    const what = { ...one.what, media: file.id, from: Math.max(0, begins) };
    const lasts = Math.max(1, Math.min(footageOf(what, [file]), Math.round((along(knots, till) - what.from) / speed)));
    const second = all.at(-2);
    // As far from each other as they were, but never past one another, as those that fade into each other have less for that now.
    const at = last
      ? Math.max(last.at, endOf(last) + Math.max(one.at - endOf(before!), -lasts), second ? endOf(second) : 0)
      : one.at;
    all.push({ ...paced(one, lasts / one.lasts, lasts), at, what });
    const its = knots.filter(([was]) => was > from && was < till);
    moments.push([one.at, at]);
    for (const [was, is] of its) moments.push([one.at + (was - from) / speed, Math.min(at + lasts, at + Math.max(0, is - what.from) / speed)]); // prettier-ignore
    moments.push([endOf(one), at + lasts]);
  });
  return { all, moments: forward(moments.sort((a, b) => a[0] - b[0] || a[1] - b[1])) };
}

/**
 * An item that is there for longer, or not so long. A clip goes on as fast as it did, and shows more of its file, or less. Where
 * there is not enough of that, or where the next is a later piece of the same clip, it goes slower, and as fast as before once
 * there is enough again. Up to a piece that goes right on from it, it always shows all there is, or it would leap there.
 */
function lengthened(project: Project, item: Item, lasts: number, next?: Item): Item {
  if (lasts === item.lasts) return item;
  const { what } = item;
  if (what.kind === 'title') {
    const card = paced(item, lasts / item.lasts, lasts);
    const { appears } = what;
    if (!appears?.whole || !isThroughout(appears.id)) return card;
    // Its parts go on in each other as they did.
    const gone = Math.round(((appears.gone ?? 0) * lasts) / item.lasts);
    const whole = Math.max(gone + lasts, Math.round((appears.whole * lasts) / item.lasts));
    return { ...card, what: { ...what, appears: { ...appears, whole, ...(gone ? { gone } : {}) } } };
  }
  if (what.kind === 'image') return paced(item, lasts / item.lasts, lasts);
  const till = what.from + item.lasts * what.speed;
  const goesOn = next && 'speed' in next.what && next.what.media === what.media && next.what.from >= till;
  const most = goesOn ? next.what.from : (project.media.find(({ id }) => id === what.media)?.lasts ?? 0);
  const all = Math.floor((most - what.from) / lasts);
  const near = most - till < 2 * what.speed;
  const leads = goesOn && near;
  const wanted = near && lasts < item.lasts ? Math.max(what.speed, SPEEDS.usual) : what.speed;
  const speed = Math.max(SPEEDS.least, Math.min(SPEEDS.most, leads ? all : Math.min(wanted, all)));
  const slower = { ...what, speed };
  // One that is as slow as can be already has no more to show either.
  const can = Math.max(1, Math.min(lasts, footageOf(slower, project.media)));
  if (speed === what.speed) return paced(item, 1, can);
  return { ...paced(item, what.speed / speed, can), what: slower };
}

/** What is on a layer of sound, in the order it was in, each no more over that before it than it was, and later where it has to be. */
function inTurn(was: readonly Item[], is: readonly Item[]): readonly Item[] {
  const all: Item[] = [];
  was.forEach(({ id }, i) => {
    const one = is.find((other) => other.id === id)!;
    const [second, last] = [all.at(-2), all.at(-1)];
    const least = last ? Math.max(last.at, endOf(last) - Math.min(overlapAt(was, i), one.lasts)) : 0;
    const at = Math.max(one.at, least, second ? endOf(second) : 0);
    all.push(at === one.at ? one : { ...one, at });
  });
  return all;
}

/** What is on a layer, each at the word it was at. Two that were beside each other are so still, and become each other in as long. */
function drawn(project: Project, { items }: Layer, moments: readonly Knot[], ends: number): readonly Item[] {
  const at = items.map((one) => Math.round(along(moments, one.at)));
  const end = items.map((one, i) => Math.max(at[i]! + 1, Math.round(along(moments, endOf(one)))));
  // Never more than there is of the one, or three would be there at once, or the one before it there after it.
  const over = items.map((_, i) => Math.min(overlapAt(items, i), (at[i + 1] ?? end[i]!) - at[i]!, end[i]! - at[i]!));
  const all: Item[] = [];
  items.forEach((one, i) => {
    const next = items[i + 1];
    const beside = !!next && endOf(one) >= next.at;
    const sound = one.what.kind === 'sound' && project.media.find(({ id }) => id === (one.what as { media: string }).media)?.kind === 'sound'; // prettier-ignore
    let lasts = Math.max(1, (beside ? at[i + 1]! + over[i + 1]! : Math.round(along(moments, endOf(one)))) - at[i]!);
    const begins = at[i]!;
    if (sound) {
      // What was said by another voice, or is music, takes as long as it does. Music fills what it filled.
      const fills = !isVoice(project, one) && (beside || endOf(one) === ends);
      lasts = fills ? Math.min(lasts, Math.max(1, footageOf(one.what, project.media))) : one.lasts;
    }
    const its = lengthened(project, one, lasts, next);
    all.push(its.at === begins ? its : { ...its, at: begins });
  });
  return all;
}

/**
 * Has a file be what is heard for a shot in place of another reading of the same words, with everything in the video as it was to
 * those words. Nothing is given where it is no such thing, such as what somebody recorded, or where it cannot be laid out so.
 */
export function readAgain(
  project: Project,
  shot: string,
  media: string,
  voice: Voice,
  words: readonly Caption[] = [],
): Project | undefined {
  const was = voiceOf(project, shot);
  const file = project.media.find(({ id }) => id === media);
  const text = ({ parts }: Voice) => plain(parts.map(({ says }) => says).join(' '));
  if (!was || file?.kind !== 'sound' || !file.heard || file === was.media) return undefined;
  if (voice.by === ME || was.media.voice!.by === ME || text(voice) !== text(was.media.voice!)) return undefined;
  if (was.items.some(({ what }) => what.kind !== 'sound' || what.media !== was.media.id || file.lasts < what.speed))
    return undefined;

  const heard = wordsWithin(words, file.lasts);
  const now: Media = { ...file, voice, ...(heard.length ? { words: heard } : {}) };
  const knots = between(was.media, now, heard);
  const { all, moments } = said(was.items, now, knots);
  const captions = carried(was.media.captions ?? [], knots, file.lasts);
  const from: Project = {
    ...project,
    media: project.media.map((one) => (one === file ? { ...now, ...(captions.length ? { captions } : {}) } : one)),
  };
  const ends = picturesEnd(project);
  const changed: Record<string, readonly Item[]> = {};
  for (const layer of project.layers) {
    const others = layer === was.layer ? layer.items.filter((one) => !was.items.includes(one)) : layer.items;
    const next = drawn(from, { ...layer, items: others }, moments, ends);
    changed[layer.id] =
      layer.kind === 'sound' ? inTurn(layer.items, layer === was.layer ? [...next, ...all] : next) : next;
  }
  // One that would be too long is refused, and not laid out some other way.
  if (Object.values(changed).some((items) => items.some((one) => endOf(one) > LONGEST))) return project;
  const done = put(from, changed);
  return done === from ? undefined : letGo(done, was.media.id);
}
