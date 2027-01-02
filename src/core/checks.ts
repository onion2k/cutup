/**
 * What is worth a look before a video is saved, as it would be seen by everybody but whoever made it: nothing to see for a
 * while, a part of the script that is not in it, a shot that goes on after its words.
 * What only a picture of it tells is found by `drawnChecks`, of moments that the page has drawn. None of it is wrong for certain, so it is said and never put right by itself.
 *
 * There are three kinds. An error is something that is not there, and is missing from what is saved. A warning is what may be wrong with the video.
 * A suggestion is advice, which anybody is free to leave, and nothing is wrong with a video that has all of them.
 */
import { filesOf } from './project';
import { cuesHeard } from './cues';
import { heardIn, layersAt, captionShown, type Seen } from './at';
import { backdropShown, backdropsIn, emptyIn, isWaiting, placesIn, type Stretch } from './backdrop';
import { captionsIn } from './captions';
import { cardOf, filesOfCards } from './cards';
import { isOffered } from './fitting';
import { filesToHear } from './fromscript';
import { unmeasured } from './grading';
import { isLetBe } from './letting';
import { readMap, unknownIn } from './mapped';
import { planOf } from './plan';
import { endOf, lengthOf, overlapAt, RATE, type CheckId, type Project } from './project';
import { cutAll, type Span } from './silences';
import { shortIn } from './recordings';
import { longStills } from './stills';
import { speaks, unread, voiceOf } from './voice';

/** Cards that are drawn from their text and lack something for it: a place that is on no map, or the picture that is labelled. */
function drawnFromText(project: Project): readonly Check[] {
  const all = project.layers.flatMap(({ items }) => items.flatMap(({ at, what }) => {
    const kind = what.kind === 'title' && cardOf(what, project.pack).figure?.kind;
    return what.kind === 'title' && kind ? [{ at, what, kind }] : [];
  })); // prettier-ignore
  const maps = all.flatMap(({ at, what, kind }) => {
    const { lost } = kind === 'map' ? readMap(what.text) : { lost: [] };
    return lost.length ? [{ at, lost }] : [];
  });
  const bare = all.filter(({ what, kind }) => kind === 'labels' && what.picture === undefined);
  const lost = maps.flatMap((one) => one.lost);
  return [
    ...(maps[0] ? [{ id: 'place' as const, kind: 'error' as const, much: lost.length, words: unknownIn(lost), at: maps[0].at }] : []), // prettier-ignore
    ...(bare[0] ? [{ id: 'unpictured' as const, kind: 'error' as const, much: bare.length, words: 'A labelled picture has no picture yet.', at: bare[0].at }] : []), // prettier-ignore
  ];
}

/** Less than this of nothing, in frames, is seen as a blink. */
const BLINK = 6;
/** Longer than this with nothing to hear in a shot that is spoken, in frames, sounds as if something had gone wrong. A guess. */
const HUSH = 1.5 * RATE;
/** How much of a caption can lie over a picture before it is said. A guess too. */
const OVER = 0.1;
/** As much of the frame as this is all of it: a picture that covers it is meant to have captions on it, and what is bare besides is not said. */
const ALL = 0.95;
/** A video shorter than this, in frames, is all but a hook itself. */
const BRIEF = 15 * RATE;
/** The most moments that are drawn to be looked at. */
const MOST = 40;

