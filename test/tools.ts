/** What the editing tools do, at random, for the fuzzer, with what ought to be true of each alone. */
import { crop } from '../src/core/cropping';
import { addRecording, removeRecording, setRecordingBy } from '../src/core/recordings';
import { filmed } from './rules';
import { cardOf } from '../src/core/cards';
import { isDeepStrictEqual as same } from 'node:util';
import { copied, duplicated, lookLike, moveAll, pasted } from '../src/core/blocks';
import {
  addMedia,
  idOf,
  appearAlike,
  enoughOf,
  lengthen,
  setAppears,
  setCaptionsAppear,
  setLeaves,
  trimEnd,
} from '../src/core/edits';
import { cutAll, cutAway, cuttable, spokenIn, withPair } from '../src/core/silences';
import { addSound, punch, setFades, setUnder, soundApart, withMusic, missing } from '../src/core/tools';
import { withTitles } from '../src/core/shots';
import type { Item, Project } from '../src/core/project';
import { addMark, MARKS, removeMark, setMark, type Drawn } from '../src/core/marks';
import { addZoom, removeZoom, setZoom } from '../src/core/zoom';
import { longer, MOVING, useMotion } from './moving';
import { between, oneOf, type Random } from './random';
import { heardAt, onAt } from './rules';

export interface Done {
  readonly name: string;
  readonly next: Project;
  /** What ought to be true of this edit alone, or what is wrong. */
  readonly check?: () => string | undefined;
}
const all = ({ layers }: Project) => layers.flatMap(({ items }) => items);
/** All of an item but where it is, which it is, and how it comes of the one before. */
const self = (item: Item) => ({ ...item, id: 0, at: 0, transition: 0 });

/** Whether all these are as they were to each other, and all others as they were, and none of those sooner. */
function together(before: Project, after: Project, mine: readonly Item[], now: readonly Item[]): string | undefined {
  if (now.length !== mine.length || !now.every((one, i) => same(self(one), self(mine[i]!)))) return `they are not the same shots`; // prettier-ignore
  if (now.some((one, i) => one.at - mine[i]!.at !== now[0]!.at - mine[0]!.at)) return 'they are not as they were to each other'; // prettier-ignore
  for (const one of all(before)) {
    if (mine.some(({ id }) => id === one.id && now.some((its) => its.id === id))) continue;
    const its = all(after).find(({ id }) => id === one.id);
    if (!its || its.at < one.at || !same(self(its), self(one))) return `${one.id} was changed`;
  }
  return undefined;
}

/** The names of all of them, which are to have been done often. */
export const TOOLS = [
  'moveAll',
  'paste',
  'duplicate',
  'look',
  'fades',
  'apart',
  'punch',
  'silences',
  'under',
  'music',
  'follow',
  'allSilences',
  'bothCards',
  ...MOVING,
  'comes',
  'allCome',
  'captionsCome',
  'lengthen',
  'zoom',
  'changeZoom',
  'removeZoom',
  'mark',
  'changeMark',
  'removeMark',
  'recording',
  'recordingBy',
  'removeRecording',
  'crop',
];

/** A box, mostly in the picture, and now and then of no size or past its edges. */
const boxed = (random: Random) => oneOf(random, [[random() * 0.8, random() * 0.8, random() * 0.5, random() * 0.5], [random() - 0.3, random() - 0.3, 1, 1], [0.5, 0.5, 0.3, 0.3], [0, 0, 1, random()], [0.5, 0.5, 0, 0.5]] as const); // prettier-ignore
/** An item as it is seen, as what is drawn is on what is on show. */
const seen = (project: Project, id: string) =>
  filmed(
    project,
    all(project).find((one) => one.id === id)!,
  );
