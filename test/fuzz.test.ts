/**
 * Edits at random, as many as an afternoon's, with every rule checked after each. `FUZZ_SEEDS=1-4000 npm run fuzz` goes
 * further. One that fails says its seed and its edits, and does the same again.
 */
import { isDeepStrictEqual } from 'node:util';
import { expect, it, vi } from 'vitest';
import { heardIn, layersAt, seenAt } from '../src/core/at';
import { stillsIn } from '../src/core/stills';
import { captionsIn, captionAt } from '../src/core/captions';
import { faceOf } from '../src/core/face';
import * as edits from '../src/core/edits';
import { did, historyOf, redone, undone } from '../src/core/history';
import { evenable, eveningOf, GRADE, gradeBy, GRADE_IDS, gradeOf, putTones, setEvened, setGrade, setUngraded, unmeasured } from '../src/core/grading'; // prettier-ignore
import { cardOf, type Card } from '../src/core/cards';
import { alike } from '../src/core/alike';
import { takeFile, takeOff, wear } from '../src/core/dress';
import { USUAL_PACK, type Packed } from '../src/core/pack';
import { lookFrom } from '../src/core/look';
import { lengthOf, newProject, overlapAt, type Effect, type Item, type Project, type Shot } from '../src/core/project';
import { outlineOf } from '../src/core/outline';
import * as panes from '../src/core/panes';
import * as posts from '../src/core/post';
import * as plan from '../src/core/plan';
import { checksOf, trimmed } from '../src/core/checks';
import { begun as beginning, fitOf, fitted, isOffered } from '../src/core/fitting';
import { letBe, lookAgain } from '../src/core/letting';
import * as scripts from '../src/core/script';
import { film, lineUp, setShot, voicedInLine } from '../src/core/shots';
import { readProject, writeProject } from '../src/core/reading';
import type { Varying } from '../src/core/varying';
import { between, oneOf, randomFrom, timeFor, type Random } from './random';
import { setAloud, toReadAgain } from '../src/core/aloud';
import { CUE_IDS, cuesHeard, NO_CUE, putCue, setCue, setCues } from '../src/core/cues';
import * as beats from '../src/core/onbeat';
import { isMusic } from '../src/core/tools';
import { cutAt, fitToMusic, turnsIn } from '../src/core/onmusic';
import * as turns from '../src/core/onturn';
import { unread, voiced, voiceOf } from '../src/core/voice';
import { CAPTIONING, captioned } from './captioned';
import { asOthers, placed } from '../src/core/shapes';
import { again } from '../src/core/again';
import { setAddress, setMount, whyNoMount } from '../src/core/mounting';
import { fill, firstEmpty, inOrder } from '../src/core/shots';
import { woven } from '../src/core/weaving';
import { backedAt, broken, frozen, heardAt, filmed, lies, missed, onAt, saidAt, sourceAt, unwoven } from './rules';
import { later, longer, quicker, variesAs, longer as asLong } from './moving';
import { TOOLS, useTool, type Done } from './tools';

const [first, last = first] = (process.env.FUZZ_SEEDS ?? '1-250').split('-').map(Number) as [number, number?];
vi.setConfig({ testTimeout: timeFor(first, last) });
const STEPS = 75;

const all = (project: Project) => project.layers.flatMap(({ items }) => items);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const endOf = ({ at, lasts }: Item) => at + lasts;

function varying(random: Random, least: number, most: number): Varying {
  const value = () => least + random() * (most - least);
  if (random() < 0.6) return value();
  const start = between(random, -20, 60);
  return Array.from({ length: between(random, 1, 4) }, (_, i) => ({
    at: start + i * between(random, 1, 1) * 17,
    value: value(),
    ease: oneOf(random, ['straight', 'soft', 'hold'] as const),
  }));
}

/** Whether one item shows at each frame that it still has what it did there before. */
function keeps(before: Item, after: Item): string | undefined {
  for (let frame = Math.max(before.at, after.at); frame < Math.min(endOf(before), endOf(after)); frame += 7)
    if (sourceAt(before, frame) !== sourceAt(after, frame)) return `it shows something else at ${frame}`;
  return undefined;
}
/** Whether all but one item are as they were, but for how each comes of the one before. */
const others = (a: Project, b: Project, id: string) => {
  const rest = (project: Project) =>
    all(project).flatMap((one) => (one.id === id ? [] : [{ ...one, transition: undefined }]));
  return isDeepStrictEqual(rest(a), rest(b));
};

/** What can be typed, and some of what should not be. */
const WORDS = ['', 'Two days', 'a\nb', 'x'.repeat(700), '\u{1F600}'.repeat(300), 'שלום'];

/** Without the words it begins with, which are no part of a look. */
const lookOf = (style: string, more: Partial<Card> = {}): Card => lookFrom({ ...cardOf({ style }, undefined), ...more }, style, [])!; // prettier-ignore

const packed = (id: string, made: number, transitions: string[]): Packed => ({
  from: { id, name: id, made, files: {} },
  ...{ colours: USUAL_PACK.colours, fonts: { heading: 'n1' }, always: { series: id } },
  // One of its cards looks as nothing here does, and another is only in it.
  ...{ cards: { title: { text: id }, credits: { text: id, picture: 'n2', look: lookOf('strip', { ground: 'ink' }) }, chapter: { text: id, look: lookOf('credits') } } }, // prettier-ignore
  transitions: transitions.map((id) => ({ id, settings: {} })),
  ...(made > 1 ? {} : { effects: [{ id: 'Grain', settings: {} }] }),
  media: (['font', 'image', 'image'] as const).map((kind, i) => ({ id: `n${i + 1}`, kind, name: kind, lasts: 0, width: 9, height: 9, heard: false })), // prettier-ignore
});
const PACKS = [
  packed('one', 1, ['WhipPan']),
  { ...packed('one', 2, []), grade: gradeBy('faded', 0.5) },
  packed('two', 1, ['Fade', 'InkBleed']),
];

/** They say how long it takes as well, between nothing and more than there is room for. */
const CUT: Packed[] = [{ shots: 0, cards: 12 }, { shots: 45 }, { cards: 0 }, { shots: 8, cards: 90 }].map((joins, i) => ({ ...packed('two', i + 2, i % 2 ? ['InkBleed', 'WhipPan'] : ['Fade']), joins })); // prettier-ignore

/** Puts a pack on with its cuts, by which nothing is lost, no words are said over by others, and once more does nothing. */
function together(project: Project, random: Random): Done {
  const pack = oneOf(random, CUT);
  const ids = Object.fromEntries(pack.media.map(({ id }, i) => [id, `n${project.made + 1 + i}`]));
  const joins = random() < 0.9;
  const { project: next, full, transitions, lengths, longer } = alike(project, pack, ids, { joins });
  const check = () => {
    if (next.pack?.from?.made !== pack.from.made) return same(next, project) ? undefined : 'it is not on, and yet something changed'; // prettier-ignore
    if (!joins) return same(next.layers, project.layers) ? undefined : 'an item was changed';
    if (alike(next, pack, ids, { joins }).project !== next) return 'once more changes it again';
    const ends = (one: Project) => Math.max(0, ...all(one).map(endOf));
    if (longer !== ends(next) - ends(project)) return 'it says the wrong length';
    const lined = !!project.script && lineUp(project, { cards: false }) === project;
    if (lined && lineUp(next, { cards: false }) !== next) return 'it is not lined up any more';
    let [looks, cuts] = [0, 0];
    for (const [l, layer] of project.layers.entries()) {
      const now = next.layers[l]!.items;
      const [music, still] = [
        layer.under !== undefined,
        (one: Item) => lined && (one.what.kind === 'image' || isEmpty(one)),
      ];
      const bare = (one: Item) => ({ ...one, at: 0, transition: 0, lasts: music || still(one) ? 0 : one.lasts });
      const whole = [...layer.items].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).map((one) => bare(still(one) ? asLong(one, now.find(({ id }) => id === one.id)?.lasts ?? one.lasts) : one)); // prettier-ignore
      if (!isDeepStrictEqual([...now].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).map(bare), whole)) return `something on ${layer.id} is another`; // prettier-ignore
      if (layer.kind !== 'picture') continue;
      for (const [i, one] of now.entries()) {
        const was = layer.items.findIndex(({ id }) => id === one.id);
        const over = (items: readonly Item[], i: number) => (i > 0 ? endOf(items[i - 1]!) - items[i]!.at : -1);
        const [before, after] = [over(layer.items, was), over(now, i)];
        const old = layer.items[was]!.transition;
        if (old && one.transition && !isDeepStrictEqual(old, one.transition)) looks++;
        if (Math.max(0, before) !== Math.max(0, after)) cuts++;
        if (one.transition && !pack.transitions!.some((its) => same(its, one.transition))) return `${one.id} comes by a transition of another pack`; // prettier-ignore
        const [a, b] = [now[i - 1], one];
        const heard = (its: Item) => 'speed' in its.what && its.volume !== 0 && next.media.some((file) => file.id === (its.what as { media: string }).media && file.heard); // prettier-ignore
        const card = [a, b].some((its) => its?.what.kind === 'title');
        if (a && layer.items[was - 1]?.id === a.id && (heard(a) || heard(b)) && after > Math.max(before, card ? 12 : 0)) return `${one.id} is said over`; // prettier-ignore
        if (full && before !== after) return 'it was too long, and yet it was cut';
      }
    }
    return looks === transitions && cuts === lengths ? undefined : `it says ${transitions} and ${lengths}, and it is ${looks} and ${cuts}`; // prettier-ignore
  };
  return { name: `alike ${pack.from.made} ${joins}`, next, check };
}