/** Stretches of the video that are black, each from a frame up to another. Where a voice has a background there is that. */
export function gapsIn(project: Project): readonly Stretch[] {
  const backed = new Set(backdropsIn(project).map(({ from }) => from));
  return emptyIn(project).filter(({ from, to }) => to - from >= BLINK && !backed.has(from));
}
/** The shots that are written and are nowhere in the video, by their numbers from 1. */
export function leftOut(project: Project): readonly number[] {
  const there = new Set(project.layers.flatMap(({ items }) => items.map(({ shot }) => shot)));
  return (project.script ?? []).flatMap((shot, i) => (speaks(shot) && !there.has(shot.id) ? [i + 1] : []));
}
/** The shots that are heard in any of these stretches, by their numbers from 1. */
function heardOver(project: Project, all: readonly { readonly from: number; readonly to: number }[]) {
  const sounds = project.layers.flatMap(({ kind, items }) => (kind === 'sound' ? items : []));
  const over = new Set(sounds.filter((one) => all.some(({ from, to }) => Math.min(endOf(one), to) - Math.max(one.at, from) >= BLINK)).map(({ shot }) => shot)); // prettier-ignore
  return (project.script ?? []).flatMap(({ id }, i) => (over.has(id) ? [i + 1] : []));
}
/** What there is to say of how it begins. One whose hook is written and not in it is said as any other shot is. */
function hookChecks(project: Project): readonly Check[] {
  const hook = planOf(project).find(({ kind }) => kind === 'hook');
  if (!hook || lengthOf(project) < BRIEF) return [];
  const { best } = hook;
  const [span, much] = [hook.spans[0], Math.round(hook.seconds)];
  if (span) return hook.long ? [{ id: 'long-hook', kind: 'suggestion', much, words: `The hook takes ${much} s. Best is ${best}.`, at: span.from, ends: span.to }] : []; // prettier-ignore
  if (hook.shots.some(speaks)) return [];
  const words = opensWith(project)
    ? 'No shot is marked as the hook. Use your opening shot as the hook?'
    : 'It has no hook, which says the most surprising thing first.';
  return [{ id: 'hook', kind: 'suggestion', much: 0, words, to: 'hook' }];
}
/** The shot that would be the hook if nobody thought about it: the first, where it says anything. */
export const opensWith = ({ script = [] }: Project): string | undefined => (script[0] && speaks(script[0]) ? script[0].id : undefined); // prettier-ignore
/** Whether there is anything to hear in all of it. */
export const isSilent = (project: Project): boolean => nothingOn(project) && !cuesHeard(project).length;
const nothingOn = ({ layers, media }: Project): boolean =>
  !layers.some(
    ({ items }) =>
    items.some(({ what, volume }) => 'speed' in what && volume !== 0 && !!media.find(({ id }) => id === what.media)?.heard), // prettier-ignore
  );
/** Stretches in shots with a voice in which nothing at all is heard, music neither, each from a frame up to another. */
export function hushesIn(
  project: Project,
): readonly { readonly from: number; readonly to: number; readonly id: string }[] {
  const heard = heardIn(project).filter(({ volume, cue }) => volume !== 0 && !cue).sort((a, b) => a.at - b.at); // prettier-ignore
  const all: { from: number; to: number; id: string }[] = [];
  for (const { kind, items } of project.layers) {
    if (kind !== 'picture') continue;
    items.forEach((item, i) => {
      if (item.shot === undefined || !voiceOf(project, item.shot)) return;
      // Up to where the next begins to come, which is a pause between two things and not in one.
      const ends = endOf(item) - overlapAt(items, i + 1);
      let from = item.at + overlapAt(items, i);
      for (const one of [...heard, { at: ends, lasts: 0 }]) {
        const to = Math.min(one.at, ends);
        if (to - from > HUSH && !all.some((was) => was.from < to && from < was.to)) all.push({ from, to, id: item.id });
        from = Math.max(from, one.at + one.lasts);
      }
    });
  }
  return all.sort((a, b) => a.from - b.from);
}

