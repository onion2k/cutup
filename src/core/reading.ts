/**
 * A project read from text that anyone could have written: a file that was sent, or what a browser kept from an older
 * version of this. What cannot be made sense of is left out and named, and the rest still opens. Nothing is taken over
 * that is not known here, so what comes of it is always a project that every edit can go on from.
 */
import { FIRST, mannerOf } from './aloud';
import { BYS, canLeave, COMING, comes, isThroughout, wayOf } from './appearing';
import { layerNamed, limited, settingsFrom } from './edits';
import { wordsWithin } from './following';
import { CAPTIONS } from './cards';
import { NO_CUE } from './cues';
import { fading } from './fades';
import { lookFrom } from './look';
import { planFrom } from './outline';
import { asPart } from './script';
import { ACROSS, DOWN } from './sitting';
import { listOf, loose, nameOf, textOf } from './loose';
import { canMark, markOf } from './marks';
import { over } from './moments';
import { boxOf } from './spots';
import { addressed, isMount } from './mounts';
import { canLayOut, paneOf } from './panes';
import { canZoom } from './zoom';
import {
  COLOURS,
  FONTS,
  isColour,
  joinsFrom,
  MOST_CARDS,
  MOST_LOOKS,
  USUAL_PACK,
  wordsFrom,
  type CardStart,
  type From,
  type Pack,
  type Packed,
} from './pack';
import {
  CHECKS,
  cutShort,
  fits,
  FRAMES,
  LIMITS,
  LONGEST,
  LONGEST_CAPTION,
  LONGEST_FADE,
  LONGEST_NAME,
  LONGEST_POST,
  LONGEST_SAID,
  LARGEST_TURN,
  MOST_BEATS,
  MOST_TURNS,
  MOST_CAPTIONS,
  MOST_EFFECTS,
  MOST_GAIN,
  MOST_ITEMS,
  MOST_LAYERS,
  MOST_MARKS,
  MOST_MEDIA,
  MOST_SHOTS,
  MOST_RECORDINGS,
  MOST_ZOOMS,
  MOST_TONE,
  overlapAt,
  PARTS,
  PAUSES,
  SPARED,
  SPEEDS,
  suits,
  TEMPO,
  USUAL_PLACE,
  USUAL_TRANSITION,
  VERSION,
  type Aloud,
  type Appearing,
  type Box,
  type Caption,
  type CheckId,
  type Effect,
  type FrameId,
  type Graded,
  isFit,
  type Item,
  type Layer,
  type Limited,
  type Look,
  type Mark,
  type Media,
  type Mount,
  type Own,
  type Pane,
  type Panes,
  type Place,
  type Project,
  type Recording,
  type Said,
  type Shot,
  type Voice,
  type What,
  type Zoom,
  type AllSit,
  type Sits,
} from './project';
import { EASES, type Point, type Varying } from './varying';

export type Read =
  | { readonly project: Project; /** What was left out, for whoever opened it. */ readonly problems: readonly string[] }
  | { readonly refused: 'newer' | 'not a project' };