/** Whether nothing was changed but the zooms of one item, and those of no other. */
const butZooms = (before: Project, after: Project, id: string) => {
  const rest = ({ layers }: Project) => layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, zooms: undefined, recordings: one.recordings?.map((its) => ({ ...its, zooms: undefined })) } : one)) })); // prettier-ignore
  return JSON.stringify(rest(before)) === JSON.stringify(rest(after)) ? undefined : 'more was changed than its zooms';
};
function newZoom(project: Project, { id, at, lasts, zooms = [] }: Item, random: Random): Done {
  const line = at + between(random, -5, lasts + 5);
  const next = addZoom(project, id, line, boxed(random));
  const check = () => {
    const now = seen(next, id).zooms!;
    const made = now.find((one) => !zooms.some((its) => its.id === one.id));
    if (now.length !== zooms.length + 1 || !made || !same(now.filter((one) => one !== made), zooms)) return 'not one more zoom'; // prettier-ignore
    const into = line - at;
    if (made.at > into || made.at < 0 || made.at + made.lasts > lasts || made.lasts < 15 || made.lasts > 90) return 'it is there for no time that it can be'; // prettier-ignore
    return butZooms(project, next, id);
  };
  return { name: `zoom on ${id} at ${line}`, next, check };
}
function changeZooms(project: Project, { id, at, lasts, zooms }: Item, random: Random): Done {
  const was = oneOf(random, zooms!);
  const now = (next: Project) => seen(next, id).zooms ?? [];
  const others = (all: readonly { id: string }[]) => all.filter((one) => one.id !== was.id);
  const check = (next: Project) =>
    same(others(now(next)), others(zooms!)) ? butZooms(project, next, id) : 'another was changed';
  if (random() < 0.35) {
    const next = removeZoom(project, id, was.id);
    return { name: `removeZoom ${was.id} of ${id}`, next, check: () => (now(next).length === zooms!.length - 1 ? check(next) : 'it is still there') }; // prettier-ignore
  }
  const to = at + between(random, -30, lasts + 30);
  const by = oneOf(random, [{ at: to }, { from: to }, { to }, { box: boxed(random) }, { at: NaN }]);
  const next = setZoom(project, id, was.id, by);
  return { name: `changeZoom ${was.id} of ${id} ${JSON.stringify(by)}`, next, check: () => {
    const its = now(next).find((one) => one.id === was.id)!;
    if ('at' in by && its.lasts !== was.lasts) return 'it is not as long as it was';
    if ('from' in by && its.at + its.lasts !== was.at + was.lasts) return 'its end was moved';
    if ('to' in by && its.at !== was.at) return 'its start was moved';
    if (!('box' in by) && !same(its.box, was.box)) return 'its box was changed';
    return check(next);
  } }; // prettier-ignore
}

