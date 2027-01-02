/**
 * A project as an assistant is told of it: in seconds, by names and by ids, with what is as usual left out, and what is
 * different between two of them. It is only told. What an assistant wants done it asks for by `doing.ts`.
 */
import { filesOf } from './project';
import { captionOf, captionsIn, type Captioned } from './captions';
import { followOf } from './following';
import { cuesMissing, usualCue } from './cues';
import { gradeNamed, gradeOf } from './grading';
import { cardOf, nameOfTitle } from './cards';
import { checksOf, inWords } from './checks';
import { comingOf, movementOf } from './motion';
import {
  endOf,
  FRAMES,
  lengthOf,
  overlapAt,
  PARTS,
  RATE,
  type Item,
  type Layer,
  type Media,
  type Project,
} from './project';
import { BAR, beatsOn, rateOf } from './onbeat';
import { turnsOn } from './onturn';
import { planOf } from './plan';
import { chapterTimes, hasPost } from './post';
import { runs } from './script';
import { sitsOf } from './sitting';
import { placeIn } from './shapes';
import { nextStep, stepsOf } from './steps';
import type { Varying } from './varying';
import { marksSeen } from './marks';
import { layoutOf, membersOf, sidesOf } from './panes';
import { seenIn, shapesOf } from './recordings';
import { zoomsOf } from './zoom';
import { aloudOf, isReadSo } from './aloud';
import { speaksItself, voiceOf } from './voice';

const round = (value: number, by = 100) => Math.round(value * by) / by + 0;
/** Frames as seconds, as short as they can be said. */
export const seconds = (frames: number): number => round(frames / RATE);
export const framesOf = (seconds: number): number => Math.round(seconds * RATE);
export const cut = (text: string, most = 60) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

export const fileOf = ({ media }: Project, { what }: Item): Media | undefined =>
  'media' in what ? media.find(({ id }) => id === what.media) : undefined;
/** What an item is called: what a card says, or the name of its file. */
export const nameOf = (project: Project, item: Item): string =>
  cut(item.what.kind === 'title' ? nameOfTitle(item.what, project.pack) : item.what.kind === 'empty' ? 'an empty place' : (fileOf(project, item)?.name ?? 'a file that is not here')); // prettier-ignore

/** A caption by its file and where in that it begins, so that one that was moved or taken out is not taken for another. */
export const captionId = (project: Project, { media, i }: Pick<Captioned, 'media' | 'i'>): string =>
  `${media}@${project.media.find(({ id }) => id === media)!.captions![i]!.from}`;

/** A number, or the points between which it goes, by the seconds of its item. */
const told = (varying: Varying) =>
  typeof varying === 'number'
    ? round(varying, 1000)
    : varying.map(({ at, value }) => ({ into: seconds(at), value: round(value, 1000) }));
/** Only what is not as it would be if nobody had said anything. */
const unless = <T>(key: string, value: T, usual: T) => (value === usual || value === undefined ? {} : { [key]: value });

/** Of music, when it changes in the video, for cuts to be put there, and how fast it goes and when each of its bars begins. */
function beaten(project: Project, item: Item): Record<string, unknown> {
  const { beats, turns } = (item.what.kind === 'sound' && fileOf(project, item)) || {};
  const changes = turns ? { changes: turnsOn(project, item).map(seconds) } : {};
  const rate = beats && rateOf(beats);
  if (!beats) return changes;
  if (!rate) return { ...changes, beat: 'none that is clear' };
  const bars = beatsOn(project, item).flatMap(({ at, each }) => (each >= BAR ? [seconds(at)] : []));
  return { ...changes, beat: { a_minute: Math.round(rate), bars } };
}