const wholeIn = (value: unknown, least: number, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= least && (value as number) <= most;
const isId = (value: unknown): value is string => typeof value === 'string' && /^n[1-9]\d{0,14}$/.test(value);
/** The longest file there is any sense in: a day, in hundredths of a frame. */
const A_DAY = 24 * 60 * 60 * 30 * PARTS;
/** The farthest out of its item that a cut and a change of speed can have left anything, and far more. */
const FAR_OUT = 1e9;

/** A number, or points. Whether they are any good is still to be asked. */
function pointsOf(value: unknown): Varying | undefined {
  if (typeof value === 'number') return value;
  if (!Array.isArray(value)) return undefined;
  return value.map((one): Point => {
    const { at, value, ease, ends } = loose(one) ?? {};
    return {
      at: at as number,
      value: value as number,
      ease: EASES.find((known) => known === ease) ?? 'straight',
      ...(ends === true ? { ends } : {}),
    };
  });
}
function varyingOf(value: unknown, of: Limited, usual: number): Varying | undefined {
  const points = value === undefined ? usual : pointsOf(value);
  return points === undefined ? undefined : limited(points, of);
}

/** Only what says something is taken, so that it is written again just as it was. */
function fadesOf(value: unknown): Pick<Item, 'fades'> {
  const { in: comes, out: goes, gone, left } = loose(value) ?? {};
  const frames = (one: unknown, most: number) => (wholeIn(one, 0, most) ? one : 0);
  return fading({ in: frames(comes, LONGEST_FADE), out: frames(goes, LONGEST_FADE), gone: frames(gone, LONGEST_FADE), left: frames(left, LONGEST_FADE) }); // prettier-ignore
}

function lookOf(value: unknown): Look | undefined {
  const { id, settings } = loose(value) ?? {};
  const name = nameOf(id);
  if (!name) return undefined;
  const all = Object.entries(loose(settings) ?? {}).filter(([key, one]) => nameOf(key) && Number.isFinite(one));
  return { id: name, settings: Object.fromEntries(all.slice(0, 50)) as Record<string, number> };
}
function effectOf(value: unknown): Effect | undefined {
  const look = lookOf(value);
  const { strength: given, settings } = loose(value) ?? {};
  const strength = varyingOf(given, 'strength', 1);
  if (!look || strength === undefined) return undefined;
  // One that cannot be read is left out, and the shader has its usual for it.
  const all = Object.entries(loose(settings) ?? {}).flatMap(([key, one]) => {
    const points = nameOf(key) ? pointsOf(one) : undefined;
    return Object.entries((points !== undefined && settingsFrom({ [key]: points })) || {});
  });
  return { id: look.id, settings: Object.fromEntries(all.slice(0, 50)), strength };
}

/** One that is not known is kept, as an effect is, and does nothing. */
function gradeOf(value: unknown): { readonly grade?: Graded } {
  const look = lookOf(value);
  const { strength = 1 } = loose(value) ?? {};
  if (!look || typeof strength !== 'number' || !(strength >= 0 && strength <= 1)) return {};
  return { grade: { ...look, strength: strength + 0 } };
}
/** Of one whose clip is gone they are evened out with each other. */
function evenedOf(value: unknown, media: readonly Media[]): { readonly evened?: { readonly to?: string } } {
  const given = loose(value);
  if (!given) return {};
  const its = media.find(({ id, kind }) => id === given.to && kind === 'video');
  return { evened: its ? { to: its.id } : {} };
}

/** How words come on, or nothing where it cannot be told, when they are there at once. */
function appearsOf(value: unknown): { readonly appears?: Appearing } {
  const { id, by, lasts, gone, whole } = loose(value) ?? {};
  const [name, its] = [nameOf(id), BYS.find((one) => one === by)];
  if (!name || !its || !wholeIn(lasts, COMING.least, COMING.most)) return {};
  const appears = comes(undefined, { id: name, by: its, lasts }, lasts)!;
  if (!isThroughout(name)) return { appears: { ...appears, ...(wholeIn(gone, 1, lasts - 1) ? { gone } : {}) } };
  if (!wholeIn(whole, 1, LONGEST)) return { appears };
  return { appears: { ...appears, ...(wholeIn(gone, 1, whole - 1) ? { gone } : {}), whole } };
}

/** One that is not known is kept, as a newer version has it, and is as none until then. */
const followsOf = (value: unknown): { readonly follows?: string } => {
  const follows = nameOf(value);
  return follows ? { follows } : {};
};

/** Either of the two, without the other where that cannot be read. */
const sitsFrom = (value: unknown): { readonly sits?: Sits } => {
  const { across, down } = loose(value) ?? {};
  const [its, far] = [ACROSS.find((one) => one === across), DOWN.find((one) => one === down)];
  return its || far ? { sits: { ...(its ? { across: its } : {}), ...(far ? { down: far } : {}) } } : {};
};
/** How they leave. A way that is not known here is kept, and one that they cannot leave by is not. */
function leavesOf(value: unknown): { readonly leaves?: Appearing } {
  const { appears } = appearsOf(value);
  return appears && (canLeave(appears.id) || !wayOf(appears.id)) ? { leaves: appears } : {};
}
/** The same of all of them, with their heights in the shapes for which those can be read. */
function allSitFrom(value: unknown): { readonly sits?: AllSit } {
  const { sits } = sitsFrom(value);
  const given = loose(loose(value)?.heights) ?? {};
  const all = Object.keys(FRAMES).filter((shape) => wholeIn(given[shape], 0, 100));
  const heights = Object.fromEntries(all.map((shape) => [shape, (given[shape] as number) + 0]));
  return sits || all.length ? { sits: { ...sits, ...(all.length ? { heights } : {}) } } : {};
}

function whatOf(value: unknown, media: readonly Media[]): What | undefined {
  const {
    kind,
    media: id,
    from = 0,
    speed = SPEEDS.usual,
    text,
    style,
    words,
    picture,
    appears,
    leaves,
    of,
  } = loose(value) ?? {};
  if (kind === 'title') {
    if (typeof text !== 'string') return undefined;
    const said = wordsFrom(loose(words) ?? {});
    const its = media.find((one) => one.id === picture && one.kind === 'image');
    return {
      ...{ kind, text: cutShort(text), style: nameOf(style) ?? 'plain' },
      ...(Object.keys(said).length ? { words: said } : {}),
      ...(its ? { picture: its.id } : {}),
      ...appearsOf(appears),
      ...leavesOf(leaves),
    };
  }
  if (kind === 'empty') return { kind, of: of === 'image' ? of : 'video' };
  const its = media.find((one) => one.id === id);
  if (!its) return undefined;
  if (kind === 'image') return its.kind === kind ? { kind, media: its.id } : undefined;
  if (kind !== 'video' && kind !== 'sound') return undefined;
  if (kind === 'video' ? its.kind !== kind : !its.heard) return undefined;
  if (!wholeIn(from, 0, A_DAY) || !wholeIn(speed, SPEEDS.least, SPEEDS.most)) return undefined;
  return { kind, media: its.id, from, speed };
}

/** What of a file was left out though the rest of it was read, in words. */
const lacking = (value: unknown, { name, captions = [] }: Omit<Media, 'id'>): string[] => {
  const many = listOf(loose(value)?.captions).length - captions.length;
  return many > 0 ? [`${many === 1 ? 'A caption' : `${many} captions`} of ${name} could not be read.`] : [];
};
/** What a file is, or nothing where it cannot be told. */
export function mediaOf(value: unknown): Omit<Media, 'id'> | undefined {
  const { kind, name, lasts = 0, width = 0, height = 0, heard } = loose(value) ?? {};
  if (kind !== 'video' && kind !== 'image' && kind !== 'sound' && kind !== 'font') return undefined;
  const still = kind === 'image' || kind === 'font';
  if (!wholeIn(lasts, still ? 0 : PARTS, A_DAY)) return undefined;
  if (!wholeIn(width, 0, 1 << 16) || !wholeIn(height, 0, 1 << 16)) return undefined;
  const voice = kind === 'sound' ? voiceOf(loose(value)?.voice, lasts) : undefined;
  return {
    ...{ kind, name: textOf(name) ?? '', lasts, width, height, heard: heard === true && !still },
    ...(voice ? { voice } : {}),
    ...(still ? {} : captionsOf(loose(value)?.captions, lasts)),
    ...(still ? {} : heardOf(loose(value)?.words, lasts)),
    ...(kind === 'video' ? toneOf(loose(value)?.tone) : {}),
    ...(!still && heard === true
      ? { ...beatsOf(loose(value)?.beats, lasts), ...turnsOf(loose(value)?.turns, lasts) }
      : {}),
    ...(kind === 'sound' && heard === true ? cueOf(loose(value)?.cue, lasts) : {}),
  };
}
/** Both ways its colours lean or neither, as it was measured. One with no more than that is measured again. */
function toneOf(value: unknown): Pick<Media, 'tone'> {
  const { light, warmth, tint } = loose(value) ?? {};
  const can = (one: unknown) => wholeIn(one, -MOST_TONE, MOST_TONE);
  if (!can(light)) return {};
  return { tone: { light, ...(can(warmth) && can(tint) ? { warmth, tint } : {}) } };
}
/** Places in a file, in order, or nothing. */
function placesOf(value: unknown, most: number, lasts: number): number[] | undefined {
  if (!Array.isArray(value) || value.length > most) return undefined;
  const all: number[] = [];
  for (const one of value) {
    if (!wholeIn(one, (all.at(-1) ?? -1) + 1, lasts)) return undefined;
    all.push(one);
  }
  return all;
}
/** All of them or nothing, and then it is listened to again. */
function beatsOf(value: unknown, lasts: number): Pick<Media, 'beats'> {
  const { at, bar } = loose(value) ?? {};
  const all = placesOf(at, MOST_BEATS, lasts);
  return all && wholeIn(bar, 0, Math.max(0, all.length - 1)) ? { beats: { at: all, bar } } : {};
}
function turnsOf(value: unknown, lasts: number): Pick<Media, 'turns'> {
  const { at, size, marked } = loose(value) ?? {};
  const all = placesOf(at, MOST_TURNS, lasts);
  if (!all || !Array.isArray(size) || size.length !== all.length || !wholeIn(marked, 0, all.length)) return {};
  const sizes = size.filter((one): one is number => wholeIn(one, 1, LARGEST_TURN));
  return sizes.length === all.length ? { turns: { at: all, size: sizes, marked } } : {};
}
/** One of a kind that is not known here is kept, for a version that knows it. */
function cueOf(value: unknown, lasts: number): Pick<Media, 'cue'> {
  const { of, hit, gain } = loose(value) ?? {};
  const name = nameOf(of);
  if (!name || name === NO_CUE || !wholeIn(hit, 0, lasts) || !wholeIn(gain, 1, MOST_GAIN)) return {};
  return { cue: { of: name, hit, gain } };
}
/** Each by itself, as one that cannot be read says nothing of the others. */
function captionsOf(value: unknown, lasts: number): Pick<Media, 'captions'> {
  const all: Caption[] = [];
  for (const one of listOf(value)) {
    const { says, from, to, sits } = loose(one) ?? {};
    if (typeof says !== 'string' || !wholeIn(from, all.at(-1)?.to ?? 0, lasts) || !wholeIn(to, from + 1, lasts))
      continue;
    if (all.length < MOST_CAPTIONS) all.push({ says: cutShort(says, LONGEST_CAPTION), from, to, ...sitsFrom(sits) });
  }
  return all.length ? { captions: all } : {};
}
/** The times of words. One that cannot be read is guessed from those beside it, as one that was never heard is. */
function heardOf(value: unknown, lasts: number): Pick<Media, 'words'> {
  const all = listOf(value).map((one) => {
    const { says, from, to } = loose(one) ?? {};
    return { says, from, to };
  });
  const words = wordsWithin(all, lasts);
  return words.length ? { words } : {};
}
/** Which voice reads and how, each as usual where it cannot be read. */
export function aloudFrom(value: unknown): Aloud | undefined {
  const { by, speed, pause } = loose(value) ?? {};
  const name = nameOf(by);
  if (!name) return undefined;
  const so = wholeIn(speed, TEMPO.least, TEMPO.most) ? speed : TEMPO.usual;
  return { by: name, ...mannerOf({ speed: so, pause: wholeIn(pause, PAUSES.least, PAUSES.most) ? pause : PAUSES.usual }) }; // prettier-ignore
}
/** All of what it says or none, as the times of some alone would be wrong. */
function voiceOf(value: unknown, lasts: number): Voice | undefined {
  const { parts } = loose(value) ?? {};
  const aloud = aloudFrom(value);
  if (!aloud || !Array.isArray(parts) || !parts.length || parts.length > LONGEST_SAID) return undefined;
  const all: Said[] = [];
  let long = 0;
  for (const one of parts) {
    const { says, ends } = loose(one) ?? {};
    if (typeof says !== 'string' || !wholeIn(ends, all.at(-1)?.ends ?? 0, lasts)) return undefined;
    if ((long += says.length) > LONGEST_SAID) return undefined;
    all.push({ says, ends });
  }
  return { ...aloud, parts: all };
}

/** Whether anything is heard as shots come, and how loud. Without a loudness that can be read it is as usual. */
export function cuesFrom(value: unknown): Pick<Project, 'cues'> {
  const given = loose(value);
  if (!given) return {};
  const { volume } = given;
  const [least, most] = LIMITS.volume;
  const can = typeof volume === 'number' && volume >= least && volume <= most;
  return { cues: { volume: can ? volume + 0 : 1 } };
}

/** The name of a pack, as the letters and numbers that browsers make up. */
const packId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,60}$/.test(value);