/** What is pasted: nothing, part of a line, a few shots, one that is too long, and more than there is room for. */
const PASTED = [' \n', 'more', 'One.\n\nTwo.\r\n\r\nThree', 'long '.repeat(700), 'a\n\n'.repeat(60)];

function write(project: Project, random: Random): Done {
  const { script = [] } = project;
  const shot = script.length ? oneOf(random, script) : undefined;
  const kind = random();
  const text = (one: Project) => (one.script ?? []).map(({ says }) => says).join('').replace(/\s/g, ''); // prettier-ignore
  /** All that was said is said still, in order, and nothing on the timeline was touched. */
  const told =
    (next: Project, words = text(project), layers = project.layers) =>
    () => {
      if (!same(next.layers, layers)) return 'an item was changed';
      return text(next) === words ? undefined : 'it does not say what it ought to';
    };
  if (!shot || kind < 0.2) {
    const next = scripts.addShot(project, { says: oneOf(random, ['', 'Two words. More']) }, random() < 0.5 ? shot?.id : undefined); // prettier-ignore
    return { name: `addShot after ${shot?.id}`, next, check: () => next.script?.length === script.length + 1 ? undefined : 'not one more' }; // prettier-ignore
  }
  const { id, says } = shot;
  /** Between two letters, as whoever types has it, but for a split, which is anywhere. */
  const letters = [...says];
  const place = () => letters.slice(0, between(random, 0, letters.length)).join('').length;
  const [from, to] = [place(), place()].sort((a, b) => a - b) as [number, number];
  if (kind < 0.35) {
    const next = scripts.changeShot(project, id, { [oneOf(random, ['says', 'sees'])]: oneOf(random, [...WORDS, 'x '.repeat(1500)]) }); // prettier-ignore
    return { name: `changeShot ${id}`, next, check: () => same(next.layers, project.layers) ? undefined : 'an item was changed' }; // prettier-ignore
  }
  if (kind < 0.5) {
    const place = between(random, -2, script.length + 2);
    const next = scripts.moveShot(project, id, place);
    // What it is for goes by where it is, and a chapter may begin with another.
    const said = (one: Shot) => ({ id: one.id, says: one.says, sees: one.sees });
    const rest = (one: Project) => one.script!.filter((other) => other.id !== id).map(said);
    const check = () => {
      if (!same(rest(project), rest(next)) || !next.script!.some((one) => same(said(one), said(shot))))
        return 'another was moved';
      return next.script![Math.max(0, Math.min(script.length - 1, place))]!.id === id ? undefined : 'it is not there';
    };
    return { name: `moveShot ${id} to ${place}`, next, check };
  }
  if (kind < 0.65) {
    const at = between(random, 0, says.length);
    const next = scripts.splitShot(project, id, at);
    return { name: `splitShot ${id} at ${at}`, next, check: told(next) };
  }
  if (kind < 0.8) {
    const next = scripts.joinShot(project, id);
    const to = script[script.indexOf(shot) - 1]?.id;
    // What was of the second is of the first.
    const layers = next === project ? project.layers : project.layers.map((layer) => ({ ...layer, items: layer.items.map((item) => (item.shot === id ? { ...item, shot: to! } : item)) })); // prettier-ignore
    return { name: `joinShot ${id}`, next, check: told(next, text(project), layers) };
  }
  if (kind < 0.93) {
    const words = oneOf(random, PASTED);
    const next = scripts.pasteShots(project, id, from, to, words);
    const all = script.map((one) => (one === shot ? says.slice(0, from) + words + says.slice(to) : one.says)).join('');
    return { name: `pasteShots ${id} ${from} to ${to}`, next, check: told(next, all.replace(/\s/g, '')) };
  }
  const next = scripts.removeShot(project, id);
  return { name: `removeShot ${id}`, next, check: () => next.script?.some((one) => one.id === id) ? 'it is there still' : undefined }; // prettier-ignore
}

const soundOf = (project: Project, id: string) => edits.findItem(project, id)?.layer.kind === 'sound';
/** Has a shot be heard, which nothing else that is heard may be over, and all the rest be as it was but later. */
function speak(project: Project, random: Random): Done {
  const { id } = oneOf(random, project.script!);
  // Another voice, or another speed, is some two times as fast at most, or as slow.
  const was = voiceOf(project, id)?.media.lasts;
  const lasts = was && random() < 0.6 ? between(random, Math.ceil(was / 2) + 99, was * 2 + 100) : between(random, 100, random() < 0.1 ? 900_000 : 30_000); // prettier-ignore
  const file = edits.addMedia(project, { kind: 'sound', name: 'voice', lasts, width: 0, height: 0, heard: true });
  if (file === project) return { name: `voice of ${id}`, next: project };
  const by = oneOf(random, ['me', 'heart']);
  const inLine = random() < 0.5;
  const lined = lineUp(file, { cards: false }) === file;
  const next = (inLine ? voicedInLine : voiced)(file, id, edits.idOf(file), { by, parts: [{ says: 'x', ends: lasts }] }); // prettier-ignore
  if (next === file) return { name: `voice of ${id}`, next: project };
  const old = voiceOf(file, id);
  if (inLine && by !== 'me' && old && old.media.voice!.by !== 'me') {
    // One that is far longer, or shorter, is no other reading of it, and pieces of two voices are not one that is read again.
    const alike = old.items.every(({ what }) => 'media' in what && what.media === old.media.id && 'speed' in what && lasts >= what.speed); // prettier-ignore
    const near = lasts * 3 >= old.media.lasts && lasts <= 3 * old.media.lasts;
    if (!alike || !near) return { name: `voice of ${id} otherwise for ${lasts}`, next };
    /** What is on each layer, and which of it are beside each other. */
    const kept = (from: Project) => from.layers.map(({ items }) => items.map((one, i) => [one.id, !!items[i - 1] && endOf(items[i - 1]!) >= one.at])); // prettier-ignore
    const check = () => {
      const there = voiceOf(next, id);
      if (there?.media.id !== edits.idOf(file)) return 'it is not what is heard';
      if (there.items.length !== old.items.length) return 'it is not in as many pieces';
      // One that is over another waits, or it would be over before that is.
      const { items, i, item: first } = edits.findItem(next, there.items[0]!.id)!;
      // So does one that came over a sound which is longer now, by which it is over that for just as long as it was.
      const was = edits.findItem(file, old.items[0]!.id)!;
      const over = i > 0 && overlapAt(items, i) === overlapAt(was.items, was.i);
      const waits = i > 0 && first.at > old.items[0]!.at && (endOf(items[i - 1]!) === endOf(first) || (over && overlapAt(items, i) > 0)); // prettier-ignore
      if (first.at !== old.items[0]!.at && !lined && !waits) return 'it begins at another time';
      if ((there.media.captions?.length ?? 0) !== (old.media.captions?.length ?? 0)) return 'captions are gone';
      if (!same(all(next).map(({ id }) => id).sort(), all(file).map(({ id }) => id).sort())) return 'something is gone, or new'; // prettier-ignore
      const [before, after] = [kept(file), kept(next)].map((one) => new Map(one.flat() as [string, boolean][]));
      /** Whether the one before it goes as slowly as anything can, and is over all the same. */
      const spent = (one: string) => {
        const { items, i } = edits.findItem(next, one)!;
        const { what } = items[i - 1]!;
        return 'speed' in what && what.speed === 25;
      };
      if ([...before!].some(([one, beside]) => beside && !after!.get(one) && !soundOf(next, one) && !spent(one))) return 'there is a gap that was not there'; // prettier-ignore
      return undefined;
    };
    return { name: `voice of ${id} again for ${lasts}`, next, check };
  }
  const check = () => {
    const there = voiceOf(next, id);
    if (there?.items.length !== 1 || there.media.id !== edits.idOf(file)) return 'it is not what is heard';
    const [one] = there.items;
    const beside = there.layer.items.filter(
      (other) => other !== one && other.at < endOf(one!) && endOf(other) > one!.at,
    );
    if (beside.length) return 'something is heard over it';
    const was = new Set(voiceOf(project, id)?.items.map((one) => one.id));
    const rest = (from: Project) => all(from).filter((other) => other.id !== one!.id && !was.has(other.id)).sort((a, b) => (inLine ? Number(a.id.slice(1)) - Number(b.id.slice(1)) : 0)).map(({ id, lasts, what }) => [id, inLine && (what.kind === 'image' || what.kind === 'empty') ? 0 : lasts, what]); // prettier-ignore
    if (inLine && lined && lineUp(next, { cards: false }) !== next) return 'it is not lined up any more';
    if (!same(rest(project), rest(next))) return 'something else was changed';
    // What waited for the voice before this one waits no longer.
    if (inLine && lined && was.size) return undefined;
    // Cards with nothing but a script read aloud between them go to where it begins and ends, wherever they were put.
    const cards = (from: Project) => from.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items : [])).every(({ what }) => what.kind === 'title'); // prettier-ignore
    if (inLine && lined && cards(project)) return undefined;
    return all(project).some(({ id, at }) => (edits.findItem(next, id)?.item.at ?? at) < at) ? 'something came sooner' : undefined; // prettier-ignore
  };
  return { name: `voice of ${id} for ${lasts}`, next, check };
}