/** Whether nothing was changed but what is drawn on one item, and that of no other. */
const butMarks = (before: Project, after: Project, id: string) => {
  const rest = ({ layers }: Project) => layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, marks: undefined, recordings: one.recordings?.map((its) => ({ ...its, marks: undefined })) } : one)) })); // prettier-ignore
  return JSON.stringify(rest(before)) === JSON.stringify(rest(after)) ? undefined : 'more was changed than its marks';
};
/** Now and then past the edges of the picture. */
const spot = (random: Random) => [random() * 1.2 - 0.1, random() * 1.2 - 0.1] as const;
const drawnBy = (random: Random): Drawn => ({
  ...{ kind: oneOf(random, MARKS), from: spot(random), to: spot(random) },
  ...(random() < 0.3 ? { colour: oneOf(random, ['ink', 'second', 'paper', 'accent'] as const) } : {}),
  ...(random() < 0.3 ? { wide: oneOf(random, ['thin', 'thick'] as const) } : {}),
});
function newMark(project: Project, { id, at, lasts, marks = [] }: Item, random: Random): Done {
  const line = at + between(random, -5, lasts + 5);
  const next = addMark(project, id, line, drawnBy(random));
  const check = () => {
    const now = seen(next, id).marks!;
    const made = now.find((one) => !marks.some((its) => its.id === one.id));
    if (now.length !== marks.length + 1 || !made || !same(now.filter((one) => one !== made), marks)) return 'not one more mark'; // prettier-ignore
    if (made.at > line - at || made.at < 0 || made.at + made.lasts > lasts || made.lasts < 15 || made.lasts > 90) return 'it is there for no time that it can be'; // prettier-ignore
    return butMarks(project, next, id);
  };
  return { name: `mark on ${id} at ${line}`, next, check };
}
function changeMarks(project: Project, { id, at, lasts, marks }: Item, random: Random): Done {
  const was = oneOf(random, marks!);
  const now = (next: Project) => seen(next, id).marks ?? [];
  const others = (all: readonly { id: string }[]) => all.filter((one) => one.id !== was.id);
  const check = (next: Project) =>
    same(others(now(next)), others(marks!)) ? butMarks(project, next, id) : 'another was changed';
  if (random() < 0.4) {
    const next = removeMark(project, id, was.id);
    return { name: `removeMark ${was.id} of ${id}`, next, check: () => (now(next).length === marks!.length - 1 ? check(next) : 'it is still there') }; // prettier-ignore
  }
  const to = at + between(random, -30, lasts + 30);
  const { kind, colour = 'accent', wide = 'usual' } = drawnBy(random);
  const by = oneOf(random, [{ at: to }, { from: to }, { to }, { ends: [spot(random), spot(random)] as const }, { kind }, { colour, wide }, { at: NaN }] as const); // prettier-ignore
  const next = setMark(project, id, was.id, by);
  return { name: `changeMark ${was.id} of ${id} ${JSON.stringify(by)}`, next, check: () => {
    const its = now(next).find((one) => one.id === was.id)!;
    if ('at' in by && its.lasts !== was.lasts) return 'it is not as long as it was';
    if ('from' in by && its.at + its.lasts !== was.at + was.lasts) return 'its end was moved';
    if ('to' in by && its.at !== was.at) return 'its start was moved';
    if (!('ends' in by) && !same([its.from, its.to], [was.from, was.to])) return 'it goes somewhere else';
    return check(next);
  } }; // prettier-ignore
}