function fromOf(value: unknown, media: readonly Media[]): From | undefined {
  const { id, name, made, files } = loose(value) ?? {};
  if (!packId(id) || !wholeIn(made, 1, Number.MAX_SAFE_INTEGER / 2)) return undefined;
  const there = Object.entries(loose(files) ?? {}).filter(([key, its]) => isId(key) && media.some((one) => one.id === its)); // prettier-ignore
  return { id, name: textOf(name) ?? '', made, files: Object.fromEntries(there) as Record<string, string> };
}
/** How the cards look, and what is offered. What it does not say, or says wrongly, is as usual. */
function packOf(value: unknown, media: readonly Media[], problems: string[]): Pack | undefined {
  const given = loose(value);
  if (!given) return undefined;
  const [colours, fonts, cards] = [loose(given.colours) ?? {}, loose(given.fonts) ?? {}, loose(given.cards)];
  const has = (id: unknown, kind: Media['kind']): id is string => media.some((one) => one.id === id && one.kind === kind); // prettier-ignore
  const starts = Object.entries(cards ?? {}).flatMap(([style, one], i): [string, CardStart][] => {
    if (i >= MOST_CARDS) {
      problems.push(`The card ${style.slice(0, 60)} is one too many.`);
      return [];
    }
    const { text, picture, look, appears, leaves } = loose(one) ?? {};
    if (!nameOf(style) || typeof text !== 'string') return [];
    // One whose look is no good looks as one of its name usually does.
    const its = look === undefined ? undefined : lookFrom(look, style, problems);
    return [[style, { text: cutShort(text), ...(has(picture, 'image') ? { picture } : {}), ...(style === CAPTIONS ? {} : { ...appearsOf(appears), ...leavesOf(leaves) }), ...(its ? { look: its } : {}) }]]; // prettier-ignore
  });
  const from = fromOf(given.from, media);
  const joins = joinsFrom(loose(given.joins) ?? {});
  const plan = planFrom(given.plan);
  const across = ACROSS.find((one) => one === given.across);
  const looks = (of: 'transitions' | 'effects') => Array.isArray(given[of]) ? { [of]: given[of].slice(0, MOST_LOOKS).flatMap((one) => lookOf(one) ?? []) } : {}; // prettier-ignore
  return {
    colours: Object.fromEntries(COLOURS.map((name) => [name, isColour(colours[name]) ? colours[name] : USUAL_PACK.colours[name]])) as Pack['colours'], // prettier-ignore
    fonts: Object.fromEntries(FONTS.flatMap((name) => (has(fonts[name], 'font') ? [[name, fonts[name]]] : []))),
    always: wordsFrom(loose(given.always) ?? {}),
    ...(from ? { from } : {}),
    ...(cards ? { cards: Object.fromEntries(starts) } : {}),
    ...looks('transitions'),
    ...looks('effects'),
    ...(joins ? { joins } : {}),
    ...followsOf(given.follows),
    ...(across ? { across } : {}),
    ...gradeOf(given.grade),
    ...(plan ? { plan } : {}),
  };
}