function itemOf(project: Project, items: readonly Item[], i: number): Record<string, unknown> {
  const item = items[i]!;
  const { what, opacity, volume, fades, effects, transition } = item;
  const { place, fit } = placeIn(item, project.frame);
  const file = fileOf(project, item);
  const { kind } = movementOf(item, project.frame);
  return {
    id: item.id,
    name: nameOf(project, item),
    kind: what.kind === 'title' ? 'card' : what.kind,
    from: seconds(item.at),
    to: seconds(endOf(item)),
    ...unless('shot', item.shot, undefined),
    ...(what.kind === 'title'
      ? {
          card: what.style,
          text: what.text,
          ...(Object.keys(cardOf(what, project.pack).asks).length ? { asks: cardOf(what, project.pack).asks } : {}),
          ...unless('words', what.words, undefined),
          ...unless('picture', what.picture, undefined),
          ...(what.appears ? { words_come: what.appears.id } : {}),
          ...(what.leaves ? { words_leave: what.leaves.id } : {}),
        }
      : {}),
    ...('speed' in what
      ? { file: what.media, file_from: round(what.from / PARTS / RATE), ...unless('speed', what.speed / 100, 1) }
      : what.kind === 'image'
        ? { file: what.media }
        : what.kind === 'empty'
          ? { waits_for: what.of === 'image' ? 'a picture' : 'a clip' }
          : {}),
    ...(what.kind === 'sound'
      ? {}
      : {
          ...unless('x', told(place.x), 0.5),
          ...unless('y', told(place.y), 0.5),
          ...unless('size', told(place.size), 1),
          ...unless('turn', told(place.turn), 0),
          ...unless('opacity', told(opacity), 1),
          ...unless('fit', fit, undefined),
          ...unless('movement', kind, 'still'),
          ...(item.mount ? { frame_round_it: item.mount.kind, ...unless('address', item.mount.says, undefined) } : {}),
          ...unless('own_colours', item.ungraded, undefined),
          ...(project.cues ? { sound_as_it_comes: item.cue ?? usualCue(items, i) } : {}),
          ...(item.shapes ? { by_itself_in: Object.keys(item.shapes) } : {}),
        }),
    ...(layoutOf(project, item.id) === 'none' ? {} : { layout: layoutOf(project, item.id), shares_the_frame_with: membersOf(project, item.id).map(({ id }) => id).filter((id) => id !== item.id) }), // prettier-ignore
    ...(item.recordings ? { recordings: item.recordings.map(({ media, by = 0 }) => ({ file: media, seen_in: shapesOf(project.media, item, media), ...unless('later', round(by / PARTS / RATE), 0) })) } : {}), // prettier-ignore
    ...(item.panes ? { pane: Object.fromEntries(Object.entries(sidesOf(item.panes[project.frame])).map(([side, at]) => [side, round(at, 1000)])) } : {}), // prettier-ignore
    ...(zoomsOf(seenIn(project, item)).length
      ? { zooms: zoomsOf(seenIn(project, item)).map(({ id, at, lasts, box }) => ({ id, from: seconds(item.at + at), to: seconds(item.at + at + lasts), box })) } // prettier-ignore
      : {}),
    ...(marksSeen(seenIn(project, item)).length
      ? { marks: marksSeen(seenIn(project, item)).map(({ id, kind, at, lasts, from, to, colour, wide }) => ({ id, kind, from: seconds(item.at + at), to: seconds(item.at + at + lasts), goes_from: from, goes_to: to, ...(colour ? { colour } : {}), ...(wide ? { line: wide } : {}) })) } // prettier-ignore
      : {}),
    ...(file?.heard ? { volume: told(volume) } : {}),
    ...beaten(project, item),
    ...(fades ? { fades: { in: seconds(fades.in), out: seconds(fades.out) } } : {}),
    ...(effects.length
      ? {
          effects: effects.map((one) => ({ id: one.id, strength: round(comingOf(one).most, 1000), comes: comingOf(one).kind })), // prettier-ignore
        }
      : {}),
    ...(transition ? { comes_by: transition.id, over: seconds(overlapAt(items, i)) } : {}),
  };
}
const layerOf = (project: Project, { id, kind, items, under, name }: Layer) => ({
  id,
  kind,
  ...(name ? { name } : {}),
  ...(under === undefined ? {} : { quieter_under_speech: round(under) }),
  items: items.map((_, i) => itemOf(project, items, i)),
});

const posted = (project: Project) => {
  const [{ linkedin, youtube }, { lines, why }] = [project.post ?? {}, chapterTimes(project)];
  const by = 'as the script has it';
  return { linkedin: linkedin ?? by, youtube: youtube ?? by, chapter_times: why ?? lines };
};