const FRAMES = ['wide', 'tall', 'square', 'portrait'] as const;
/** Places an item in the shape there is, for that alone or not, or has it lie as in the others again. */
function shape(project: Project, any: Item, random: Random): Done {
  const { frame } = project;
  // One that is by itself already, where there is one, as few are.
  const alones = all(project).filter(({ shapes }) => shapes?.[frame]);
  const item = alones.length && random() < 0.8 ? oneOf(random, alones) : any;
  const { id } = item;
  const sound = item.what.kind === 'sound';
  const was = item.shapes?.[frame] !== undefined;
  const its = (next: Project) => all(next).find((one) => one.id === id)!;
  /** The shapes in which it is not where it was at some frame of it. */
  const elsewhere = (next: Project) =>
    FRAMES.filter((shape) =>
      [0, 7, 40].some((into) => !same(lies(item, item.at + into, shape), lies(its(next), item.at + into, shape))),
    );
  if (random() < 0.2) {
    const next = asOthers(project, id, frame);
    const check = () => {
      if (elsewhere(next).some((shape) => shape !== frame)) return 'it was moved in another shape';
      return its(next).shapes?.[frame] ? 'it is by itself still' : undefined;
    };
    return { name: `asOthers ${id}`, next, check };
  }
  const changes = oneOf(random, [{ x: varying(random, 0, 1), size: 1 + random() }, { turn: 10 * random() }, { fit: 'fill' }, { fit: 'cover' }, { fit: 'whole', x: 0.5, y: 0.5 }] as const); // prettier-ignore
  const alone = random() < 0.7;
  const next = placed(project, id, changes, alone);
  const check = () => {
    if (!others(project, next, id)) return 'another was changed';
    const moved = elsewhere(next);
    if (sound) return undefined;
    // For one alone nothing else is touched, and for all of them none in which it lies by itself.
    const wrong = alone || was ? moved.some((shape) => shape !== frame) : moved.some((shape) => item.shapes?.[shape]);
    if (wrong) return `it was moved in ${moved.join()}`;
    const { fit, ...rest } = lies(its(next), item.at, frame) as unknown as { fit: string } & Record<string, number>;
    if ('fit' in changes && fit !== changes.fit) return 'it does not lie as it was told to';
    return 'turn' in changes && rest.turn !== changes.turn ? 'it is not turned as it was told to' : undefined;
  };
  return { name: `placed ${id} ${JSON.stringify(changes)} ${alone ? 'alone' : ''}`, next, check };
}

/** Puts the shots on the timeline in the order of the script, with nothing lost, and nothing left to do after. */
function shoot(project: Project, random: Random): Done {
  const script = project.script!;
  const { id } = oneOf(random, script);
  const kind = random();
  if (kind < 0.35) {
    const item = oneOf(random, [...all(project), undefined]);
    const next = setShot(project, item?.id ?? '', random() < 0.8 ? id : undefined);
    const rest = (one: Project) => all(one).map((its) => ({ ...its, shot: its.id === item?.id ? '' : its.shot }));
    return { name: `shotOf ${item?.id} ${id}`, next, check: () => isDeepStrictEqual(rest(project), rest(next)) ? undefined : 'something else was changed' }; // prettier-ignore
  }
  const pictures = project.media.filter((one) => one.kind === 'video' || one.kind === 'image');
  const cards = random() < 0.5;
  const films = kind < 0.7 && pictures.length > 0;
  const next = films ? film(project, id, oneOf(random, pictures).id) : lineUp(project, { cards });
  const check = () => {
    const place = (one: Item) => script.findIndex((shot) => shot.id === one.shot);
    // Where any were on more than one layer, it is the first of those that is put in order.
    const main = next.layers.find((one) => one.kind === 'picture' && one.items.some((its) => place(its) >= 0));
    // Of several of its shot any may take it.
    const waits = films ? all(project).find((one) => one.shot === id && isEmpty(one) && !all(next).some((its) => its.id === one.id && isEmpty(its))) : undefined; // prettier-ignore
    // One that goes in a place leaves a video as somebody laid it out, or as it had to be left, with no room to line it up.
    const isLaid = waits && (!inOrder(project) || lineUp(project, { cards: false }) !== project);
    const hooks = (main?.items ?? []).filter((one) => next.script![place(one)]?.part === 'hook');
    const title = main?.items.find((one) => one.what.kind === 'title' && one.what.style === 'title');
    // A title that somebody gave to the hook is a part of it.
    if (!isLaid && title && !hooks.includes(title) && hooks.some((one) => one.at > title.at))
      return 'the title is there before the hook is over';
    const places = (main?.items ?? []).map(place).filter((at) => at >= 0);
    if (!isLaid && places.some((at, i) => i && at < places[i - 1]!))
      return `the shots are in the order ${places.join()}`;
    const beside = new Set(waits ? panes.membersOf(project, waits.id).map((one) => one.id) : []);
    // A place for it takes the file, by a check of its own.
    const [was, is] = [all(project).filter((one) => one !== waits), all(next).filter((one) => one.id !== waits?.id)];
    for (const one of was) {
      const now = is.find((its) => its.id === one.id);
      const still = (its: Item) => ({ ...its, at: 0, transition: 0 });
      // An image is held for longer where it has to be, and goes on moving all the while.
      // What is in the picture together with the place goes as soon as the file there does.
      const sooner = beside.has(one.id) && !!now && now.lasts < one.lasts;
      const lasts = sooner ? now.lasts : one.what.kind === 'image' || isEmpty(one) ? Math.max(one.lasts, now?.lasts ?? 0) : one.lasts; // prettier-ignore
      if (!now || !isDeepStrictEqual(still(now), still(longer(one, lasts)))) return `${one.id} was changed`;
    }
    const more = is.filter((one) => !was.some((its) => its.id === one.id));
    if (more.filter((one) => one.what.kind !== 'title').length !== (films && !waits ? 1 : 0)) return 'not one more';
    if (more.some((one) => one.what.kind === 'title') && (films ? project.layers.some((one) => one.kind === 'picture' && one.items.length) : !cards)) return 'cards came that nobody asked for'; // prettier-ignore
    if (isLaid) return undefined;
    return lineUp(next, { cards: false }) === next ? undefined : 'it is not lined up yet';
  };
  return { name: `${films ? 'film' : 'lineUp'} ${id}`, next, check };
}

/** Has all be read otherwise from now on, which changes nothing that was read. */
function readBy(project: Project, random: Random): Done {
  const changes = oneOf(random, [{ by: oneOf(random, ['heart', 'miles', 'gone', ' ']) }, { speed: between(random, 40, 200) }, { pause: between(random, -20, 300) }, { speed: NaN }]); // prettier-ignore
  const next = setAloud(project, changes);
  const check = () => {
    if (!same({ ...next, aloud: undefined }, { ...project, aloud: undefined })) return 'something else was changed';
    const again = new Set(toReadAgain(next));
    return unread(next).every((shot) => again.has(shot)) ? undefined : 'what is left would not be read';
  };
  return { name: `aloud ${JSON.stringify(changes)}`, next, check };
}

/** Has the video be to a plan, with no word and nothing on the timeline lost, and none of the script said twice. */
function planned(project: Project, random: Random): Done {
  const { script = [] } = project;
  const id = script.length ? oneOf(random, script).id : 'n0';
  const kind = oneOf(random, ['hook', 'chapter', 'close'] as const);
  const name = oneOf(random, ['', 'The test', 'x'.repeat(90)]);
  const begun = script.find((shot) => shot.chapter !== undefined)?.id;
  const ways: Record<string, () => Project> = {
    addPart: () => plan.addPart(project, kind, 'New words.'),
    setPart: () => plan.setPart(project, id, kind),
    setChapter: () => plan.setChapter(project, id, name),
    joinChapter: () => plan.joinChapter(project, begun ?? id),
    spare: () => plan.spare(project, kind === 'chapter' ? 'hook' : kind, random() < 0.7),
    fit: () => {
      const fit = fitOf(project);
      const at = oneOf(random, [undefined, between(random, 0, script.length)]);
      return fit
        ? fitted(project, random() < 0.5 ? fit : beginning(fit, between(random, 0, fit.length - 1), at))
        : project;
    },
    letBe: () => {
      const found = checksOf(project);
      const one = found.length ? oneOf(random, found) : undefined;
      return one && random() < 0.8 ? letBe(project, one.id, one.much) : lookAgain(project);
    },
    trim: () => trimmed(project),
  };
  // Few have a chapter that begins somewhere, so those that do are often without it again.
  const what = begun && random() < 0.55 ? 'joinChapter' : oneOf(random, Object.keys(ways));
  const next = ways[what]!();
  const words = (one: Project) => (one.script ?? []).map((shot) => `${shot.id} ${shot.says} ${shot.sees}`).sort();
  const check = () => {
    if (what === 'trim') return next === project || lengthOf(next) <= lengthOf(project) ? undefined : 'it is longer for being trimmed'; // prettier-ignore
    if (what === 'letBe' && checksOf(next).length < checksOf(project).length - 1) return 'more was let be than that';
    if (what === 'fit' && next !== project && isOffered(next)) return 'it is offered again once it is done';
    // It is a guide, which nothing that is written changes, but for what the video is to do without.
    const guide = (one: Project) => JSON.stringify(outlineOf(one));
    if (guide(next) !== guide(project)) return 'the plan of the pack was changed';
    const more = words(next).filter((one) => !words(project).includes(one));
    if (more.length !== (what === 'addPart' && next !== project ? 1 : 0) || words(next).length !== script.length + more.length) return 'words were lost, or came'; // prettier-ignore
    if (all(next).length !== all(project).length) return 'something came to the timeline, or went';
    const its = next.script?.find((shot) => shot.id === (what === 'addPart' ? `n${next.made}` : id));
    if (what.endsWith('Part') && next !== project && (its!.part ?? 'chapter') !== kind) return 'it is not of that part';
    if (lineUp(project, { cards: false }) === project && lineUp(next, { cards: false }) !== next && what === 'setPart') return 'it is not lined up any more'; // prettier-ignore
    const sections = plan.planOf(next);
    if (sections.flatMap(({ shots }) => shots.map((shot) => shot.id)).join() !== (next.script ?? []).map((shot) => shot.id).join()) return 'the plan has not all of the shots, in order'; // prettier-ignore
    const spans = sections.flatMap((one) => one.spans).sort((a, b) => a.from - b.from);
    return spans.every((span, i) => span.to >= span.from && span.from >= (spans[i - 1]?.to ?? 0)) ? undefined : 'two parts are over each other'; // prettier-ignore
  };
  return { name: `${what} ${id} ${kind}`, next, check };
}