/** A pack from text that anyone could have written, as `readProject` reads a project. */
export function readPack(
  value: unknown,
): { readonly pack: Packed; readonly problems: readonly string[] } | { readonly refused: 'newer' | 'not a pack' } {
  const given = loose(value);
  if (!given || !wholeIn(given.version, 1, Number.MAX_SAFE_INTEGER)) return { refused: 'not a pack' };
  if (given.version > VERSION) return { refused: 'newer' };
  const problems: string[] = [];
  const media: Media[] = [];
  listOf(given.media).forEach((one, i) => {
    const its = media.length < MOST_MEDIA ? mediaOf(one) : undefined;
    const id = loose(one)?.id;
    if (its && isId(id) && !media.some((other) => other.id === id)) media.push({ id, ...its });
    else problems.push(`File ${i + 1}${its?.name ? `, ${its.name},` : ''} could not be read.`);
  });
  const look = packOf(given, media, problems);
  if (!look?.from) return { refused: 'not a pack' };
  return { pack: { ...look, from: { ...look.from, files: {} }, media }, problems };
}
/** A pack as it is written down. */
export const writePack = (pack: Packed): string => JSON.stringify({ version: VERSION, ...pack });

export function readProject(value: unknown): Read {
  const given = loose(value);
  if (!given || !wholeIn(given.version, 1, Number.MAX_SAFE_INTEGER)) return { refused: 'not a project' };
  if (given.version > VERSION) return { refused: 'newer' };

  const problems: string[] = [];
  const ids = new Set<string>();
  let made = 0;
  /** An id of ours, that nothing else has. */
  const idOf = (one: unknown): string | undefined => {
    const id = loose(one)?.id;
    if (!isId(id) || ids.has(id)) return undefined;
    ids.add(id);
    made = Math.max(made, Number(id.slice(1)));
    return id;
  };

  const media: Media[] = [];
  listOf(given.media).forEach((one, i) => {
    const its = media.length < MOST_MEDIA ? mediaOf(one) : undefined;
    const id = its && idOf(one);
    if (id) {
      media.push({ id, ...its });
      problems.push(...lacking(one, its));
    } else problems.push(`File ${i + 1}${its?.name ? `, ${its.name},` : ''} could not be read.`);
  });

  const pack = packOf(given.pack, media, problems);
  const usual = pack?.transitions?.[0] ?? USUAL_TRANSITION;
  const layers: Layer[] = [];
  listOf(given.layers).forEach((one, l) => {
    const { kind, items } = loose(one) ?? {};
    const { under, name } = loose(one) ?? {};
    const known = kind === 'picture' || kind === 'sound' ? kind : undefined;
    const full = known && layers.filter((layer) => layer.kind === known).length >= MOST_LAYERS[known];
    const id = known && !full ? idOf(one) : undefined;
    if (!known || !id) {
      problems.push(`Layer ${l + 1} could not be read.`);
      return;
    }
    const all: Item[] = [];
    listOf(items).forEach((one, i) => {
      const item = itemOf(one, media, known);
      const next = item && all.length < MOST_ITEMS ? { id: '', ...item } : undefined;
      const its = next && fits([...all.slice(-2), next]) ? idOf(one) : undefined;
      if (!next || !its) {
        problems.push(`Item ${i + 1} of layer ${l + 1} could not be read.`);
        return;
      }
      const { transition, ...rest } = next;
      const beside = overlapAt([...all.slice(-1), next], all.length ? 1 : 0);
      all.push({ ...rest, id: its, ...(beside ? { transition: transition ?? usual } : {}) });
    });
    const quieter =
      known === 'sound' && typeof under === 'number' && under >= 0 && under <= 1 ? { under: under + 0 } : {};
    const called = typeof name === 'string' ? layerNamed(name) : '';
    layers.push({ id, kind: known, items: all, ...quieter, ...(called ? { name: called } : {}) });
  });

  const script: Shot[] = [];
  listOf(given.script).forEach((one, i) => {
    const words = script.length < MOST_SHOTS ? wordsOf(one) : undefined;
    const id = words && idOf(one);
    if (id) script.push({ id, ...words });
    else problems.push(`Shot ${i + 1} of the script could not be read.`);
  });
  // One that is gone since was given out all the same, or another could come to be taken for it.
  for (const { items } of layers) for (const { shot, zooms = [], marks = [], recordings = [] } of items) made = Math.max(made, Number(shot?.slice(1) ?? 0), ...[...zooms, ...marks, ...recordings.flatMap((one) => [...(one.zooms ?? []), ...(one.marks ?? [])])].map(({ id }) => Number(id.slice(1)))); // prettier-ignore

  const frame = Object.keys(FRAMES).find((one) => one === given.frame) as FrameId | undefined;
  if (!frame) problems.push('The shape of the frame is not known, so it is wide.');
  if (wholeIn(given.made, made, Number.MAX_SAFE_INTEGER / 2)) made = given.made;
  const aloud = aloudFrom(given.aloud);
  const parts = inParts(script);
  const spared = SPARED.filter((one) => listOf(given.without).includes(one) && !parts.some(({ part }) => part === one));
  const project = {
    ...({ version: VERSION, frame: frame ?? 'wide', made, media, layers } as const),
    ...(pack ? { pack } : {}),
    ...(script.length ? { script: parts } : {}),
    ...(spared.length ? { without: spared } : {}),
    ...letBeOf(given.letBe),
    ...(aloud && (aloud.by !== FIRST || Object.keys(mannerOf(aloud)).length) ? { aloud } : {}),
    ...(isThroughout(nameOf(loose(given.appears)?.id) ?? '') ? {} : appearsOf(given.appears)),
    ...followsOf(given.follows),
    ...allSitFrom(given.sits),
    ...gradeOf(given.grade),
    ...evenedOf(given.evened, media),
    ...cuesFrom(given.cues),
    ...postsOf(given.post),
  };
  return { project, problems };
}