/** How much of a silence is left at each end of it once it is cut, in frames: half a second in all, as nobody speaks without a breath. */
const BREATH = RATE / 4;
/** With all of those cut out, and what lies over them going along, as where silences are cut. */
export function trimmed(project: Project): Project {
  const spans = new Map<string, Span[]>();
  for (const { from, to, id } of hushesIn(project)) {
    const at = project.layers.flatMap(({ items }) => items).find((one) => one.id === id)!.at;
    const its = { from: Math.round(from + BREATH) - at, to: Math.round(to - BREATH) - at };
    spans.set(id, [...(spans.get(id) ?? []), its]);
  }
  return spans.size ? cutAll(project, spans) : project;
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
      if (kind !== 'picture' || item.what.kind === 'title' || item.what.kind === 'empty') return [];
      const [from, to] = [item.at + overlapAt(items, i), endOf(item) - overlapAt(items, i + 1)];
      if (to <= from) return [];
      const said = captions.find(({ at, ends }) => at < to && ends > from);
      const at = Math.floor((Math.max(from, said?.at ?? from) + Math.min(to, said?.ends ?? to) - 1) / 2);
      const on = layersAt(project, at);
      // What is behind one in a part of the frame is seen round it, and is not black.
      const behind = backdropShown(project, at);
      const one = captionShown(project, at);
      return [
        {
          at,
          all: [...(behind ? [{ layer: 'backdrop', one: behind }] : []), ...on],
          alone: on.filter((seen) => 'one' in seen && seen.one.item === item.id),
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
    ...(over.length ? [{ id: 'over' as const, kind: 'warning' as const, much: over.length, words: `The captions lie over the picture${times(over)}.`, at: over[0]!.at }] : []), // prettier-ignore
    ...(bare.length ? [{ id: 'bare' as const, kind: 'warning' as const, much: bare.length, words: `There is black round the picture${times(bare)}, as nothing covers all of the frame.`, at: bare[0]!.at }] : []), // prettier-ignore
  ];
}
export type Kind = 'error' | 'warning' | 'suggestion';
export interface Check {
  readonly id: CheckId;
  readonly kind: Kind;
  readonly words: string;
  /** How much of it there is, by which what was let be is told from more of it: so many times, or so many frames or seconds. */
  readonly much: number;
  /** Where it is, and up to where, where it is somewhere. */
  readonly at?: number;
  readonly ends?: number;
  /** Where it is put right, where that is not on the timeline. */
  readonly to?: 'script' | 'hook' | 'captions' | 'files';
}
/** One of them as an assistant is told of it, which has no list to go by. */
export const inWords = ({ kind, words, at }: Check): string =>
  `${kind[0]!.toUpperCase()}${kind.slice(1)}${at === undefined ? '' : `, at ${(at / RATE).toFixed(2).replace(/\.?0+$/, '')} s`}: ${words}`;
const listed = (all: readonly number[]) =>
  all.length === 1 ? `shot ${all[0]}` : `shots ${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
const quoted = (all: readonly { readonly name: string }[]) => all.map(({ name }) => `“${name}”`).join(', ');

/** The files that are seen, heard or on a card, and are not here. */
function lostOf(project: Project, has: (media: string) => boolean) {
  const used = new Set([...project.layers.flatMap(({ items }) => items.flatMap(filesOf)), ...filesOfCards(project)]); // prettier-ignore
  return project.media.filter(({ id }) => used.has(id) && !has(id));
}
/**
 * All there is to say of a video but what was let be, the worst first. Whether a file is here is for the page to say, by `has`.
 */
export const checksOf = (project: Project, has?: (media: string) => boolean): readonly Check[] =>
  stillSaid(project, allOf(project, has));
/** Those that nobody has let be. */
export const stillSaid = (project: Project, all: readonly Check[]): readonly Check[] =>
  all.filter(({ id, much }) => !isLetBe(project, id, much));

function allOf(project: Project, has: (media: string) => boolean = () => true): readonly Check[] {
  const [out, lost] = [leftOut(project), lostOf(project, has)];
  const seconds = (frames: number) => `${(frames / RATE).toFixed(1)} s`;
  /** All of one sort in a line, which leads to the longest. */
  const said = (
    id: CheckId,
    kind: Kind,
    all: readonly { readonly from: number; readonly to: number }[],
    words: string,
    where = '',
    whereAll = where,
  ): readonly Check[] => {
    const longest = all.toSorted((a, b) => b.to - b.from - (a.to - a.from))[0];
    if (!longest) return [];
    const lasts = seconds(longest.to - longest.from);
    const much = all.reduce((sum, { from, to }) => sum + to - from, 0);
    return [{ id, kind, much, words: all.length === 1 ? `${words} for ${lasts}${where}.` : `${words} ${all.length} times${whereAll}, for ${lasts} at most.`, at: longest.from, ends: longest.to }]; // prettier-ignore
  };
  const [gaps, stills] = [gapsIn(project), longStills(project)];
  const short = shortIn(project);
  const places = placesIn(project);
  const backed = backdropsIn(project).filter((one) => !one.part && !isWaiting(places, one));
  const [over, plain] = [gaps, backed].map((all) => heardOver(project, all)) as [number[], number[]];
  const uneven = unmeasured(project);
  const silent = lengthOf(project) > 0 && isSilent(project);
  const one = (id: CheckId, kind: Kind, much: number, words: string, to?: Check['to']): Check => ({ id, kind, much, words, ...(to ? { to } : {}) }); // prettier-ignore
  return [
    ...(lost.length ? [one('missing', 'error', lost.length, `${quoted(lost)} ${lost.length > 1 ? 'are' : 'is'} not here, and would be missing from the video.`, 'files')] : []), // prettier-ignore
    ...(places[0] ? [{ id: 'empty-place' as const, kind: 'error' as const, much: places.length, words: `${places.length === 1 ? 'A place is' : `${places.length} places are`} still empty, with only the background to see.`, at: places[0].at, ends: endOf(places[0]) }] : []), // prettier-ignore
    ...(out.length ? [one('shots', 'warning', out.length, out.length === 1 ? `Shot ${out[0]} of the script is not in it.` : `S${listed(out).slice(1)} of the script are not in it.`, 'script')] : []), // prettier-ignore
    ...drawnFromText(project),
    ...said('black', 'warning', gaps, 'The picture is black', over.length ? ` in ${listed(over)}` : ''),
    ...said('recording', 'warning', short, `${quoted([...new Set(short.map(({ file }) => file))])} ${new Set(short.map(({ file }) => file)).size > 1 ? 'are' : 'is'} shorter than what is heard with it, and stands still`), // prettier-ignore
    ...said('hush', 'warning', hushesIn(project), 'Nothing is heard', ' in a shot that is spoken', ' in shots that are spoken'), // prettier-ignore
    ...(uneven.length ? [one('uneven', 'warning', uneven.length, `${quoted(uneven)} ${uneven.length > 1 ? 'are' : 'is'} not evened out with the others yet.`)] : []), // prettier-ignore
    ...(silent ? [one('silent', 'warning', 0, 'There is no sound in it.')] : []),
    ...hookChecks(project),
    ...(isOffered(project) ? [one('plan', 'suggestion', 0, 'Your shots can be put in the parts of the plan, such as its chapters.', 'script')] : []), // prettier-ignore
    ...said('backdrop', 'suggestion', backed, 'Only the background is seen', plain.length ? ` in ${listed(plain)}` : ''), // prettier-ignore
    ...said('card', 'suggestion', stills.filter(({ card }) => card), 'A card stands still'), // prettier-ignore
    ...said('picture', 'suggestion', stills.filter(({ card }) => !card), 'A picture stands still'), // prettier-ignore
    ...(!silent && filesToHear(project).length && !captionsIn(project).length ? [one('captions', 'suggestion', 0, 'There are no captions, for whoever watches with no sound.', 'captions')] : []), // prettier-ignore
  ];
}

/** What is as it should be, in a few words each, so that whoever looks knows what was looked at. */
export function fineOf(project: Project, has: (media: string) => boolean = () => true): readonly string[] {
  if (!lengthOf(project)) return [];
  const found = new Set(allOf(project, has).map(({ id }) => id));
  const shots = (project.script ?? []).filter(speaks);
  const captions = captionsIn(project).length;
  const all = (many: number, what: string) => (many === 1 ? `The ${what} is` : `All ${many} ${what}s are`);
  const files = project.media.length;
  return [
    ...(files && !found.has('missing') ? [`${all(files, 'file')} here`] : []),
    ...(shots.length && !found.has('shots') ? [`${all(shots.length, 'shot')} in the video`] : []),
    ...(shots.length && !unread(project).length ? ['Every shot is heard'] : []),
    ...(captions ? [`${captions} caption${captions === 1 ? '' : 's'}`] : []),
    ...(!found.has('black') && !found.has('empty-place') ? ['There is something to see all the way through'] : []),
    ...(!found.has('silent') && !found.has('hush') ? ['Nothing falls silent for long'] : []),
    ...(planOf(project).some(({ kind, spans }) => kind === 'hook' && spans.length) ? ['It begins with a hook'] : []),
  ];
}