/** The colours of all of it, and what is measured for that, by which no item is changed but in whether it keeps its own. */
function coloured(project: Project, random: Random): Done {
  const { media } = project;
  const kind = oneOf(random, ['grade', 'evened', 'measured', 'ungraded', 'ungraded']);
  const [file, item] = [media.length ? oneOf(random, media).id : 'n9999', oneOf(random, [...all(project).filter(({ ungraded }) => !ungraded || random() < 0.5), undefined])]; // prettier-ignore
  const look = oneOf(random, [undefined, project.pack?.grade, { ...gradeBy(oneOf(random, GRADE_IDS)), strength: random() }]); // prettier-ignore
  const ways: Record<string, () => Project> = {
    grade: () => setGrade(project, look),
    evened: () => setEvened(project, oneOf(random, [undefined, {}, {}, { to: file }])),
    measured: () => putTones(project, new Map(media.map(({ id }) => [id, { light: between(random, -400, 400), ...(random() < 0.7 ? { warmth: between(random, -90, 90), tint: between(random, -60, 60) } : {}) }]))), // prettier-ignore
    ungraded: () => (item ? setUngraded(project, item.id, random() < 0.8) : project),
  };
  const next = ways[kind]!();
  const check = () => {
    const bare = (one: Project) => all(one).map((item) => ({ ...item, ungraded: undefined }));
    if (!same(bare(next), bare(project))) return 'an item was changed';
    if (kind === 'grade' && !same(gradeOf(next), look)) return 'it has another look';
    if (kind === 'measured' && unmeasured(next).length) return 'one is still to be measured';
    // Those that are evened out are nearer to each other for it, or as near.
    const clips = evenable(next).flatMap(({ id, tone }) => {
      const its = eveningOf(next, id);
      return !tone || its === 'other' ? [] : [[tone.light, tone.light + (its?.settings.exposure ?? 0) * 100] as const];
    });
    const spread = (i: 0 | 1) => Math.max(...clips.map((one) => one[i])) - Math.min(...clips.map((one) => one[i]));
    if (next.evened && !next.evened.to && clips.length > 1 && spread(1) > spread(0) + 3) return 'they are farther from each other'; // prettier-ignore
    for (const { id, ungraded, what, at } of all(next).slice(0, 5)) {
      const seen = layersAt(next, at).flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to]));
      if (seen.some((one) => (ungraded || what.kind === 'title') && one.item === id && one.effects.some(({ id }) => id === GRADE))) return 'one that keeps its colours has others'; // prettier-ignore
    }
    return undefined;
  };
  return { name: `colour-${kind} ${file}`, next, check };
}

/** What is heard as shots and titles come, by which nothing else is changed, and each falls on its cut. */
function cued(project: Project, random: Random): Done {
  const kind = oneOf(random, ['cues', 'cue', 'cue', 'putCue']);
  const item = oneOf(random, [...all(project), undefined]);
  const of = oneOf(random, [undefined, NO_CUE, ...CUE_IDS, 'nothing']);
  const lasts = between(random, 100, 9000);
  const file = { kind: 'sound', name: `${of}`, lasts, width: 0, height: 0, heard: true, cue: { of: of ?? 'whoosh', hit: between(random, 0, lasts), gain: between(random, 1, 400) } } as const; // prettier-ignore
  const ways: Record<string, () => Project> = {
    cues: () => setCues(project, oneOf(random, [undefined, 1, 1, random() * 3 - 0.5])),
    cue: () => (item ? setCue(project, item.id, of) : project),
    putCue: () => (of && of !== NO_CUE ? putCue(project, file, `n${project.made + 1}`) : project),
  };
  const next = ways[kind]!();
  const check = () => {
    const bare = (one: Project) => all(one).map((item) => ({ ...item, cue: undefined }));
    if (!same(bare(next), bare(project))) return 'an item was changed';
    for (const { item: id, at, from, lasts, media } of cuesHeard(next)) {
      const layer = next.layers.find(({ items }) => items.some((one) => `cue ${one.id}` === id))!;
      const i = layer.items.findIndex((one) => `cue ${one.id}` === id);
      const before = layer.items[i - 1];
      const one = layer.items[i]!;
      const cut = before && endOf(before) > one.at ? (one.at + endOf(before)) / 2 : one.at;
      const { hit } = next.media.find((one) => one.id === media)!.cue!;
      if (Math.abs(at * 100 - from * 3000 + hit - cut * 100) > 1e-6) return `${id} does not fall on its cut`;
      if (at < 0 || from < 0 || lasts < 1 || at + lasts > Math.max(...all(next).map(endOf))) return `${id} is heard out of the video`; // prettier-ignore
    }
    return undefined;
  };
  return { name: kind, next, check };
}

/** The beats of music and where it changes, found, counted otherwise and marked more or less, by which no item is changed and each that is heard is in its item. */
function beaten(project: Project, random: Random): Done {
  const { media } = project;
  // Of one that has some, where there is any, as there is nothing to count otherwise in the rest.
  const some = media.filter(({ beats }) => beats?.at.length);
  const kind = some.length ? oneOf(random, ['found', 'twice', 'half', 'later', 'more', 'fewer'] as const) : 'found';
  const file = some.length ? oneOf(random, some).id : media.length ? oneOf(random, media).id : 'n9999';
  const step = 0.2 + random();
  const its = (lasts: number) => beats.beatsFrom(random() < 0.1 ? undefined : { at: Array.from({ length: between(random, 1, 60) }, (_, i) => i * step), bar: between(random, 0, 3) }, lasts); // prettier-ignore
  const changes = (lasts: number) => turns.turnsFrom(Array.from({ length: between(random, 0, 12) }, (_, i) => ({ at: i * step * 3, size: random() * 3 })), lasts); // prettier-ignore
  const next = kind === 'found' ? beats.putHeard(project, new Map(media.map(({ id, lasts }) => [id, { beats: its(lasts), turns: changes(lasts) }]))) : kind === 'more' || kind === 'fewer' ? turns[kind](project, file) : beats[kind](project, file); // prettier-ignore
  const check = () => {
    if (!same(next.layers, project.layers)) return 'an item was changed';
    if (kind === 'found' && beats.unheard(next).length) return 'one is still to be listened to';
    for (const item of all(next)) {
      const heard = beats.beatsOn(next, item).map(({ at }) => at);
      const turned = turns.turnsOn(next, item);
      if (turned.some((at, i) => at < item.at || at > endOf(item) || at < (turned[i - 1] ?? 0))) return `a change in ${item.id} is not in it`; // prettier-ignore
      if (heard.some((at, i) => at < item.at || at > endOf(item) || at < (heard[i - 1] ?? 0))) return `a beat of ${item.id} is not in it`; // prettier-ignore
    }
    return undefined;
  };
  return { name: `beats-${kind} ${file}`, next, check };
}