/** What somebody wrote to be posted, for the places that are known here. Nothing at all can be what they want. */
function postsOf(value: unknown): Pick<Project, 'post'> {
  const given = loose(value) ?? {};
  const all = (['linkedin', 'youtube'] as const).flatMap((place) => {
    const text = given[place];
    return typeof text === 'string' ? [[place, cutShort(text.replace(/\r\n?/g, '\n'), LONGEST_POST)]] : [];
  });
  return all.length ? { post: Object.fromEntries(all) as Project['post'] & object } : {};
}
/** What was let be of the checks that are known here, each once. */
function letBeOf(value: unknown): Pick<Project, 'letBe'> {
  const all = new Map<CheckId, number>();
  for (const one of listOf(value)) {
    const { check, much } = loose(one) ?? {};
    const id = CHECKS.find((its) => its === check);
    if (id && id !== 'missing' && typeof much === 'number' && much >= 0 && Number.isFinite(much) && !all.has(id)) all.set(id, much || 0); // prettier-ignore
  }
  return all.size ? { letBe: [...all].map(([check, much]) => ({ check, much })) } : {};
}
function wordsOf(value: unknown): Omit<Shot, 'id'> | undefined {
  const { says, sees, part, chapter, like } = loose(value) ?? {};
  if (typeof says !== 'string' && typeof sees !== 'string') return undefined;
  const its = part === 'hook' || part === 'close' ? { part } : typeof chapter === 'string' ? { chapter: cutShort(chapter.replace(/\s+/g, ' '), LONGEST_NAME) } : {}; // prettier-ignore
  const text = (one: unknown) => (typeof one === 'string' ? cutShort(one.replace(/\r\n?/g, '\n'), LONGEST_SAID) : '');
  const old = text(says) ? '' : text(like);
  return { says: text(says), sees: text(sees), ...its, ...(old ? { like: old } : {}) } as Omit<Shot, 'id'>;
}
/** A hook that is not first is none, and so with a close that is not last. The words of either are there all the same. */
function inParts(script: readonly Shot[]): readonly Shot[] {
  const hooks = script.findIndex(({ part }) => part !== 'hook');
  const closes = script.findLastIndex(({ part }) => part !== 'close');
  return script.map((one, i) => {
    const stays = one.part === 'hook' ? hooks < 0 || i < hooks : i > closes;
    return !one.part || stays ? one : asPart(one, undefined);
  });
}