/** The one of two lists in which there is nothing but what a recording is to others. */
const filesOf = ({ what, recordings = [] }: Item) => ['media' in what ? what.media : undefined, ...recordings.map(({ media }) => media)]; // prettier-ignore
/** Another recording of something, one put in step, or one taken off: nothing of when it is or what is heard of it changes. */
function recorded(project: Project, any: Item, random: Random): Done {
  const some = all(project).filter(({ recordings }) => recordings);
  const pictures = all(project).filter(({ what }) => what.kind === 'video' || what.kind === 'image');
  const item = some.length && random() < 0.85 ? oneOf(random, some) : pictures.length ? oneOf(random, pictures) : any;
  const { id, recordings = [] } = item;
  const plain = (from: Project) =>
    all(from).map((one) =>
      Object.fromEntries(Object.entries(one).filter(([key]) => !['recordings', 'shapes', 'panes'].includes(key))),
    );
  const now = (from: Project) => all(from).find((one) => one.id === id)!;
  const isSame = (next: Project) => (same(plain(project), plain(next)) ? undefined : 'more was changed than what it is seen by'); // prettier-ignore
  if (recordings.length && random() < 0.6) {
    const { media, by: was = 0 } = oneOf(random, recordings);
    if (random() < (item.what.kind === 'image' ? 0.8 : 0.25)) {
      const next = removeRecording(project, id, media);
      return { name: `removeRecording ${media} of ${id}`, next, check: () => (filesOf(now(next)).includes(media) ? 'it is there still' : isSame(next)) }; // prettier-ignore
    }
    const by = oneOf(random, [0, NaN, 1e9, ...[1, 2, 3].map(() => between(random, -5000, 5000))]);
    const next = setRecordingBy(project, id, media, by);
    return { name: `recordingBy ${media} of ${id} ${by}`, next, check: () => {
      const its = now(next).recordings!.find((one) => one.media === media)!;
      if (!same(now(next).shapes, item.shapes) || (its.by ?? 0) === was) return 'it is not put in step, or elsewhere';
      return isSame(next);
    } }; // prettier-ignore
  }
  // Most often one that has just come, as few are of the same kind and another form.
  const kind = item.what.kind === 'image' ? 'image' : 'video';
  const [width, height] = oneOf(random, [[160, 96], [96, 160], [96, 96], [100, 130]] as const); // prettier-ignore
  const comes = random() < 0.7;
  const from = comes ? addMedia(project, { kind, name: 'other', lasts: kind === 'image' ? 0 : between(random, 100, 20_000), width, height, heard: false }) : project; // prettier-ignore
  const media = comes ? idOf(from) : project.media.length ? oneOf(random, project.media).id : 'none';
  const on = addRecording(from, id, media);
  // Some are put in step at once, as not many are left by the time that one is come back to.
  const by = kind === 'video' && random() < 0.4 ? between(random, -5000, 5000) : undefined;
  const next = on === from ? project : by === undefined ? on : setRecordingBy(on, id, media, by);
  return { name: `${by === undefined ? 'recording' : 'recordingBy'} ${media} of ${id}`, next, check: () => {
    if (!filesOf(now(next)).includes(media)) return 'it is not there';
    const shown = (['wide', 'tall', 'square', 'portrait'] as const).map((frame) => filmed({ ...next, frame }, now(next)).what); // prettier-ignore
    return shown.some((what) => 'media' in what && what.media === media) ? isSame(next) : 'it is never seen';
  } }; // prettier-ignore
}
/** A part that is to be shown in one shape: what is in the box is in the frame, and no other shape is changed. */
function cropped(project: Project, item: Item, random: Random): Done {
  const { id } = item;
  const box = boxed(random);
  const next = crop(project, id, box);
  return { name: `crop ${id} ${JSON.stringify(box)}`, next, check: () => {
    const now = all(next).find((one) => one.id === id)!;
    const others = (one: Item) => ({ ...one, shapes: { ...one.shapes, [project.frame]: undefined } });
    return same(others(now), others(item)) && now.shapes?.[project.frame]?.fit === 'cover' ? undefined : 'more was changed than where it is here'; // prettier-ignore
  } }; // prettier-ignore
}