/** All cuts moved to where the music changes, by which the video stays as long as it is and no sound is moved. */
function fittedTo(from: Project, random: Random): Done {
  const wish = { reach: between(random, 3, 150), heard: random() < 0.5 };
  // Marked here, as what was marked before is seldom near a cut.
  const song = oneOf(random, [undefined, ...from.layers.flatMap(({ kind, items }) => (kind === 'sound' ? items.filter((one) => isMusic(from, one)) : []))]); // prettier-ignore
  const marked = song && 'media' in song.what ? song.what.media : undefined;
  const marks = (lasts: number) => turns.turnsFrom(Array.from({ length: 40 }, (_, i) => ({ at: i * (1 + random()) * 1.7, size: 2 })).sort((a, b) => a.at - b.at), lasts); // prettier-ignore
  const project = { ...from, media: from.media.map((one) => (one.id === marked ? { ...one, turns: marks(one.lasts) } : one)) }; // prettier-ignore
  const { project: done, moved, farthest } = fitToMusic(project, wish);
  const next = moved ? done : from;
  const check = () => {
    if (!moved) return done === project ? undefined : 'nothing was moved, and it is another project';
    if (farthest > wish.reach) return 'a cut was moved farther than was wanted';
    if (lengthOf(next) !== lengthOf(project)) return 'the video is not as long as it was';
    const turned = turnsIn(project);
    let count = 0;
    for (const [k, { kind, items }] of next.layers.entries()) {
      const was = project.layers[k]!.items;
      if (items.map(({ id }) => id).join() !== was.map(({ id }) => id).join()) return 'an item came or went';
      if (kind === 'sound' && !same(items, was)) return 'a sound was moved';
      const cuts = items.flatMap((_, i) => (i && endOf(was[i - 1]!) >= was[i]!.at ? [[cutAt(was, i), cutAt(items, i)] as const] : [])); // prettier-ignore
      count = Math.max(count, cuts.filter(([from, to]) => from !== to && !turned.includes(from) && turned.includes(to)).length); // prettier-ignore
    }
    return count < moved ? `of ${moved} cuts ${count} are on a change` : undefined;
  };
  return { name: 'toMusic', next, check };
}

const isEmpty = ({ what }: Item) => what.kind === 'empty';
/** A video begun as this one was, in which nothing that goes is anywhere, and all that stays is when it was. */
function begun(project: Project, random: Random): Done {
  const keeps = { music: random() < 0.8, clips: random() < 0.6, pictures: random() < 0.6, words: random() < 0.5 };
  const next = again(project, keeps);
  const check = () => {
    const files = Object.values(project.pack?.from?.files ?? {});
    const kept = next.media.filter(({ id }) => !files.includes(id));
    if (kept.some(({ kind, voice, cue }) => voice || (kind === 'video' && !keeps.clips) || (kind === 'sound' && !cue && !keeps.music))) return 'a file is there that was to go'; // prettier-ignore
    if (next.media.some(({ captions, words, tone }) => captions || words || tone)) return 'what was said in a file is there still'; // prettier-ignore
    if (next.post) return 'it has the post of the other';
    if (!keeps.words && next.script?.some(({ says }) => says.trim())) return 'it says what the other did';
    if (!same(next.script?.map(({ id, sees }) => [id, sees]), project.script?.map(({ id, sees }) => [id, sees]))) return 'its shots are others'; // prettier-ignore
    const pictures = (one: Project) => one.layers.filter(({ kind }) => kind === 'picture');
    const ends = (one: Project) => Math.max(0, ...pictures(one).flatMap(({ items }) => items.map(endOf)));
    if (ends(next) < ends(project)) return 'it is shorter than it was';
    for (const [i, { items }] of pictures(project).entries())
      for (const { at, lasts, what } of items)
        for (const frame of [at, at + lasts - 1]) {
          const there = pictures(next)[i]!.items.find((one) => one.at <= frame && frame < endOf(one));
          if (!there) return `nothing is there at ${frame}`;
          if (what.kind === 'title' && !pictures(next)[i]!.items.some((one) => one.what.kind === 'title' && one.at === at && one.lasts === lasts)) return 'a card is gone'; // prettier-ignore
        }
    return undefined;
  };
  return { name: 'again', next, check };
}
/** A file put where an empty place is, by which nothing else is changed, and nothing comes later than it did but where a voice is waited for. */
function filled(project: Project, random: Random): Done {
  const place = random() < 0.7 ? firstEmpty(project)! : oneOf(random, all(project).filter(isEmpty));
  const { id } = project.media.length ? oneOf(random, project.media) : { id: 'n9999' };
  const next = fill(project, place.id, id);
  const beside = new Set(panes.membersOf(project, place.id).map((one) => one.id));
  const check = () => {
    if (next === project) return undefined;
    const its = all(next).find((one) => one.id === place.id)!;
    if (!('media' in its.what) || its.what.media !== id || its.lasts > place.lasts)
      return 'it is not what is there now';
    if (all(next).filter(isEmpty).length !== all(project).filter(isEmpty).length - 1) return 'not one place less';
    for (const one of all(project)) {
      const now = all(next).find((other) => other.id === one.id);
      if (one.id === place.id) continue;
      // What was in the picture together with it goes as soon as it does.
      const sooner = beside.has(one.id) && !!now && now.lasts < one.lasts;
      if (!now || !same(now.what, one.what) || (now.lasts !== one.lasts && !sooner && !isEmpty(one) && one.what.kind !== 'image')) return `${one.id} was changed`; // prettier-ignore
    }
    return undefined;
  };
  return { name: 'fill', next, check };
}

/** Writes the post, or has it go by the script again, by which nothing else is changed, and says nothing that nobody did. */
function postedTo(project: Project, random: Random): Done {
  const place = oneOf(random, ['linkedin', 'youtube'] as const);
  const says = oneOf(random, [undefined, undefined, ...WORDS, posts.postOf(project, place), 'x'.repeat(4999) + '😀']);
  const next = posts.putPost(project, place, says);
  const check = () => {
    if (!same({ ...next, post: undefined }, { ...project, post: undefined })) return 'something else was changed';
    const { text, own } = posts.postFor(next, place);
    if (text !== (says ?? posts.postOf(project, place)).slice(0, text.length)) return 'it says something else';
    if (own && says === undefined) return 'it does not go by the script again';
    const [feed, film] = [posts.postOf(next, 'linkedin'), posts.postOf(next, 'youtube')];
    if (Math.max(feed.length, film.length) > 5000) return 'it is longer than a post can be';
    const bare = (words: string) => words.replace(/\s/g, '');
    const said = bare((next.script ?? []).map((shot) => shot.says).join(''));
    if (bare(feed) !== said.slice(0, bare(feed).length) || (feed.length < 4990 && bare(feed) !== said)) return 'it is not what the script says'; // prettier-ignore
    const { lines, why } = posts.chapterTimes(next);
    if (!!why !== !lines.length || lines.length === 1 || lines.length === 2) return 'its chapters are neither there nor not'; // prettier-ignore
    const starts = lines.map((one) => Number(one.slice(0, 2)) * 60 + Number(one.slice(3, 5)));
    const ends = [...starts.slice(1), Math.floor(lengthOf(next) / 30)];
    if (lines.length && (starts[0] !== 0 || starts.some((at, i) => ends[i]! - at < 10))) return 'its chapters are not as YouTube has them'; // prettier-ignore
    return film.endsWith(film ? lines.join('\n') : '') ? undefined : 'its chapters were left off';
  };
  return { name: `post ${place} ${says?.slice(0, 20)}`, next, check };
}

/** A clip in a layout, or in another or none, by which no file is lost, and nothing of another layout is changed. */
function laidOut(project: Project, random: Random): Done {
  const some = all(project).filter((one) => panes.canLayOut(one));
  const { id, panes: part } = oneOf(random, some);
  if (part && random() < 0.2) {
    const was = some.find((one) => one.id === id)!;
    const edge = oneOf(random, ['start', 'end'] as const);
    const to = Math.round(was.at + random() * (was.lasts + 60) - 30);
    const members = panes.membersOf(project, id);
    const next = panes.trimTogether(project, id, edge, to);
    const check = () => {
      for (const one of all(project)) {
        const now = all(next).find((other) => other.id === one.id);
        if (!now) return `${one.id} is gone`;
        const [its, own] = [one, was].map((each) => (edge === 'start' ? each.at : endOf(each)));
        if ((now.at !== one.at || now.lasts !== one.lasts) && (its !== own || !members.includes(one))) return `${one.id} was trimmed too`; // prettier-ignore
      }
      return undefined;
    };
    return { name: `together ${id} ${edge} ${to}`, next, check };
  }
  if (part && random() < 0.5) {
    const side = oneOf(random, ['left', 'right', 'top', 'bottom'] as const);
    const moves = random() < 0.4;
    const to = random() * 1.4 - 0.2;
    const next = moves ? panes.movePane(project, id, to, random()) : panes.setSide(project, id, side, to);
    const members = new Set(panes.membersOf(project, id).map((one) => one.id));
    const check = () => {
      for (const one of all(next)) {
        const was = all(project).find((other) => other.id === one.id)!;
        if (!same({ ...one, panes: 0 }, { ...was, panes: 0 })) return `${one.id} was changed`;
        if (same(one.panes, was.panes)) continue;
        if (!members.has(one.id) || (moves && one.id !== id)) return `${one.id} is in no layout with it`;
        for (const shape of ['wide', 'square', 'portrait', 'tall'] as const)
          if (shape !== next.frame && !same(one.panes![shape], was.panes![shape])) return `it is elsewhere in ${shape}`;
      }
      return undefined;
    };
    return { name: `pane of ${id} ${moves ? 'moved' : side} ${to}`, next, check };
  }
  const layout = oneOf(random, ['beside', 'over', 'corner', 'three', 'four', 'reveal', 'none', 'none'] as const);
  const before = panes.membersOf(project, id);
  const next = panes.layOut(project, id, layout);
  const check = () => {
    const why = panes.whyNot(project, id, layout);
    if (why) return next === project ? undefined : 'it cannot be, and yet something changed';
    const many = { none: 1, beside: 2, over: 2, corner: 2, reveal: 2, three: 3, four: 4 }[layout];
    const files = before.filter((one) => !isEmpty(one));
    for (const one of all(project)) {
      const now = all(next).find((other) => other.id === one.id);
      if (!now && !(isEmpty(one) && before.includes(one))) return `${one.id} is gone`;
      if (!now) continue;
      if (now.at !== one.at || now.lasts !== one.lasts || !same(now.what, one.what)) return `${one.id} was changed`;
      if (!before.includes(one) && !isDeepStrictEqual({ ...now, transition: 0 }, { ...one, transition: 0 })) return `${one.id} is in no layout with it, and was changed`; // prettier-ignore
    }
    const made = all(next).filter((one) => !all(project).some((other) => other.id === one.id));
    if (files.length > many || made.some((one) => !isEmpty(one)) || made.length > many - 1) return 'not as many as it has places'; // prettier-ignore
    return layout === 'none' && before.some((one) => all(next).some((other) => other.id === one.id && other.panes && !other.mount)) ? 'it is still in a part of the frame' : undefined; // prettier-ignore
  };
  return { name: `layout ${layout} of ${id}`, next, check };
}