function placeOf(value: unknown): Place | undefined {
  const place = loose(value) ?? {};
  const x = varyingOf(place.x, 'x', USUAL_PLACE.x as number);
  const y = varyingOf(place.y, 'y', USUAL_PLACE.y as number);
  const size = varyingOf(place.size, 'size', USUAL_PLACE.size as number);
  const turn = varyingOf(place.turn, 'turn', USUAL_PLACE.turn as number);
  if (x === undefined || y === undefined || size === undefined || turn === undefined) return undefined;
  return { x, y, size, turn };
}
/** Of the shapes there are, those of which it can be read. In all others it lies as it usually does. */
function shapesOf(value: unknown): Item['shapes'] {
  const given = loose(value) ?? {};
  const all = Object.keys(FRAMES).flatMap((frame): [string, Own][] => {
    const own = loose(given[frame]);
    const place = own && placeOf(own.place);
    return place ? [[frame, { place, ...(isFit(own.fit) ? { fit: own.fit } : {}) }]] : [];
  });
  return all.length ? Object.fromEntries(all) : undefined;
}

/** One for each shape, or none at all where any of them is none, as it would be over all of the frame in that alone. */
function panesFrom(value: unknown): Panes | undefined {
  const given = loose(value) ?? {};
  const all = Object.keys(FRAMES).flatMap((frame): [string, Pane][] => {
    const { x, y, wide, high } = loose(given[frame]) ?? {};
    const pane = paneOf({ x, y, wide, high } as Pane);
    return pane ? [[frame, pane]] : [];
  });
  return all.length === Object.keys(FRAMES).length ? (Object.fromEntries(all) as unknown as Panes) : undefined;
}

