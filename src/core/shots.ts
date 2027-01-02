/**
 * From the script to the timeline: what was filmed for each shot, put in the order of the script. The one link between the
 * two is the `shot` of an item. Everything here is one sum, `arranged`, so that a clip dropped on its shot lands just where
 * lining all of it up would have it, and doing that once more changes nothing.
 */
import { startOf, cardsIn, closingAt, CLOSING, isTitleOf } from './cards';
import { add, addLayer, findItem, fitFor, joinOf, lasting, put, STILL, without } from './edits';
import {
  endOf,
  footageOf,
  LONGEST_TRANSITION,
  MOST_SHOTS,
  overlapAt,
  PARTS,
  RATE,
  SPEEDS,
  type Caption,
  type Item,
  type Layer,
  type Media,
  type Project,
  type Shot,
  type Span,
  type Voice as Said,
  type What,
} from './project';
import { placesIn } from './backdrop';
import { inFrame, membersOf } from './panes';
import { putWords } from './following';
import { readAgain } from './rereading';
import { beginning, runs } from './script';
import { addCards, canBeHeard, missing } from './tools';
import { isVoice, ME, QUIET, speaksItself, voiced } from './voice';

/** A title that is longer than this would be a paragraph. */
export const LONGEST_TITLE = 80;
/** The least that a title is there, in frames. */
const LEAST_TITLE = 75;
/** How long a card and a clip that is heard take to become each other, in frames: over before most people have begun to speak. */
export const BRIEF = 12;
/** Moving one thing out of the way of another can make way for a third, but never for long. */
const TRIES = 40;

const isPicture = ({ kind }: Layer) => kind === 'picture';
const fileOf = ({ media }: Project, { what }: Item): Media | undefined =>
  'media' in what ? media.find(({ id }) => id === what.media) : undefined;
const cardOn = (style: string) => (item: Item) => item.what.kind === 'title' && item.what.style === style;
/** Where the cards that end the video begin, whatever was put after them, or -1 where there are none. */
function closingFrom(items: readonly Item[]): number {
  const last = items.findLastIndex(({ what }) => CLOSING.some((style) => isTitleOf(what, style)));
  return last < 0 ? last : closingAt(items.slice(0, last + 1), CLOSING);
}
const numbers = ({ script = [] }: Project) => new Map(script.map(({ id }, i) => [id, i]));

/** Everything on the timeline that is of a shot, pictures first, each in the order it comes. */
export function itemsOf({ layers }: Project, shot: string): readonly Item[] {
  const its = (kind: Layer['kind']) => layers.filter((layer) => layer.kind === kind).flatMap(({ items }) => items.filter((one) => one.shot === shot)).sort((a, b) => a.at - b.at); // prettier-ignore
  return [...its('picture'), ...its('sound')];
}

/** Says which shot something on the timeline is of, or that it is of none. It stays where it is. */
export function setShot(project: Project, id: string, shot: string | undefined): Project {
  const found = findItem(project, id);
  if (!found || found.item.shot === shot) return project;
  if (shot !== undefined && !numbers(project).has(shot)) return project;
  const { shot: was, ...rest } = found.item;
  const item: Item = shot === undefined ? rest : { ...rest, shot };
  if (was === undefined && shot === undefined) return project;
  return put(project, { [found.layer.id]: found.items.map((one) => (one === found.item ? item : one)) });
}

/** The layer that the pictures of the script are on: that which has any of them, or any picture, or the first. */
export function mainOf(project: Project): Layer | undefined {
  const all = project.layers.filter(isPicture);
  const shots = numbers(project);
  return (
    all.find(({ items }) => items.some((one) => shots.has(one.shot ?? ''))) ??
    all.find(({ items }) => items.some(({ what }) => what.kind !== 'title')) ??
    all[0]
  );
}

/** A shot where it is on the timeline, by its number in the script, in frames. */
export interface Stretch {
  readonly shot: string;
  readonly i: number;
  readonly from: number;
  readonly to: number;
}
/**
 * Where each shot is on the timeline, in the order they come there: by its pictures, and by its voice where it has none. No
 * two lie over each other, as one goes on until the next begins. One that is in two places is there twice.
 */