export function useTool(project: Project, items: readonly Item[], random: Random): Done {
  if (random() < 0.45) return useMotion(project, items, random);
  const some = items.filter(() => random() < 0.4);
  const mine = some.length ? some : [oneOf(random, items)];
  const ids = mine.map(({ id }) => id);
  const by = (next: Project) => ids.map((id) => all(next).find((one) => one.id === id)!);
  const fresh = (next: Project) => all(next).filter(({ id }) => !items.some((one) => one.id === id));
  const layer = random() < 0.2 ? oneOf(random, project.layers).id : undefined;
  // Most look like each other, so there is often nothing to give.
  const own = items.map((one) => filmed(project, one));
  const into = own.filter(({ zooms }) => zooms);
  if (into.length && random() < 0.6) return changeZooms(project, oneOf(random, into), random);
  // Few have any, and what there is to do with those is done while they are there.
  if (random() < (items.some(({ recordings }) => recordings) ? 0.5 : 0.12)) return recorded(project, mine[0]!, random);
  if (random() < 0.04) return cropped(project, mine[0]!, random);
  const on = own.filter(({ marks }) => marks);
  if (on.length && random() < 0.7) return changeMarks(project, oneOf(random, on), random);
  switch (
    oneOf(random, [
      ...TOOLS.filter((name) => !MOVING.includes(name) && !/ecording|crop/.test(name)),
      'look',
      'look',
      // Few items are videos that are heard, with room for their sound on a layer of its own.
      ...['apart', 'apart', 'apart', 'apart', 'apart', 'apart'],
      'comes',
      'comes',
      'lengthen',
      'punch',
      'zoom',
      'zoom',
      'zoom',
    ])
  ) {
    case 'zoom':
    case 'changeZoom':
    case 'removeZoom': {
      const pictures = items.filter(({ what }) => what.kind === 'video' || what.kind === 'image');
      const one = filmed(project, oneOf(random, pictures.length && random() < 0.95 ? pictures : items));
      return one.zooms && random() < 0.5 ? changeZooms(project, one, random) : newZoom(project, one, random);
    }
    case 'mark':
    case 'changeMark':
    case 'removeMark': {
      const pictures = items.filter(({ what }) => what.kind === 'video' || what.kind === 'image');
      const one = filmed(project, oneOf(random, pictures.length && random() < 0.95 ? pictures : items));
      return one.marks && random() < 0.3 ? changeMarks(project, one, random) : newMark(project, one, random);
    }
    case 'moveAll': {
      const far = between(random, -200, 200);
      const next = moveAll(project, ids, far, layer);
      return { name: `moveAll ${ids.join()} by ${far} to ${layer}`, next, check: () => together(project, next, mine, by(next)) }; // prettier-ignore
    }
    case 'paste': {
      const at = between(random, 0, 1500);
      const next = pasted(project, copied(project, ids), at, layer);
      return { name: `paste ${ids.join()} at ${at} on ${layer}`, next, check: () => together(project, next, mine, fresh(next)) }; // prettier-ignore
    }
    case 'duplicate': {
      const next = duplicated(project, ids);
      return { name: `duplicate ${ids.join()}`, next, check: () => together(project, next, mine, fresh(next)) };
    }
    case 'fades': {
      const of = oneOf(random, [
        { in: between(random, -5, 350) },
        { out: between(random, -5, 350) },
        { in: 0, out: 0 },
      ]);
      const next = setFades(project, ids[0]!, of);
      const plain = (item: Item) => ({ ...item, fades: 0 });
      const check = () =>
        same(items.map(plain), all(next).map(plain)) ? undefined : 'more than the fades was changed';
      return { name: `fades ${ids[0]} ${JSON.stringify(of)}`, next, check };
    }
    case 'apart': {
      const next = soundApart(project, ids[0]!);
      const check = () => {
        for (let at = mine[0]!.at; at < mine[0]!.at + mine[0]!.lasts; at += 3)
          if (!same(heardAt(project, at), heardAt(next, at))) return `it is heard otherwise at ${at}`;
        return same(self(by(next)[0]!).what, mine[0]!.what) ? undefined : 'it is another shot';
      };
      return { name: `apart ${ids[0]}`, next, check };
    }
    case 'punch': {
      const at = oneOf(random, [mine[0]!.at, mine[0]!.at + between(random, 0, mine[0]!.lasts)]);
      const next = punch(project, ids[0]!, at, oneOf(random, [1.2, 1 / 1.2]));
      const check = () => {
        for (let frame = mine[0]!.at; frame < mine[0]!.at + mine[0]!.lasts; frame += 3)
          if (!same(onAt(project, frame), onAt(next, frame))) return `another is on show at ${frame}`;
        return undefined;
      };
      return { name: `punch ${ids[0]} at ${at}`, next, check };
    }
    case 'under': {
      const sounds = project.layers.filter(({ kind }) => kind === 'sound');
      const { id } = oneOf(random, sounds.length ? sounds : project.layers);
      const to = oneOf(random, [undefined, random() * 1.4 - 0.2]);
      const next = setUnder(project, id, to);
      const check = () => (same(all(project), all(next)) ? undefined : 'an item was changed');
      return { name: `under ${id} ${to}`, next, check };
    }
    case 'music': {
      const songs = project.media.filter(({ kind }) => kind === 'sound').map(({ id }) => id);
      const id = oneOf(random, songs.length ? songs : ['none']);
      const next = addSound(project, id);
      const check = () => {
        if (next === project) return undefined;
        const [one, more] = fresh(next);
        if (
          !one ||
          more ||
          !same(
            items,
            all(next).filter((its) => its !== one),
          )
        )
          return 'more came than the sound';
        const ends = Math.max(0, ...project.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items.slice(-1).map((its) => its.at + its.lasts) : []))); // prettier-ignore
        const layer = next.layers.find(({ items }) => items.includes(one))!;
        return ends && layer.items.length === 1 && !items.some(({ what }) => what.kind === 'sound') && one.at + one.lasts > ends ? 'it goes on after the picture' : undefined; // prettier-ignore
      };
      return { name: `music ${id}`, next, check };
    }
    case 'follow': {
      const made = trimEnd(project, ids[0]!, mine[0]!.at + between(random, 1, mine[0]!.lasts + 200));
      const next = withMusic(project, made);
      const check = () => {
        const other = all(made).filter(
          (one) =>
            !same(
              one,
              all(next).find(({ id }) => id === one.id),
            ),
        );
        const ends = Math.max(0, ...made.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items.slice(-1).map((its) => its.at + its.lasts) : []))); // prettier-ignore
        for (const { id, what, at } of other) {
          const now = all(next).find((one) => one.id === id)!;
          if (what.kind !== 'sound' || now.at !== at || !same(now, longer(all(made).find((one) => one.id === id)!, now.lasts))) return `${id} was changed`; // prettier-ignore
          if (at + now.lasts > ends) return 'it goes on after the picture';
        }
        return undefined;
      };
      return { name: `follow a trim of ${ids[0]}`, next, check };
    }
    case 'lengthen': {
      // One that rolls by, as nothing else has a length that it ought to have.
      const one = items.find(({ what }) => what.kind === 'title') ?? mine[0]!;
      const before = setAppears(project, one.id, { id: 'roll' });
      const next = lengthen(before, one.id);
      const check = () => {
        const [was, now] = [before, next].map((from) => all(from).find(({ id }) => id === one.id)!) as [Item, Item];
        const enough = enoughOf(before, one.id) ?? 0;
        if (now.lasts < was.lasts || now.lasts > Math.max(was.lasts, enough)) return 'it is not as long as it is to be';
        // What moves all through it goes on to do so.
        return same(now.what, was.what) && now.at === was.at ? undefined : 'more of it was changed';
      };
      return { name: `lengthen ${one.id}`, next, check };
    }
    case 'comes':
    case 'allCome':
    case 'captionsCome': {
      const changes = random() < 0.2 ? 'none' : { id: oneOf(random, ['fade', 'drop', 'type', 'unheard', 'roll', 'wave', 'across']), ...oneOf(random, [{}, { by: oneOf(random, ['letter', 'word', 'all'] as const) }, { lasts: between(random, -5, 400) }]) }; // prettier-ignore
      const titles = items.filter(({ what }) => what.kind === 'title');
      const wayOf = ({ what }: Item) => (what.kind === 'title' ? [what.appears, what.leaves] : undefined);
      const goes = !!titles.length && random() < 0.5;
      const one = titles.length ? oneOf(random, titles) : undefined;
      const kind = one ? oneOf(random, titles.length > 1 ? ['comes', 'allCome', 'allCome', 'captionsCome'] : ['comes', 'captionsCome']) : 'captionsCome'; // prettier-ignore
      const bare = (from: Project) => ({ ...from, appears: 0, layers: from.layers.map((layer) => ({ ...layer, items: layer.items.map((item) => ({ ...item, what: { ...item.what, appears: 0, leaves: 0 } })) })) }); // prettier-ignore
      const set = goes ? setLeaves : setAppears;
      const next = kind === 'captionsCome' ? setCaptionsAppear(project, changes) : kind === 'comes' ? set(project, one!.id, changes) : appearAlike(set(project, one!.id, changes), one!.id); // prettier-ignore
      const check = () => {
        if (!same(bare(project), bare(next))) return 'more was changed than how words come';
        const others = all(next).filter((its, i) => !same(wayOf(its), wayOf(items[i]!)));
        if (kind === 'captionsCome') return others.length ? 'a card was changed' : undefined;
        if (kind === 'comes') return others.some(({ id }) => id !== one!.id) ? 'another was changed' : undefined;
        const its = (item: Item) => wayOf(item)?.map((way) => way && { ...way, gone: 0, whole: 0 });
        // What is drawn from its text builds up or does not, takes no other way and hands on none.
        const drawn = ({ what }: Item) => what.kind === 'title' && !!cardOf(what, project.pack).figure;
        const like = all(next).find(({ id }) => id === one!.id)!;
        if (others.some((item) => item.id !== one!.id && (drawn(item) || drawn(like)))) return 'one that is drawn was changed, or had others do so'; // prettier-ignore
        if (drawn(like)) return undefined;
        return all(next).some((item) => item.what.kind === 'title' && !drawn(item) && !same(its(item), its(like))) ? 'one comes otherwise' : undefined; // prettier-ignore
      };
      return { name: `${kind}${goes ? ' leaving' : ''} ${one?.id} ${JSON.stringify(changes)}`, next, check };
    }
    case 'bothCards': {
      const next = withTitles(project);
      const check = () =>
        next === project || missing(next).length < missing(project).length ? undefined : 'a card did not come';
      return { name: 'bothCards', next, check };
    }
    case 'allSilences': {
      const spans = new Map(spokenIn(project).map(({ id, lasts }) => [id, [{ from: Math.floor(lasts / 5), to: Math.floor(lasts / 2) }]])); // prettier-ignore
      const next = cutAll(project, spans);
      const check = () => {
        const left = (from: Project) => new Set(all(from).map(({ id }) => id));
        if (items.some(({ id }) => !left(next).has(id))) return 'something is gone';
        // What lies over a span on each of the other layers is in two after it as well.
        return all(next).length - items.length <= spans.size * project.layers.length
          ? undefined
          : 'there are too many pieces';
      };
      return { name: 'allSilences', next, check };
    }
    case 'silences': {
      const [{ lasts, at }] = mine as [Item];
      const spans = [1, 2, 3].map((k) => between(random, 0, Math.floor(lasts / 4)) + Math.floor((lasts * k) / 5)).map((from) => ({ from, to: from + between(random, 0, Math.ceil(lasts / 9)) })); // prettier-ignore
      const pair = withPair(project, ids[0]!);
      const next = cutAway(project, pair, spans);
      const check = () => {
        const cuts = cuttable(project, pair, spans);
        // Each frame that is left is the one that was there, on both layers.
        for (let on = 0, to = at; on < lasts; on++) {
          if (cuts.some(({ from, to }) => from <= on && on < to)) continue;
          for (const id of pair) {
            const l = project.layers.findIndex(({ items }) => items.some((one) => one.id === id));
            if (onAt(project, at + on)[l] !== onAt(next, to)[l]) return `${id} shows another at ${to}`;
          }
          to++;
        }
        return undefined;
      };
      return { name: `silences ${pair.join()} ${JSON.stringify(spans)}`, next, check };
    }
    default: {
      const from = oneOf(random, items);
      const next = lookLike(project, ids, from);
      const kept = ({ id, at, lasts, what, transition }: Item) => ({ id, at, lasts, what, transition });
      const check = () => {
        if (!same(items.map(kept), all(next).map(kept))) return 'more than the look was changed';
        // What goes all through the one goes all through the other, however long that is.
        const wrong = by(next).find(({ lasts, what, place, opacity, effects }) => {
          const its = longer(from, lasts);
          const seen = what.kind !== 'sound' && from.what.kind !== 'sound';
          return seen && !same([place, opacity, effects], [its.place, its.opacity, its.effects]);
        });
        return wrong && `${wrong.id} does not look like ${from.id}`;
      };
      return { name: `look of ${ids.join()}`, next, check };
    }
  }
}