/** What is round one that is in a part of the frame. Of a kind that is not known here there is none. */
function mountFrom(value: unknown): Mount | undefined {
  const { kind, says } = loose(value) ?? {};
  if (!isMount(kind)) return undefined;
  const its = typeof says === 'string' ? addressed(says) : '';
  return { kind, ...(its ? { says: its } : {}) };
}

/** Those that can be read, in order and none over another. One that is over the one before is left out. */
function zoomsFrom(value: unknown): readonly Zoom[] {
  const all: Zoom[] = [];
  for (const one of listOf(value)) {
    const { id, at, lasts, box } = loose(one) ?? {};
    const its = Array.isArray(box) && box.length === 4 ? boxOf(box as unknown as Box) : undefined;
    const last = all.at(-1);
    if (!its || !isId(id) || !wholeIn(at, -FAR_OUT, FAR_OUT) || !wholeIn(lasts, 1, FAR_OUT)) continue;
    if (all.length >= MOST_ZOOMS || (last && at < over(last)) || all.some((other) => other.id === id)) continue;
    all.push({ id, at: at + 0, lasts, box: its });
  }
  return all;
}

/** Those that can be read, by when each comes. */
function marksFrom(value: unknown): readonly Mark[] {
  const all: Mark[] = [];
  for (const one of listOf(value)) {
    const { id, at, lasts, kind, from, to, colour, wide } = loose(one) ?? {};
    const its = markOf({ kind, from, to, colour, wide });
    if (!its || !isId(id) || !wholeIn(at, -FAR_OUT, FAR_OUT) || !wholeIn(lasts, 1, FAR_OUT)) continue;
    if (all.length < MOST_MARKS && !all.some((other) => other.id === id)) all.push({ id, at: at + 0, lasts, ...its });
  }
  return all.sort((a, b) => a.at - b.at);
}