/** A frame put round a clip, changed, taken off or written in, by which nothing else is changed, nor when it is there. */
function mounted(project: Project, random: Random): Done {
  const some = all(project).filter((one) => panes.canLayOut(one));
  const framed = some.filter(({ mount }) => mount);
  const { id, mount, panes: part } = oneOf(random, framed.length && random() < 0.7 ? framed : some);
  if (mount?.kind === 'browser' && random() < 0.6) {
    const next = setAddress(project, id, oneOf(random, ['', ' ', 'example.com/orders', 'x'.repeat(99), 'a\nb 😀']));
    return { name: `address of ${id}`, next, check: () => all(next).every((one, i) => same({ ...one, mount: 0 }, { ...all(project)[i], mount: 0 }) || one.id !== id) ? undefined : 'more than the address was changed' }; // prettier-ignore
  }
  const kind = oneOf(random, ['none', 'plain', 'browser', 'phone'] as const);
  const next = setMount(project, id, kind);
  const check = () => {
    if (whyNoMount(project, id)) return next === project ? undefined : 'it cannot be, and yet something changed';
    for (const [i, one] of all(next).entries()) {
      const was = all(project)[i]!;
      if (one.id !== id && !same(one, was)) return `${one.id} was changed`;
      if (one.id === id && !same([one.at, one.lasts, one.what, one.effects, one.zooms], [was.at, was.lasts, was.what, was.effects, was.zooms])) return 'more than what is round it was changed'; // prettier-ignore
      if (one.id === id && (one.mount?.kind ?? 'none') !== kind) return 'it has not what was asked for round it';
    }
    // Once on and off again leaves nothing behind.
    if (!part && kind !== 'none' && all(setMount(next, id, 'none')).some(({ id: its, panes }) => its === id && panes)) return 'its part of the picture stays'; // prettier-ignore
    return undefined;
  };
  return { name: `round ${id} ${kind}`, next, check };
}