/** All of it, in the order it comes: the script, and then what there is on the timeline, from the back to the front. */
export function telling(project: Project): Record<string, unknown> {
  const { script = [], layers, media, pack, frame, evened } = project;
  const look = gradeOf(project);
  const all = layers.flatMap(({ items }) => items);
  const used = new Set(all.flatMap((item) => (item.what.kind === 'title' ? (item.what.picture ?? []) : filesOf(item))));
  const heard = (shot: string) => {
    const voice = voiceOf(project, shot)?.media.voice;
    return voice ? (voice.by === 'me' ? 'recorded' : `read by ${voice.by}${isReadSo(voice, aloudOf(project)) ? '' : ', not as read_aloud has it now'}`) : speaksItself(project, shot) ? 'the clip' : 'nothing'; // prettier-ignore
  };
  const [step, aloud] = [nextStep(project), aloudOf(project)];
  return {
    shape: `${frame}, ${FRAMES[frame].width} by ${FRAMES[frame].height}`,
    seconds: seconds(lengthOf(project)),
    pack: pack?.from ? pack.from.name || 'one with no name' : 'none',
    ...(pack && Object.keys(pack.always).length ? { on_every_card: pack.always } : {}),
    ...(script.length
      ? {
          script: script.map((shot) => ({
            id: shot.id,
            says: shot.says,
            ...(shot.like ? { said_last_time: shot.like } : {}),
            ...(shot.sees ? { sees: shot.sees } : {}),
            ...(shot.part ? { part: shot.part } : {}),
            ...(shot.chapter === undefined ? {} : { chapter: shot.chapter }),
            about: `${Math.round(runs([shot]))} s to say`,
            heard: heard(shot.id),
            pictures: all.filter(
              (one) => one.shot === shot.id && one.what.kind !== 'sound' && one.what.kind !== 'empty',
            ).length,
          })),
        }
      : {}),
    ...(script.length ? { read_aloud: { voice: aloud.by, speed: aloud.speed / 100, pause: aloud.pause / 100 } } : {}),
    plan: planOf(project).map(({ name, hint, best, shots, spans, seconds: lasts, long }) => {
      const [first] = spans;
      const is = first ? `at ${seconds(first.from)} s, for ${round(lasts)} s` : shots.length ? 'written, and not in the video yet' : 'not there'; // prettier-ignore
      return `${name}: ${is}${best && (long || !first) ? `, best ${best}` : ''}${first ? '' : `. ${hint}`}`;
    }),
    layers: layers.map((layer) => layerOf(project, layer)),
    files: media.map(({ id, name, kind, lasts, width, height, heard, voice }) => ({
      ...{ id, name: cut(name), kind },
      ...(lasts ? { seconds: round(lasts / PARTS / RATE) } : {}),
      ...(width ? { width, height } : {}),
      ...(kind === 'video' ? { heard } : {}),
      ...(voice ? { voice: voice.by } : {}),
      ...(used.has(id) || kind === 'font' ? {} : { used: false }),
    })),
    ...(look ? { look: { of: gradeNamed(look) ?? 'one of its own', strength: round(look.strength) } } : {}),
    ...(evened ? { evened_out: evened.to ? `to look like ${evened.to}` : 'with each other' } : {}),
    ...(project.cues ? { sounds: { volume: round(project.cues.volume), ...(cuesMissing(project).length ? { no_file_for: cuesMissing(project) } : {}) } } : {}), // prettier-ignore
    ...(followOf(project) ? { captions_follow: followOf(project) } : {}),
    ...(project.media.some(({ captions }) => captions) ? { captions_place: sitsOf(project) } : {}),
    captions: captionsIn(project).map((one) => {
      const { sits } = captionOf(project, one)!;
      return { id: captionId(project, one), says: one.says, from: seconds(one.at), to: seconds(one.ends), ...(sits ? { place: sitsOf(project, sits) } : {}) }; // prettier-ignore
    }),
    ...(hasPost(project) ? { post: posted(project) } : {}),
    steps: stepsOf(project).map(({ id, done, state }) => `${id}: ${done ? 'done' : 'to do'}, ${state}`),
    next: step.id,
    checks: checksOf(project).map(inWords),
  };
}