/** Those of files that are here and of the kind of the first, each once. */
function recordingsFrom(value: unknown, what: What, media: readonly Media[]): readonly Recording[] {
  const all: Recording[] = [];
  if (what.kind !== 'video' && what.kind !== 'image') return all;
  for (const one of listOf(value)) {
    const { media: id, by = 0, zooms, marks } = loose(one) ?? {};
    const its = media.find((other) => other.id === id);
    if (its?.kind !== what.kind || its.id === what.media || all.some((other) => other.media === id)) continue;
    if (!wholeIn(by, -A_DAY, A_DAY) || all.length >= MOST_RECORDINGS) continue;
    const [gone, drawn] = [zoomsFrom(zooms), marksFrom(marks)];
    all.push({
      media: its.id,
      ...(by && what.kind === 'video' ? { by } : {}),
      ...(gone.length ? { zooms: gone } : {}),
      ...(drawn.length ? { marks: drawn } : {}),
    });
  }
  return all;
}

function itemOf(value: unknown, media: readonly Media[], kind: Layer['kind']): Omit<Item, 'id'> | undefined {
  const given = loose(value);
  if (!given) return undefined;
  const { at, lasts } = given;
  const what = whatOf(given.what, media);
  if (!what || !suits(what, kind) || !wholeIn(at, 0, LONGEST) || !wholeIn(lasts, 1, LONGEST - at)) return undefined;
  const place = placeOf(given.place);
  const opacity = varyingOf(given.opacity, 'opacity', 1);
  const volume = varyingOf(given.volume, 'volume', 1);
  if (!place || opacity === undefined || volume === undefined) return undefined;
  const shapes = kind === 'picture' ? shapesOf(given.shapes) : undefined;
  const effects = listOf(given.effects)
    .slice(0, MOST_EFFECTS)
    .flatMap((one) => effectOf(one) ?? []);
  const transition = lookOf(given.transition);
  const panes = canLayOut({ what }) ? panesFrom(given.panes) : undefined;
  const mount = panes && mountFrom(given.mount);
  const zooms = canZoom({ what }) ? zoomsFrom(given.zooms) : [];
  const marks = canMark({ what }) ? marksFrom(given.marks) : [];
  const recordings = recordingsFrom(given.recordings, what, media);
  return {
    ...{ at, lasts, what, place, opacity, volume, effects },
    ...('speed' in what ? fadesOf(given.fades) : {}),
    ...(isFit(given.fit) ? { fit: given.fit } : {}),
    ...(shapes ? { shapes } : {}),
    ...(zooms.length ? { zooms } : {}),
    ...(marks.length ? { marks } : {}),
    ...(recordings.length ? { recordings } : {}),
    ...(panes ? { panes } : {}),
    ...(mount ? { mount } : {}),
    ...(transition ? { transition } : {}),
    ...(isId(given.shot) ? { shot: given.shot } : {}),
    ...(given.ungraded === true && what.kind !== 'title' && what.kind !== 'sound' ? { ungraded: true } : {}),
    ...(kind === 'picture' && nameOf(given.cue) ? { cue: given.cue as string } : {}),
  };
}

/** As text, to be kept or sent. */
export const writeProject = (project: Project): string => JSON.stringify(project);