function edit(project: Project, random: Random): Done {
  // Few have a window, and only that has an address.
  if (random() < (all(project).some(({ mount }) => mount?.kind === 'browser') ? 0.08 : 0.025) && all(project).some((one) => panes.canLayOut(one))) return mounted(project, random); // prettier-ignore
  if (random() < 0.01) return postedTo(project, random);
  if (random() < 0.012) return begun(project, random);
  if (random() < 0.05 && all(project).some((one) => panes.canLayOut(one))) return laidOut(project, random);
  if (random() < 0.15 && firstEmpty(project)) return filled(project, random);
  // Without music it has nothing to go by, and few have any.
  if (random() < (all(project).some((one) => isMusic(project, one)) ? 0.15 : 0.03)) return fittedTo(project, random);
  if (random() < 0.03) return beaten(project, random);
  if (random() < 0.025) return coloured(project, random);
  if (random() < 0.008) return readBy(project, random);
  if (random() < 0.025) return together(project, random);
  if (random() < 0.015) return cued(project, random);
  if (random() < 0.12) return write(project, random);
  if (random() < 0.16) return captioned(project, random);
  // More often where a chapter begins somewhere, as few have one and it is to be taken out again too.
  const chaptered = project.script?.some(({ chapter }) => chapter !== undefined);
  if (random() < (chaptered ? 0.15 : project.script ? 0.045 : 0.01)) return planned(project, random);
  if (project.script && random() < 0.05) return speak(project, random);
  if (project.script && random() < 0.08) return shoot(project, random);
  const items = all(project);
  const item = items.length ? oneOf(random, items) : undefined;
  const layer = project.layers.length ? oneOf(random, project.layers) : undefined;
  const near = () => {
    if (random() < 0.15) return between(random, -50, 9100);
    // About where things begin and end, which is where the rules are.
    const other = items.length ? oneOf(random, items) : undefined;
    return (other ? oneOf(random, [other.at, endOf(other)]) : 0) + between(random, -70, 70);
  };
  if (item && random() < 0.42) return useTool(project, items, random);
  // More often where one lies by itself in some shape, as what comes after that is what goes wrong.
  if (item && random() < (items.some(({ shapes }) => shapes) ? 0.2 : 0.08)) return shape(project, item, random);
  const kind = random();
  if (!item || kind < 0.16) {
    if (project.media.length < 3 || random() < 0.1) {
      const what = oneOf(random, ['video', 'image', 'sound', 'font'] as const);
      const lasts = what === 'image' || what === 'font' ? 0 : between(random, 100, 60_000);
      const heard = what === 'sound' || (what === 'video' && random() < 0.7);
      const [width, height] = oneOf(random, [[160, 96], [96, 160], [96, 96], [100, 130]] as const); // prettier-ignore
      const next = edits.addMedia(project, { kind: what, name: what, lasts, width, height, heard });
      return { name: `addMedia ${what} ${lasts}`, next };
    }
    if (layer && random() < 0.1) {
      // From the library: a file by an id that was given out before, and on a layer in the same step.
      const id = `n${project.made + between(random, 1, 3)}`;
      // All of it, or a part that is a frame at least.
      const long = between(random, 100, 60_000);
      const has = edits.addMediaAs(project, { kind: 'video', name: 'clip', lasts: long, width: 160, height: 96, heard: true }, id); // prettier-ignore
      const starts = between(random, 0, long - 100);
      const part = random() < 0.5 ? { from: starts, to: between(random, starts + 100, long) } : undefined;
      const next = has === project ? project : edits.add(has, layer.id, { media: id, ...(part ? { part } : {}) });
      const check = () => {
        if (next === project || next === has) return undefined;
        const [one, ...more] = all(next).filter((its) => !items.some((other) => other.id === its.id));
        if (more.length || !one || !('media' in one.what) || one.what.media !== id) return 'it is not what came';
        if (part && 'from' in one.what && (one.what.from !== part.from || one.lasts * 100 > part.to - part.from)) return 'it is not that part'; // prettier-ignore
        return next.media.length === project.media.length + 1 ? undefined : 'not one file more';
      };
      return { name: `clip ${id} on ${layer.id}`, next: next === has ? project : next, check };
    }
    if (!layer) return { name: 'addLayer', next: edits.addLayer(project, 'picture') };
    const given = random() < 0.15 ? { text: 'Hello', style: 'plain' } : { media: oneOf(random, project.media).id };
    const at = random() < 0.5 ? undefined : Math.max(0, near());
    const next = edits.add(project, layer.id, given, at);
    return {
      name: `add ${JSON.stringify(given)} to ${layer.id} at ${at}`,
      next,
      check: () => (next === project || all(next).length === items.length + 1 ? undefined : 'not one more'),
    };
  }
  const { id } = item;
  const its = (next: Project) => all(next).find((one) => one.id === id)!;
  if (kind < 0.34) {
    const [at, to] = [near(), random() < 0.25 ? layer?.id : undefined];
    const next = edits.move(project, id, at, to);
    return {
      name: `move ${id} to ${at} on ${to}`,
      next,
      check: () => {
        const moved = its(next);
        if (moved.lasts !== item.lasts || !same(moved.what, item.what)) return 'it is not the same shot';
        // Nothing else is changed but in when it comes, and that never sooner.
        for (const one of items) {
          const now = all(next).find((other) => other.id === one.id)!;
          if (one === item) continue;
          if (now.at < one.at || now.lasts !== one.lasts || !same(now.what, one.what)) return `${one.id} was changed`;
        }
        return undefined;
      },
    };
  }
  if (kind < 0.54) {
    const start = random() < 0.5;
    const at = near();
    const next = (start ? edits.trimStart : edits.trimEnd)(project, id, at);
    return {
      name: `trim ${start ? 'start' : 'end'} of ${id} to ${at}`,
      next,
      check: () => {
        const now = its(next);
        if (start ? endOf(now) !== endOf(item) : now.at !== item.at) return 'its other end was moved';
        const [was, is] = start ? [item.at, now.at] : [endOf(item), endOf(now)];
        if ((is - was) * (at - was) < 0 || Math.abs(is - was) > Math.abs(at - was)) return 'it went the wrong way';
        if (!variesAs(now, start ? later(item, is - was) : longer(item, now.lasts))) return 'it moves otherwise';
        return keeps(item, now) ?? (others(project, next, id) ? undefined : 'another was changed');
      },
    };
  }
  if (kind < 0.66) {
    const at = random() < 0.8 ? item.at + between(random, 0, item.lasts) : near();
    const next = edits.split(project, id, at);
    return {
      name: `split ${id} at ${at}`,
      next,
      check: () => {
        if (next === project) return undefined;
        if (all(next).length !== items.length + 1) return 'it is not in two';
        const held = item.what.kind === 'image' || isEmpty(item) || item.what.kind === 'title';
        for (let frame = Math.max(0, item.at - 3); frame < endOf(item) + 3; frame++) {
          if (!same(onAt(project, frame), onAt(next, frame))) return `it can be seen at ${frame}`;
          if (!same(heardAt(project, frame), heardAt(next, frame))) return `it can be heard at ${frame}`;
          if (frame === item.at && !same(cuesHeard(project), cuesHeard(next)))
            return 'what comes with shots is heard otherwise';
          if (frame % 5) continue;
          // How long a picture or a card has been there begins again, and that alone.
          const plain = (one: Project) => JSON.stringify(seenAt(one, frame).map((seen) => ('one' in seen ? { ...seen.one, item: '' } : { ...seen, from: { ...seen.from, item: '' }, to: { ...seen.to, item: '' } }))).replace(/,?"(?:appears|leaves)":\{[^}]*\}/g, '').replace(held ? /"seconds":[^,]+/g : /"from":-?\d+/g, ''); // prettier-ignore
          if (plain(project) !== plain(next)) return `it is drawn otherwise at ${frame}`;
          const words = (one: Project) => seenAt(one, frame).flatMap((seen) => ('one' in seen ? [seen.one] : [seen.from, seen.to])).map(({ arriving }) => arriving ?? 0); // prettier-ignore
          if (!same(words(project), words(next))) return `its words come otherwise at ${frame}`;
        }
        return undefined;
      },
    };
  }
  if (kind < 0.72) {
    const close = random() < 0.5;
    const ids = random() < 0.2 ? [id, oneOf(random, items).id] : [id];
    const next = edits.remove(project, ids, close);
    const left = items.filter((one) => !ids.includes(one.id));
    return {
      name: `remove ${ids.join()} ${close ? 'and close' : ''}`,
      next,
      check: () => {
        if (!same(all(next).map((one) => one.id), left.map((one) => one.id))) return 'the wrong ones are gone'; // prettier-ignore
        return close || left.every((one) => all(next).find((other) => other.id === one.id)!.at === one.at) ? undefined : 'another was moved'; // prettier-ignore
      },
    };
  }
  if (kind < 0.8) {
    const frames = between(random, -5, 200);
    const next = edits.setJoin(project, id, frames);
    return { name: `join ${id} by ${frames}`, next, check: () => (same(its(next).what, item.what) ? undefined : 'it is another shot') }; // prettier-ignore
  }
  if (kind < 0.85) {
    const lasts = between(random, 0, 400);
    const next = edits.setLength(project, id, lasts);
    return { name: `length of ${id} ${lasts}`, next, check: () => {
      if (its(next).at !== item.at) return 'it was moved';
      return variesAs(its(next), longer(item, its(next).lasts)) ? keeps(item, its(next)) : 'it moves otherwise';
    } }; // prettier-ignore
  }
  if (kind < 0.9) {
    const speed = between(random, 10, 450);
    const next = edits.setSpeed(project, id, speed);
    const check = () => {
      const [was, is] = [item.what, its(next).what];
      if (!('speed' in was) || !('speed' in is)) return 'it has no speed';
      return variesAs(its(next), quicker(item, its(next).lasts, was.speed / is.speed))
        ? undefined
        : 'it moves otherwise';
    };
    return { name: `speed of ${id} ${speed}`, next, check };
  }
  if (kind < 0.908) {
    const fit = oneOf(random, ['whole', 'fill', 'cover'] as const);
    const next = edits.change(project, id, { fit });
    return {
      name: `fit of ${id} ${fit}`,
      next,
      check: () => {
        const { fit: was, ...rest } = its(next);
        const before = { ...item };
        delete (before as { fit?: unknown }).fit;
        if ((was ?? 'whole') !== fit) return 'it does not lie as it was told to';
        return same(rest, before) && others(project, next, id) ? undefined : 'something else was changed';
      },
    };
  }
  if (kind < 0.922) {
    const frame = oneOf(random, ['wide', 'tall', 'square', 'portrait'] as const);
    const next = edits.setFrame(project, frame);
    const check = () => (next.frame === frame && same(next.layers, project.layers) ? undefined : 'it is not the same in another shape'); // prettier-ignore
    return { name: `frame ${frame}`, next, check };
  }
  if (kind < 0.938) {
    const [least, most, of] = oneOf(random, [[-3, 4, 'x'], [-3, 4, 'x'], [0, 12, 'size'], [-0.5, 1.5, 'opacity'], [-0.5, 1.5, 'opacity'], [0, 3, 'volume']] as const); // prettier-ignore
    const to = varying(random, least, most);
    return { name: `${of} of ${id} ${JSON.stringify(to)}`, next: edits.change(project, id, { [of]: to }) };
  }
  if (kind < 0.965) {
    const words = oneOf(random, WORDS);
    const file =
      project.media.length && random() < 0.7 ? oneOf(random, project.media).id : oneOf(random, ['', 'n9999']);
    if (random() < 0.25) {
      const packed = oneOf(random, PACKS);
      const ids = Object.fromEntries(packed.media.flatMap(({ id }, i) => (random() < 0.8 ? [[id, `n${project.made + 1 + i}`]] : []))); // prettier-ignore
      const roll = random();
      const next = roll < 0.7 ? wear(project, packed, ids) : roll < 0.9 ? takeFile(project, packed, 'n3', `n${project.made + 1}`) : takeOff(project); // prettier-ignore
      return { name: `wear ${packed.from.id} ${packed.from.made} ${JSON.stringify(ids)}`, next, check: () => (same(next.layers, project.layers) ? undefined : 'an item was changed') }; // prettier-ignore
    }
    if (random() < 0.4) {
      const changes = oneOf(random, [{ always: { name: words } }, { fonts: { heading: file } }, { colours: { ink: oneOf(random, ['#123456', 'red']) } }]); // prettier-ignore
      const next = edits.setPack(project, changes);
      const check = () => (same(next.layers, project.layers) ? undefined : 'an item was changed');
      return { name: `pack ${JSON.stringify(changes).slice(0, 60)}`, next, check };
    }
    const title = items.find(({ what }) => what.kind === 'title');
    if (!title || random() < 0.1) {
      const style = oneOf(random, [
        'title',
        'credits',
        'strip',
        'chapter',
        'list',
        'ticker',
        'bars',
        'chat',
        'countdown',
        'map',
        'labels',
      ] as const);
      const next = edits.addCard(project, style, Math.max(0, near()), layer?.id);
      const check = () => {
        const made = all(next).find((one) => one.id === edits.idOf(next));
        return made?.what.kind === 'title' && made.what.style === style ? undefined : 'it is not the card';
      };
      return { name: `card ${style}`, next, check };
    }
    const changes = oneOf(random, [{ text: words }, { words: { topic: words } }, { picture: file }, { style: 'credits' }]); // prettier-ignore
    const next = edits.setTitle(project, title.id, changes);
    const check = () => (others(project, next, title.id) ? undefined : 'another was changed');
    return { name: `title ${title.id} ${JSON.stringify(changes).slice(0, 60)}`, next, check };
  }
  if (kind < 0.97) {
    const effects: Effect[] = [
      { id: 'Blur', settings: { radius: varying(random, -3, 3) }, strength: varying(random, 0, 1) },
    ];
    return { name: `effects of ${id}`, next: edits.setEffects(project, id, effects) };
  }
  if (kind < 0.976 && project.media.length)
    return { name: 'removeMedia', next: edits.removeMedia(project, oneOf(random, project.media).id) };
  if (kind < 0.98 || !layer) return { name: 'addLayer', next: edits.addLayer(project, oneOf(random, ['picture', 'sound'] as const)) }; // prettier-ignore
  if (random() < 0.25) return { name: 'setLayerName', next: edits.setLayerName(project, layer.id, oneOf(random, ['', ' ', 'B roll', 'x'.repeat(50), '  two  words 😀'])) }; // prettier-ignore
  if (random() < 0.6) return { name: 'moveLayer', next: edits.moveLayer(project, layer.id, between(random, -1, 6)) };
  return { name: 'removeLayer', next: edits.removeLayer(project, layer.id) };
}