/** More of these than this are only counted. */
const MOST_SAID = 24;
/** What is different, in as few words as say it, with what an edit did beside what it was asked to do. */
export function differs(before: Project, after: Project): string[] {
  const find = (project: Project) =>
    new Map(project.layers.flatMap((layer) => layer.items.map((item) => [item.id, { item, layer }] as const)));
  const [was, is] = [find(before), find(after)];
  const span = ({ at, lasts }: Item) => `${seconds(at)} to ${seconds(at + lasts)} s`;
  const all: string[] = [];
  /** Those that only came later or sooner by as much, one after another, are said together. */
  let run: { by: number; ids: string[] } | undefined;
  const ended = () => {
    if (!run) return;
    const { by, ids } = run;
    all.push(`${ids.length > 3 ? `${ids[0]} to ${ids.at(-1)}, ${ids.length} in all,` : ids.join(', ')} ${ids.length > 1 ? 'come' : 'comes'} ${Math.abs(seconds(by))} s ${by > 0 ? 'later' : 'sooner'}.`); // prettier-ignore
    run = undefined;
  };
  for (const [id, { item, layer }] of is) {
    const old = was.get(id);
    if (!old) {
      ended();
      all.push(`New: ${id}, “${nameOf(after, item)}”, on ${layer.id}, ${span(item)}.`);
      continue;
    }
    if (old.item === item) continue;
    const by = item.at - old.item.at;
    const rest = (one: Item) => JSON.stringify({ ...one, at: 0, transition: 0 });
    if (old.layer.id === layer.id && by && rest(old.item) === rest(item)) {
      if (run?.by !== by) ended();
      (run ??= { by, ids: [] }).ids.push(id);
      continue;
    }
    ended();
    if (old.layer.id !== layer.id) all.push(`${id} is on ${layer.id} now, ${span(item)}.`);
    else if (by || old.item.lasts !== item.lasts) all.push(`${id} was ${span(old.item)}, and is ${span(item)}.`);
    else if (JSON.stringify(old.item) !== JSON.stringify(item)) all.push(`${id} was changed.`);
  }
  ended();
  const gone = [...was.keys()].filter((id) => !is.has(id));
  if (gone.length) all.push(`Gone: ${gone.join(', ')}.`);
  const names = ({ layers }: Project) => JSON.stringify(layers.map(({ id, name }) => [id, name]).filter(([, name]) => name)); // prettier-ignore
  if (names(before) !== names(after)) all.push('The names of layers were changed.');
  if (before.frame !== after.frame) all.push(`The shape was ${before.frame}, and is ${after.frame}.`);
  if (before.pack !== after.pack) all.push(after.pack ? `The pack that is on is ${after.pack.from?.name || 'one of its own'}, as it is now.` : 'No pack is on.'); // prettier-ignore
  if (before.script !== after.script) all.push('The script was changed.');
  if (JSON.stringify(before.without) !== JSON.stringify(after.without))
    all.push('What the video does without was changed.');
  if (JSON.stringify(before.post) !== JSON.stringify(after.post)) all.push('The words of a post were changed.');
  if (before.letBe !== after.letBe) all.push('What is let be of the checks was changed.');
  const had = new Map(before.media.map((one) => [one.id, one]));
  const files = after.media.filter(({ id }) => !had.has(id));
  if (files.length) all.push(`New files: ${files.map(({ id, name }) => `${id}, “${name}”`).join(', ')}.`);
  const captions = after.media.filter(({ id, captions }) => had.has(id) && had.get(id)!.captions !== captions);
  if (before.follows !== after.follows || JSON.stringify(before.appears) !== JSON.stringify(after.appears)) all.push('How captions come on was changed.'); // prettier-ignore
  if (JSON.stringify([before.grade, before.evened]) !== JSON.stringify([after.grade, after.evened])) all.push('The colours of all the video were changed.'); // prettier-ignore
  if (before.cues?.volume !== after.cues?.volume) all.push('The sounds of transitions and titles were changed.');
  if (JSON.stringify(before.sits) !== JSON.stringify(after.sits)) all.push('Where captions are was changed.');
  if (captions.length) all.push(`The captions of ${captions.map(({ id }) => id).join(', ')} were changed.`);
  const [a, b] = [lengthOf(before), lengthOf(after)];
  const shown = all.length > MOST_SAID ? [...all.slice(0, MOST_SAID), `And ${all.length - MOST_SAID} more.`] : all;
  return a === b ? shown : [...shown, `The video was ${seconds(a)} s, and is ${seconds(b)} s.`];
}