export function stretches(project: Project): readonly Stretch[] {
  const shots = numbers(project);
  const own = ({ shot }: Item) => shots.has(shot ?? '');
  const main = (mainOf(project)?.items ?? []).filter(own);
  const seen = new Set(main.map(({ shot }) => shot));
  const heard = project.layers.filter((layer) => !isPicture(layer)).flatMap(({ items }) => items.filter(own));
  const ends = new Map<string, number>();
  for (const one of [...main, ...heard]) ends.set(one.shot!, Math.max(ends.get(one.shot!) ?? 0, endOf(one)));
  const all: Stretch[] = [];
  for (const one of [...main, ...heard.filter(({ shot }) => !seen.has(shot))].sort((a, b) => a.at - b.at)) {
    const last = all.at(-1);
    const shot = one.shot!;
    if (last?.shot === shot) {
      all[all.length - 1] = { ...last, to: Math.max(last.to, endOf(one)) };
      continue;
    }
    if (last) all[all.length - 1] = { ...last, to: Math.min(last.to, one.at) };
    all.push({ shot, i: shots.get(shot)!, from: one.at, to: endOf(one) });
  }
  // What is still said once its picture is gone is of the shot too, up to where the next begins.
  return all.flatMap((one, k) => {
    const next = all[k + 1];
    const later = all.slice(k + 1).some(({ shot }) => shot === one.shot);
    const to = later ? one.to : Math.max(one.to, Math.min(ends.get(one.shot)!, next?.from ?? Infinity));
    return to > one.from ? [{ ...one, to }] : [];
  });
}
/**
 * The moments to go to from shot to shot, each once its picture has wholly come. What is of no shot, as a title is or all of a
 * video with no script, is gone to by itself.
 */
export function stops(project: Project): readonly number[] {
  const { items } = mainOf(project) ?? { items: [] };
  const own = items.flatMap((one, i) => {
    const before = items[i - 1];
    return before && one.shot !== undefined && before.shot === one.shot ? [] : [one.at + overlapAt(items, i)];
  });
  const pictured = new Set(items.map(({ shot }) => shot));
  const heard = stretches(project).flatMap(({ shot, from }) => (pictured.has(shot) ? [] : [from]));
  return [...new Set([...own, ...heard])].sort((a, b) => a - b);
}

/** Whether what there is of the shots comes in the order of the script. */
export function inOrder(project: Project): boolean {
  const shots = numbers(project);
  const all = (mainOf(project)?.items ?? []).flatMap(({ shot }) => shots.get(shot ?? '') ?? []);
  return all.every((one, i) => !i || one >= all[i - 1]!);
}

/** What is given, as an item by itself that is on no layer yet. */
function loose(project: Project, given: Parameters<typeof add>[2]): [Project, Item | undefined] {
  const empty = { ...project, layers: [{ id: 'n0', kind: 'picture', items: [] }] } as Project;
  const next = add(empty, 'n0', given, 0);
  return [{ ...project, made: next.made }, next.layers[0]!.items[0]];
}
/** How long a title is there before anything happens: no longer than it takes to read, or whoever scrolls by is gone. */
export function opening({ what, lasts }: Item): number {
  const words = what.kind === 'title' ? what.text.split(/\s+/).filter(Boolean).length : 0;
  return Math.min(lasts, Math.max(LEAST_TITLE, 15 + 8 * words));
}
/** The cards that lining a video up can bring. */
const ENDS: readonly string[] = ['title', 'credits'];
/** A project with its title card before all there is on a layer, and its credits after, where it has none of them. */
function withCards(project: Project, items: readonly Item[], wanted: readonly string[]): [Project, readonly Item[]] {
  let [now, all] = [project, items];
  const there = project.layers.filter(isPicture).flatMap((layer) => layer.items);
  const offered = cardsIn(project);
  for (const style of ENDS) {
    if (!wanted.includes(style) || !offered.includes(style) || there.some(cardOn(style))) continue;
    // The hook has been said by then.
    const says = style === 'title' ? beginning(project.script?.filter(({ part }) => part !== 'hook')) : undefined;
    const start = startOf(style, project.pack);
    const [next, card] = loose(now, {
      ...start,
      ...(says && says.length <= LONGEST_TITLE ? { text: says } : {}),
      style,
    });
    if (!card) continue;
    [now, all] = [next, style === 'title' ? [{ ...card, lasts: opening(card) }, ...all] : [...all, card]];
  }
  return [now, all];
}