/** That what is said to be drawn and heard is what the long way round says is there. */
function shows(project: Project, frame: number): string | undefined {
  const its = (item: string) =>
    filmed(
      project,
      all(project).find(({ id }) => id === item)!,
    );
  const [caption, those] = [captionAt(project, frame)?.says, saidAt(project, frame)];
  if (caption === undefined ? those.length : !those.includes(caption)) return `${caption} is said at ${frame} and not ${those.join()}`; // prettier-ignore
  const backed = backedAt(project, frame);
  if ((seenAt(project, frame)[0]?.layer === 'backdrop') !== backed) return `there is ${backed ? 'nothing' : 'a background'} behind what is said at ${frame}`; // prettier-ignore
  if (seenAt(project, frame).length !== layersAt(project, frame).length + (caption === undefined ? 0 : 1) + (backed ? 1 : 0)) return `the caption is not seen at ${frame}`; // prettier-ignore
  const seen = layersAt(project, frame);
  // What is said to stand still is to be drawn the same at the next frame, and what is not is to differ in something.
  const plain = (frame: number) => layersAt(project, frame).map((one) => ('one' in one ? { ...one.one, seconds: 0, clock: 0 } : undefined)); // prettier-ignore
  const still = stillsIn(project).find(({ from, to }) => from <= frame && frame + 1 < to);
  const [now, next] = [plain(frame), plain(frame + 1)];
  if (still?.items.some(({ id }) => { const its = now.find((one) => one?.item === id); return !its || 'speed' in its.what || its.arriving || !same(its, next.find((one) => one?.item === id)); })) return `it does not stand still at ${frame}`; // prettier-ignore
  const stands = now.length > 0 && now.every((one) => one && !('speed' in one.what) && !one.effects.length && !one.arriving) && same(now, next); // prettier-ignore
  const varies = () => now.some((one) => { const { place: { x, y, size, turn }, opacity } = its(one!.item); return [opacity, x, y, size, turn].some((value) => typeof value !== 'number') || (its(one!.item).shapes ?? its(one!.item).zooms ?? its(one!.item).marks); }); // prettier-ignore
  if (stands && !varies() && !still) return `it stands still at ${frame}, which is not said`;
  // Of an empty place nothing is seen, nor of becoming it.
  const without = (on: string) => on.split(' becomes ').filter((one) => one !== 'empty').join(' becomes '); // prettier-ignore
  const pictures = onAt({ ...project, layers: project.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => filmed(project, one)) })) }, frame).map(without).filter((on, i) => on && project.layers[i]!.kind === 'picture'); // prettier-ignore
  const every = seen.flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to]));
  const gone = every.map(({ item, place, pane }) => missed(project, its(item), frame, place, pane));
  // What is left for a clip in its frame is inside the part that the two of them have.
  for (const { item, pane, mount } of every) {
    const all = its(item).panes?.[project.frame];
    if (!mount !== !its(item).mount) return `${item} has something round it or not, and that is not what is drawn`;
    const by = 1.01 / 1080;
    if (mount && (pane!.x < all!.x - by || pane!.y < all!.y - by || pane!.x + pane!.wide > all!.x + all!.wide + by || pane!.y + pane!.high > all!.y + all!.high + by || pane!.wide <= 0 || pane!.high <= 0)) return `${item} is out of its frame`; // prettier-ignore
  }
  const wrong = gone.find(Boolean);
  if (wrong) return `${wrong} at ${frame}`;
  const others = every.filter(({ item, place, fit = 'whole' }, i) => gone[i] === false && !same({ ...place, fit }, lies(its(item), frame, project.frame))); // prettier-ignore
  if (others.length) return `${others[0]!.item} is not where it lies in ${project.frame} at ${frame}`;
  const said = seen.map((one) => ('one' in one ? [one.one] : [one.from, one.to]).map((shown) => sourceAt(its(shown.item), frame)).join(' becomes ')); // prettier-ignore
  if (!same(said, pictures)) return `${JSON.stringify(said)} is drawn at ${frame} and not ${JSON.stringify(pictures)}`;
  for (const one of seen) {
    if ('progress' in one && !(one.progress > 0 && one.progress < 1)) return `a transition is ${one.progress} through`;
    for (const { item, seconds, what } of 'one' in one ? [one.one] : [one.from, one.to]) {
      const part = / at (.*)$/.exec(sourceAt(its(item), frame))?.[1];
      const [on, file] = [its(item).what, 'media' in what ? project.media.find(({ id }) => id === what.media) : undefined]; // prettier-ignore
      if ('media' in on && on.media !== file?.id) return `${item} is seen by ${file?.id} at ${frame}`;
      // One that is not in step holds its first or its last.
      if (part && Math.abs(seconds - 0.001 - Math.max(0, Math.min(file!.lasts, Number(part))) / 3000) > 1e-9) return `${item} is ${seconds} s into its file at ${frame}`; // prettier-ignore
    }
  }
  return undefined;
}

it(`goes on being a project through ${STEPS} edits at random, from seeds ${first} to ${last}`, () => {
  const [made, refused] = [new Map<string, number>(), new Map<string, number>()];
  for (let seed = first; seed <= last; seed++) {
    const random = randomFrom(seed);
    let history = historyOf(frozen(newProject(oneOf(random, ['wide', 'tall', 'square', 'portrait'] as const))));
    const texts = [writeProject(history.now)];
    const names: string[] = [];
    const fail = (what: string) => expect.fail(`Seed ${seed}: ${what}.\n${names.slice(-12).join('\n')}`);
    for (let step = 0; step < STEPS; step++) {
      const project = history.now;
      const { name, next, check } = edit(project, random);
      names.push(name);
      const kind = name.split(' ')[0]!;
      if (next === project) refused.set(kind, (refused.get(kind) ?? 0) + 1);
      else {
        made.set(kind, (made.get(kind) ?? 0) + 1);
        frozen(next);
        const wrong = broken(next)[0] ?? unwoven(next, woven(next), captionsIn(next).length) ?? check?.();
        if (wrong) fail(wrong);
        for (let i = 0; i < 4; i++) {
          const near = all(next).length ? endOf(oneOf(random, all(next))) - between(random, 0, 40) : 0;
          const other = shows(next, Math.max(0, near));
          if (other) fail(other);
        }
        if (heardIn(next).some(({ from, lasts, comes, goes, gone, left }) => from < 0 || lasts < 1 || gone > comes || left > goes)) fail('it is heard wrongly'); // prettier-ignore
        // It is known by a picture just where there is one to be had, and that is as it is in the video.
        const face = faceOf(next);
        if (!face !== !next.layers.some(({ kind, items }) => kind === 'picture' && items.some((one) => !isEmpty(one)))) fail('it has a picture of nothing, or none'); // prettier-ignore
        const still = {
          ...next,
          layers: next.layers.map((layer) => ({ ...layer, items: layer.items.map(edits.atRest) })),
        };
        if (face && !same(layersAt(face.project, face.frame), layersAt(still, face.frame))) fail('its picture is not of the video'); // prettier-ignore
        const text = writeProject(next);
        const read = readProject(JSON.parse(text));
        if (!('project' in read) || read.problems.length || !isDeepStrictEqual(read.project, next)) fail('it is not read as it was written'); // prettier-ignore
        texts.push(text);
      }
      history = did(history, next);
      if (random() < 0.1) {
        const back = between(random, 1, 5);
        for (let i = 0; i < back && history.past.length; i++) {
          history = undone(history);
          texts.pop();
          if (writeProject(history.now) !== texts.at(-1)) fail('undoing did not bring it back');
        }
      }
    }
    // All the way back, and all the way on.
    for (let i = texts.length - 2; i >= 0; i--) {
      history = undone(history);
      if (writeProject(history.now) !== texts[i]) fail(`${i} back is not what it was`);
    }
    if (history.past.length) fail('there is more to undo than was done');
    for (let i = 1; i < texts.length; i++) {
      history = redone(history);
      if (writeProject(history.now) !== texts[i]) fail(`${i} on again is not what it was`);
    }
  }
  // It has done each thing, and often, or there would be nothing in its having found no fault.
  if (process.env.FUZZ_SAY)
    process.stderr.write(
      `${JSON.stringify(Object.fromEntries(made))}\n${JSON.stringify(Object.fromEntries(refused))}\n`,
    );
  if (last - first >= 100)
    for (const kind of [
      'addMedia',
      'add',
      'move',
      'trim',
      'split',
      'remove',
      'join',
      'length',
      'speed',
      'x',
      'opacity',
      'fit',
      'frame',
      'placed',
      'asOthers',
      'effects',
      'card',
      'title',
      'pack',
      'wear',
      'alike',
      'removeMedia',
      'addLayer',
      'moveLayer',
      'setLayerName',
      'removeLayer',
      ...TOOLS,
      ...CAPTIONING,
      'addShot',
      'changeShot',
      'moveShot',
      'splitShot',
      'joinShot',
      'pasteShots',
      'removeShot',
      'addPart',
      'setPart',
      'setChapter',
      'joinChapter',
      'spare',
      'fit',
      'letBe',
      'trim',
      'voice',
      'aloud',
      'film',
      'shotOf',
      'lineUp',
      ...['beats-found', 'beats-twice', 'beats-half', 'beats-later', 'beats-more', 'beats-fewer'],
      'toMusic',
      'again',
      'round',
      'address',
      'layout',
      'pane',
      'together',
      'fill',
      'colour-grade',
      'colour-evened',
      'colour-measured',
      'colour-ungraded',
      'cues',
      'cue',
      'putCue',
    ])
      // prettier-ignore
      expect(made.get(kind) ?? 0, kind).toBeGreaterThan(5);
});
