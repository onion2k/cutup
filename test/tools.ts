/** What the editing tools do, at random, for the fuzzer, with what ought to be true of each alone. */
import { cardOf } from '../src/core/cards';
import { isDeepStrictEqual as same } from 'node:util';
import { copied, duplicated, lookLike, moveAll, pasted } from '../src/core/blocks';
import { appearAlike, enoughOf, lengthen, setAppears, setCaptionsAppear, setLeaves, trimEnd } from '../src/core/edits';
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
];

/** A box, mostly in the picture, and now and then of no size or past its edges. */
const boxed = (random: Random) => oneOf(random, [[random() * 0.8, random() * 0.8, random() * 0.5, random() * 0.5], [random() - 0.3, random() - 0.3, 1, 1], [0.5, 0.5, 0.3, 0.3], [0, 0, 1, random()], [0.5, 0.5, 0, 0.5]] as const); // prettier-ignore
/** Whether nothing was changed but the zooms of one item, and those of no other. */
const butZooms = (before: Project, after: Project, id: string) => {
  const rest = ({ layers }: Project) => layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, zooms: undefined } : one)) })); // prettier-ignore
  return JSON.stringify(rest(before)) === JSON.stringify(rest(after)) ? undefined : 'more was changed than its zooms';
};
function newZoom(project: Project, { id, at, lasts, zooms = [] }: Item, random: Random): Done {
  const line = at + between(random, -5, lasts + 5);
  const next = addZoom(project, id, line, boxed(random));
  const check = () => {
    const now = all(next).find((one) => one.id === id)!.zooms!;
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
  const now = (next: Project) => all(next).find((one) => one.id === id)!.zooms ?? [];
  const others = (all: readonly { id: string }[]) => all.filter((one) => one.id !== was.id);
  const check = (next: Project) =>
    same(others(now(next)), others(zooms!)) ? butZooms(project, next, id) : 'another was changed';
  if (random() < 0.4) {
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
  const rest = ({ layers }: Project) => layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, marks: undefined } : one)) })); // prettier-ignore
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
    const now = all(next).find((one) => one.id === id)!.marks!;
    const made = now.find((one) => !marks.some((its) => its.id === one.id));
    if (now.length !== marks.length + 1 || !made || !same(now.filter((one) => one !== made), marks)) return 'not one more mark'; // prettier-ignore
    if (made.at > line - at || made.at < 0 || made.at + made.lasts > lasts || made.lasts < 15 || made.lasts > 90) return 'it is there for no time that it can be'; // prettier-ignore
    return butMarks(project, next, id);
  };
  return { name: `mark on ${id} at ${line}`, next, check };
}
function changeMarks(project: Project, { id, at, lasts, marks }: Item, random: Random): Done {
  const was = oneOf(random, marks!);
  const now = (next: Project) => all(next).find((one) => one.id === id)!.marks ?? [];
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

export function useTool(project: Project, items: readonly Item[], random: Random): Done {
  if (random() < 0.5) return useMotion(project, items, random);
  const some = items.filter(() => random() < 0.4);
  const mine = some.length ? some : [oneOf(random, items)];
  const ids = mine.map(({ id }) => id);
  const by = (next: Project) => ids.map((id) => all(next).find((one) => one.id === id)!);
  const fresh = (next: Project) => all(next).filter(({ id }) => !items.some((one) => one.id === id));
  const layer = random() < 0.2 ? oneOf(random, project.layers).id : undefined;
  // Most look like each other, so there is often nothing to give.
  const into = items.filter(({ zooms }) => zooms);
  if (into.length && random() < 0.5) return changeZooms(project, oneOf(random, into), random);
  const on = items.filter(({ marks }) => marks);
  if (on.length && random() < 0.7) return changeMarks(project, oneOf(random, on), random);
  switch (
    oneOf(random, [
      ...TOOLS.filter((name) => !MOVING.includes(name)),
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
    ])
  ) {
    case 'zoom':
    case 'changeZoom':
    case 'removeZoom': {
      const pictures = items.filter(({ what }) => what.kind === 'video' || what.kind === 'image');
      const one = oneOf(random, pictures.length && random() < 0.95 ? pictures : items);
      return one.zooms && random() < 0.5 ? changeZooms(project, one, random) : newZoom(project, one, random);
    }
    case 'mark':
    case 'changeMark':
    case 'removeMark': {
      const pictures = items.filter(({ what }) => what.kind === 'video' || what.kind === 'image');
      const one = oneOf(random, pictures.length && random() < 0.95 ? pictures : items);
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