/** What stands together: something of a shot, and what is of none and comes right after it. */
interface Group {
  /** Which shot it is of, by its number, or none: before the first of them, or after the last. */
  readonly shot: number;
  readonly items: Item[];
}
/** The voices of a shot, and from where in its pictures the first of them is to begin. */
interface Voice {
  readonly items: readonly Item[];
  readonly from: number;
  readonly lasts: number;
}

/** What was recorded or read for each shot, by its number. The sound of a clip is not one, even where it was taken off. */
function voicesOf(project: Project, main: readonly Item[]): ReadonlyMap<number, Voice> {
  const sounds = project.layers.filter((layer) => !isPicture(layer)).flatMap(({ items }) => items);
  const shots = numbers(project);
  const voices = sounds.filter((one) => shots.has(one.shot ?? '') && fileOf(project, one)?.kind === 'sound');
  const all = new Map<number, Voice>();
  for (const [id, i] of shots) {
    const items = voices.filter((one) => one.shot === id).sort((a, b) => a.at - b.at);
    const [first] = items;
    if (!first) continue;
    const shown = main.find((one) => one.shot === id);
    // One that had to wait for that before it, or that is nowhere near its picture, was not put there by anybody.
    const waited = voices.some((one) => one.shot !== id && endOf(one) <= first.at && endOf(one) + QUIET >= first.at);
    const from = shown && !waited && first.at >= shown.at && first.at < endOf(shown) ? first.at - shown.at : 0;
    all.set(i, { items, from, lasts: Math.max(...items.map(endOf)) - first.at });
  }
  return all;
}

/**
 * The items of a layer where each is to be, one no more over another than they were, and later where it has to be. The pieces
 * of what one shot says stay as far from each other, or there would be less between them each time.
 */
export function laid(
  items: readonly Item[],
  to: ReadonlyMap<Item, number>,
  isVoice: (one: Item) => boolean,
): readonly Item[] {
  const late = new Map<string, number>();
  const at = (one: Item) => to.get(one) ?? one.at;
  const all: Item[] = [];
  let before: Item | undefined;
  for (const one of [...items].sort((a, b) => at(a) - at(b))) {
    const i = items.indexOf(one);
    const last = all.at(-1);
    const beside = before && items[i - 1] === before ? overlapAt(items, i) : 0;
    const its = isVoice(one) ? one.shot! : '';
    const wanted = at(one) + (late.get(its) ?? 0);
    const next = Math.max(wanted, last ? endOf(last) - beside : 0);
    if (its) late.set(its, next - at(one));
    all.push(next === one.at ? one : { ...one, at: next });
    before = one;
  }
  return all;
}

/** Whether two are of one clip that was filmed for a shot, such as those that are left of it once its silences are cut. */
export const isPiece = (a: Item, b: Item): boolean => a.shot === b.shot && a.shot !== undefined && 'media' in a.what && 'media' in b.what && a.what.media === b.what.media; // prettier-ignore
/** Also where its sound was taken off it, as that goes along with it. */
const isHeard = (project: Project, one: Item): boolean =>
  (canBeHeard(project, one) && one.volume !== 0) || (one.shot !== undefined && speaksItself(project, one.shot));
/** The most that one may be over the next with no words lost in it, in frames. */
export const roomFor = (project: Project, before: Item, one: Item): number => {
  if (![before, one].some((its) => isHeard(project, its))) return LONGEST_TRANSITION;
  return [before, one].some(({ what }) => what.kind === 'title') ? BRIEF : 0;
};
/** How long one takes to become the next, where nobody has said: as its pack has it, but not at all where words would be lost. */
export const jointFor = (project: Project, before: Item, one: Item): number =>
  Math.min(joinOf(project, before.what, one.what), roomFor(project, before, one));

/** All the layers, with the pictures of the script in its order on `main`, whose items are to be `items` in some order. */
function arranged(project: Project, main: Layer, items: readonly Item[]): Record<string, readonly Item[]> {
  const shots = numbers(project);
  const numberOf = ({ shot }: Item) => shots.get(shot ?? '');
  const voices = voicesOf(project, main.items);

  // The credits stay last, with all that was put after them.
  const last = closingFrom(items);
  const end = last >= 0 && items.slice(last).every((one) => numberOf(one) === undefined) ? last : items.length;
  const groups: Group[] = [{ shot: -1, items: [] }];
  for (const one of items.slice(0, end)) {
    const shot = numberOf(one);
    if (shot === undefined) groups.at(-1)!.items.push(one);
    else groups.push({ shot, items: [one] });
  }
  // The title comes after the hook, where there is one, however many shots that is.
  const hooks = new Set((project.script ?? []).flatMap(({ part }, i) => (part === 'hook' ? [i] : [])));
  for (const { shot, items } of groups) {
    if (!hooks.has(shot)) continue;
    const titles = items.filter(cardOn('title'));
    groups[0]!.items.push(...titles);
    items.splice(0, items.length, ...items.filter((one) => !titles.includes(one)));
  }
  const place = (shot: number) => (hooks.has(shot) ? shot - MOST_SHOTS - 1 : shot);
  const pictured = new Set(groups.map(({ shot }) => shot));
  for (const shot of voices.keys()) if (!pictured.has(shot)) groups.push({ shot, items: [] });
  groups.sort((a, b) => place(a.shot) - place(b.shot));
  // One that was filmed twice, with something else between, is one again.
  for (let i = groups.length - 1; i > 0; i--)
    if (groups[i]!.shot === groups[i - 1]!.shot) groups[i - 1]!.items.push(...groups.splice(i, 1)[0]!.items);
  groups.push({ shot: Infinity, items: items.slice(end) });

  // How far each is over the one before, where those two were beside each other before.
  const were = new Map(main.items.map((one, i) => [one, i]));
  const all = groups.flatMap((group) => group.items);
  const had = new Map<Item, number>();
  all.forEach((one, i) => {
    const k = were.get(one);
    const before = all[i - 1];
    if (!k || !before || main.items[k - 1] !== before || endOf(before) < one.at) return;
    had.set(one, overlapAt(main.items, k));
  });
  const done: Item[] = [];
  const starts = new Map<number, number>();
  /** When what the shots before say has ended, and which of them said it last. */
  let [quiet, said] = [0, -2];
  let shown = -2;
  const over = (one: Item, next: Item | undefined): number => {
    const [before, i] = [done.at(-1), done.length - 1];
    if (!before) return 0;
    const was = had.get(one);
    if (was !== undefined) return was;
    if (isPiece(before, one)) return 0;
    const room = Math.min(before.lasts - overlapAt(done, i), one.lasts - ((next && had.get(next)) ?? 0));
    return Math.max(
      0,
      Math.min(jointFor(project, before, one), Math.floor(Math.min(room, before.lasts / 2, one.lasts / 2))),
    );
  };
  /** Holds the last picture up to a frame, if it is a still of the shot that is heard until then, or a place for one of it. */
  const hold = (to: number) => {
    const still = done.at(-1);
    if (!still || !['image', 'empty'].includes(still.what.kind) || shown !== said || endOf(still) >= to) return;
    done[done.length - 1] = lasting(still, to - still.at);
  };
  let k = 0;
  for (const { shot, items } of groups) {
    let at = done.length ? endOf(done.at(-1)!) : 0;
    items.forEach((one, i) => {
      const next = all[++k];
      at = done.length ? endOf(done.at(-1)!) - over(one, next) : 0;
      if (!i && at < quiet) {
        const still = done.at(-1);
        hold(quiet + (had.get(one) ?? Math.min(still ? jointFor(project, still, one) : 0, Math.floor(one.lasts / 2))));
        at = Math.max(quiet, done.length ? endOf(done.at(-1)!) - over(one, next) : 0);
      }
      if (!i && !starts.has(shot)) starts.set(shot, at);
      done.push(at === one.at ? one : { ...one, at });
    });
    if (items.length) shown = shot;
    else if (voices.has(shot)) starts.set(shot, Math.max(at, quiet));
    const voice = voices.get(shot);
    if (!voice) continue;
    const ends = starts.get(shot)! + voice.from + voice.lasts + QUIET;
    if (ends > quiet) [quiet, said] = [ends, shot];
  }
  if (quiet) hold(quiet - QUIET);

  /** By how much each picture was moved. What lies on another, or came from it, goes along. */
  const by = new Map(done.map((one, i) => [all[i]!.id, one.at - all[i]!.at]));
  const under = (at: number, is: (one: Item) => boolean = () => true) =>
    by.get(main.items.findLast((one) => one.at <= at && is(one))?.id ?? '');
  const changed: Record<string, readonly Item[]> = { [main.id]: done };
  const heard = new Map<Item, number>();
  for (const [shot, { items, from }] of voices)
    for (const one of items) heard.set(one, starts.get(shot)! + from + one.at - items[0]!.at);
  for (const layer of project.layers) {
    if (layer.id === main.id) continue;
    const to = new Map<Item, number>();
    for (const one of layer.items) {
      const voice = heard.get(one);
      const file = fileOf(project, one);
      if (voice !== undefined) to.set(one, voice);
      else if (isPicture(layer)) to.set(one, one.at + (under(one.at) ?? 0));
      else if (file?.kind === 'video') {
        const its = (other: Item) => fileOf(project, other) === file && endOf(other) > one.at;
        to.set(one, one.at + (under(one.at, its) ?? under(one.at) ?? 0));
      }
    }
    changed[layer.id] = laid(layer.items, to, (one) => heard.has(one));
  }
  return changed;
}

/** The same project where nothing in it is any different. */
export const sameAs = (project: Project, next: Project): Project =>
  JSON.stringify(next.layers) === JSON.stringify(project.layers) ? project : next;

/** With something more on its main layer, or in place of what is there, all of it lined up until that changes nothing. */
function lined(project: Project, main: Layer, items: readonly Item[]): Project {
  let now = put(project, arranged(project, main, items));
  if (now === project) return project;
  for (let i = 0; i < TRIES; i++) {
    const layer = now.layers.find(({ id }) => id === main.id)!;
    const next = sameAs(now, put(now, arranged(now, layer, layer.items)));
    if (next === now) break;
    now = next;
  }
  return now;
}

/**
 * Whether all there is to see is the cards a video begins and ends with, as where the script was only read aloud. Anything
 * else on that layer was put where it is by hand, over the words it belongs to, and would be taken away from them.
 */
const isOnlyHeard = (project: Project, { items }: Layer): boolean =>
  items.every((one) => one.shot === undefined && ['title', ...CLOSING].some((style) => isTitleOf(one.what, style))) && onlyVoices(project); // prettier-ignore
/** With all of the voices on one layer, and nothing else there that could be in the way of one. */
function onlyVoices(project: Project): boolean {
  const shots = numbers(project);
  const its = project.layers.filter(
    (layer) => !isPicture(layer) && layer.items.some((one) => shots.has(one.shot ?? '')),
  );
  return its.length === 1 && its[0]!.items.every((one) => shots.has(one.shot ?? '') && fileOf(project, one)?.kind === 'sound'); // prettier-ignore
}

/**
 * Puts everything that is of a shot in the order of the script, one after another, with a title card before it and credits
 * after it where there are none, unless `cards` is false, or only those that it names. With nothing of any shot there is nothing to line up.
 */
export function lineUp(project: Project, { cards = true }: { cards?: boolean | readonly string[] } = {}): Project {
  const shots = numbers(project);
  const main = mainOf(project);
  if (!main || !(main.items.some((one) => shots.has(one.shot ?? '')) || isOnlyHeard(project, main))) return project;
  const wanted = cards === true ? ENDS : cards || [];
  const [from, items] = withCards(project, main.items, wanted);
  const next = lined(from, main, items);
  return next === from ? project : sameAs(project, next);
}

/**
 * With the title and the credits it does not have yet, or as it was where there is no room for them. They go where lining it
 * up would have them, with the title saying what the video is about, but where somebody has laid it out otherwise.
 */
export function withTitles(project: Project): Project {
  const main = mainOf(project);
  const heard = !!main && isOnlyHeard(project, main);
  const lined = heard || lineUp(project, { cards: false }) === project ? lineUp(project) : project;
  return missing(lined).length < missing(project).length ? lined : addCards(project);
}
/** The first voice in a video with nothing in it brings its title and its credits, as the first clip does. */
export const opened = (before: Project, next: Project): Project =>
  next !== before && before.layers.every(({ items }) => !items.length) ? withTitles(next) : next;

/**
 * Has a file be what is heard for a shot, as `voiced` does. A video that was lined up is so after it too, and what comes
 * later waits until all is said. One that somebody has laid out otherwise is not moved about, but where a voice says again what
 * one said before: then all goes along with the words, by `readAgain`. `words` is when each of them is said.
 */
export function voicedInLine(
  project: Project,
  shot: string,
  media: string,
  voice: Said,
  words: readonly Caption[] = [],
): Project {
  const again = readAgain(project, shot, media, voice, words);
  const by = again ?? voiced(project, shot, media, voice);
  const next = again || by === project ? by : putWords(by, media, words);
  if (next === project || lineUp(project, { cards: false }) !== project) return next;
  return lineUp(next, { cards: false });
}

/**
 * Puts a file on the timeline as what was filmed for a shot, after what there is of it already, and lines everything up. The
 * first there is brings the title card and the credits. One that is too long for the video is cut short. A sound is what the
 * shot says, in place of what it said before. Where there is an empty place for the shot, a picture goes in that.
 */
export function film(project: Project, shot: string, media: string): Project {
  const its = project.script?.find(({ id }) => id === shot);
  if (!its) return project;
  const file = project.media.find(({ id }) => id === media);
  if (file?.kind === 'sound') {
    const next = voiced(project, shot, media, { by: ME, parts: [{ says: its.says, ends: file.lasts }] });
    return next === project ? project : opened(project, lineUp(next, { cards: false }));
  }
  const place = itemsOf(project, shot).find(({ what }) => what.kind === 'empty');
  if (place) return fill(project, place.id, media);
  const there = mainOf(project) ? project : addLayer(project, 'picture');
  const main = mainOf(there)!;
  const [made, given] = loose(there, { media });
  if (!given) return project;
  const item: Item = {
    ...without(given, 'fit'),
    ...fitFor(project, given.what),
    shot,
    lasts: given.what.kind === 'image' ? stillFor(project, its) : given.lasts,
  };
  const first = !project.layers.some((layer) => isPicture(layer) && layer.items.length);

  const put = (lasts: number): Project | undefined => {
    const one = { ...item, lasts };
    const last = closingFrom(main.items);
    const at = last < 0 ? main.items.length : last;
    const more = [...main.items.slice(0, at), one, ...main.items.slice(at)];
    const [from, items] = first ? withCards(made, more, ENDS) : [made, more];
    const next = lined(from, main, items);
    return next === from ? undefined : next;
  };
  const whole = put(item.lasts);
  if (whole) return whole;
  // As long as there is room for, which is found by halves, as how much the others need depends on it.
  let [least, most] = [0, item.lasts];
  let best: Project | undefined;
  while (most - least > 1) {
    const lasts = (least + most) >> 1;
    const next = put(lasts);
    if (next) [best, least] = [next, lasts];
    else most = lasts;
  }
  return best ?? project;
}
/** The place that a file goes to which comes with no word of where it is for. */
export const firstEmpty = (project: Project): Item | undefined => placesIn(project)[0];
/** The place that one lands on that is let go of over a layer. */
export const placeOn = ({ layers }: Project, layer: string, frame: number): Item | undefined =>
  layers.find(({ id }) => id === layer)?.items.find((one) => one.what.kind === 'empty' && one.at <= frame && frame < endOf(one)); // prettier-ignore
/**
 * Puts a file where an empty place is, as large, as changed and as long as that was. One that is shorter makes the place as
 * short, and what comes after it is there so much sooner, with all that lies over it, unless the shot is still heard by then.
 */
export function fill(project: Project, id: string, media: string, part?: Span): Project {
  const found = findItem(project, id);
  const file = project.media.find((one) => one.id === media);
  if (found?.item.what.kind !== 'empty' || (file?.kind !== 'video' && file?.kind !== 'image')) return project;
  const { layer, items, i, item } = found;
  const what: What = file.kind === 'image' ? { kind: 'image', media } : { kind: 'video', media, from: part?.from ?? 0, speed: SPEEDS.usual }; // prettier-ignore
  const lasts = Math.min(item.lasts, file.kind === 'video' && part ? Math.floor((part.to - part.from) / PARTS) : footageOf(what, project.media)); // prettier-ignore
  const [before, after] = [overlapAt(items, i), overlapAt(items, i + 1)];
  // No more of it can be spent in transitions than there is, and that by which it comes goes first.
  const [comes, goes] = [Math.min(before, lasts), Math.min(after, Math.max(0, lasts - before))];
  const at = item.at + before - comes;
  // How a clip lies is not said of a picture, which was whole for its own reasons.
  const fit = found.item.what.of === 'image' && !item.fit ? fitFor(project, what) : {};
  const one = inFrame(project, { ...lasting(item, lasts), ...fit, at, what });
  const lined = lineUp(project, { cards: false }) === project;
  const next = items[i + 1];
  const said = project.layers.flatMap(({ items }) => items.filter((its) => its.shot === item.shot && isVoice(project, its))).map(endOf); // prettier-ignore
  let by = 0;
  if (next && layer === mainOf(project))
    by = Math.max(0, Math.min(endOf(item) - endOf(one) - after + goes, next.at - Math.max(0, ...said)));
  const changed: Record<string, readonly Item[]> = {
    [layer.id]: [...items.slice(0, i), one, ...items.slice(i + 1).map((its) => (by ? { ...its, at: its.at - by } : its))], // prettier-ignore
  };
  // What is in the picture together with it is there for no longer, or it would lie over what comes next.
  const beside = new Set(by ? membersOf(project, id).map((its) => its.id) : []);
  for (const other of project.layers) {
    if (!by || other === layer) continue;
    const its = other.items.map((its) => (beside.has(its.id) && endOf(its) > next!.at - by ? lasting(its, Math.max(1, its.lasts - by)) : its)); // prettier-ignore
    const goesAlong = (its: Item) => its.at >= next!.at && (isPicture(other) || its.shot !== undefined || fileOf(project, its)?.kind === 'video'); // prettier-ignore
    changed[other.id] = laid(its, new Map(its.filter(goesAlong).map((its) => [its, its.at - by])), () => false);
  }
  const done = put(project, changed);
  return lined && done !== project ? lineUp(done, { cards: false }) : done;
}
/** A still that is there for less than this, in frames, is gone before anyone has looked at it. */
const LEAST_STILL = 60;
/** How long a still is there: as long as what is said, where that is known, or about as long as it takes to say. */
function stillFor(project: Project, shot: Shot): number {
  const voice = voicesOf(project, []).get(numbers(project).get(shot.id)!);
  const guess = Math.round(runs([shot]) * RATE);
  return voice?.lasts ?? (guess ? Math.max(LEAST_STILL, guess) : STILL);
}

/** The first shot that nothing was filmed for, which is what a clip that comes with no word of where it goes is for. */
export function nextToFilm(project: Project): Shot | undefined {
  const filmed = new Set(
    project.layers
      .filter(isPicture)
      .flatMap(({ items }) => items.flatMap(({ shot, what }) => (what.kind === 'empty' ? [] : [shot]))),
  );
  return project.script?.find((shot) => !filmed.has(shot.id) && (shot.says.trim() || shot.sees.trim()));
}
