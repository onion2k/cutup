/**
 * A project read from text that anyone could have written: a file that was sent, or what a browser kept from an older
 * version of this. What cannot be made sense of is left out and named, and the rest still opens. Nothing is taken over
 * that is not known here, so what comes of it is always a project that every edit can go on from.
 */
import { limited } from './edits';
import { COLOURS, FONTS, isColour, isName, USUAL_PACK, wordsFrom, type Pack } from './pack';
import {
  cutShort,
  fits,
  FRAMES,
  LONGEST,
  LONGEST_NAME,
  MOST_EFFECTS,
  MOST_ITEMS,
  MOST_LAYERS,
  MOST_MEDIA,
  overlapAt,
  PARTS,
  SPEEDS,
  suits,
  USUAL_PLACE,
  USUAL_TRANSITION,
  VERSION,
  type Effect,
  type FrameId,
  type Item,
  type Layer,
  type Limited,
  type Look,
  type Media,
  type Project,
  type What,
} from './project';
import { EASES, type Point, type Varying } from './varying';

export type Read =
  | { readonly project: Project; /** What was left out, for whoever opened it. */ readonly problems: readonly string[] }
  | { readonly refused: 'newer' | 'not a project' };

type Loose = Readonly<Record<string, unknown>>;
const loose = (value: unknown): Loose | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : undefined;
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const wholeIn = (value: unknown, least: number, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= least && (value as number) <= most;
const textOf = (value: unknown): string | undefined => (typeof value === 'string' ? value.slice(0, 200) : undefined);
/** The name of a shader, a style or a setting. */
const nameOf = (value: unknown): string | undefined => (isName(value) ? value : undefined);
/** The longest file there is any sense in: a day, in hundredths of a frame. */
const A_DAY = 24 * 60 * 60 * 30 * PARTS;

function varyingOf(value: unknown, of: Limited, usual: number): Varying | undefined {
  if (value === undefined) return usual;
  if (typeof value === 'number') return limited(value, of);
  if (!Array.isArray(value)) return undefined;
  const points = value.map((one): Point => {
    const { at, value, ease } = loose(one) ?? {};
    return { at: at as number, value: value as number, ease: EASES.find((known) => known === ease) ?? 'straight' };
  });
  return limited(points, of);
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
  const strength = varyingOf(loose(value)?.strength, 'strength', 1);
  return look && strength !== undefined ? { ...look, strength } : undefined;
}

function whatOf(value: unknown, media: readonly Media[]): What | undefined {
  const { kind, media: id, from = 0, speed = SPEEDS.usual, text, style, words, picture } = loose(value) ?? {};
  if (kind === 'title') {
    if (typeof text !== 'string') return undefined;
    const said = wordsFrom(loose(words) ?? {});
    const its = media.find((one) => one.id === picture && one.kind === 'image');
    return {
      ...{ kind, text: cutShort(text), style: nameOf(style) ?? 'plain' },
      ...(Object.keys(said).length ? { words: said } : {}),
      ...(its ? { picture: its.id } : {}),
    };
  }
  const its = media.find((one) => one.id === id);
  if (!its) return undefined;
  if (kind === 'image') return its.kind === kind ? { kind, media: its.id } : undefined;
  if (kind !== 'video' && kind !== 'sound') return undefined;
  if (kind === 'video' ? its.kind !== kind : !its.heard) return undefined;
  if (!wholeIn(from, 0, A_DAY) || !wholeIn(speed, SPEEDS.least, SPEEDS.most)) return undefined;
  return { kind, media: its.id, from, speed };
}

function mediaOf(value: unknown): Omit<Media, 'id'> | undefined {
  const { kind, name, lasts = 0, width = 0, height = 0, heard } = loose(value) ?? {};
  if (kind !== 'video' && kind !== 'image' && kind !== 'sound' && kind !== 'font') return undefined;
  const still = kind === 'image' || kind === 'font';
  if (!wholeIn(lasts, still ? 0 : PARTS, A_DAY)) return undefined;
  if (!wholeIn(width, 0, 1 << 16) || !wholeIn(height, 0, 1 << 16)) return undefined;
  return { kind, name: textOf(name) ?? '', lasts, width, height, heard: heard === true && !still };
}

/** How the cards look. What it does not say, or says wrongly, is as usual. */
function packOf(value: unknown, media: readonly Media[]): Pack | undefined {
  const given = loose(value);
  if (!given) return undefined;
  const [colours, fonts] = [loose(given.colours) ?? {}, loose(given.fonts) ?? {}];
  const isFont = (id: unknown): id is string => media.some((one) => one.id === id && one.kind === 'font');
  return {
    colours: Object.fromEntries(COLOURS.map((name) => [name, isColour(colours[name]) ? colours[name] : USUAL_PACK.colours[name]])) as Pack['colours'], // prettier-ignore
    fonts: Object.fromEntries(FONTS.flatMap((name) => (isFont(fonts[name]) ? [[name, fonts[name]]] : []))),
    always: wordsFrom(loose(given.always) ?? {}),
  };
}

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
    if (typeof id !== 'string' || !/^n[1-9]\d{0,14}$/.test(id) || ids.has(id)) return undefined;
    ids.add(id);
    made = Math.max(made, Number(id.slice(1)));
    return id;
  };

  const media: Media[] = [];
  listOf(given.media).forEach((one, i) => {
    const its = media.length < MOST_MEDIA ? mediaOf(one) : undefined;
    const id = its && idOf(one);
    if (id) media.push({ id, ...its });
    else problems.push(`File ${i + 1}${its?.name ? `, ${its.name},` : ''} could not be read.`);
  });

  const layers: Layer[] = [];
  listOf(given.layers).forEach((one, l) => {
    const { kind, items } = loose(one) ?? {};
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
      all.push({ ...rest, id: its, ...(beside ? { transition: transition ?? USUAL_TRANSITION } : {}) });
    });
    layers.push({ id, kind: known, items: all });
  });

  const frame = Object.keys(FRAMES).find((one) => one === given.frame) as FrameId | undefined;
  if (!frame) problems.push('The shape of the frame is not known, so it is wide.');
  if (wholeIn(given.made, made, Number.MAX_SAFE_INTEGER / 2)) made = given.made;
  const name = typeof given.name === 'string' ? cutShort(given.name, LONGEST_NAME) : '';
  const pack = packOf(given.pack, media);
  const project = { version: VERSION, name, frame: frame ?? 'wide', made, media, layers, ...(pack ? { pack } : {}) } as const; // prettier-ignore
  return { project, problems };
}

function itemOf(value: unknown, media: readonly Media[], kind: Layer['kind']): Omit<Item, 'id'> | undefined {
  const given = loose(value);
  if (!given) return undefined;
  const { at, lasts } = given;
  const what = whatOf(given.what, media);
  if (!what || !suits(what, kind) || !wholeIn(at, 0, LONGEST) || !wholeIn(lasts, 1, LONGEST - at)) return undefined;
  const place = loose(given.place) ?? {};
  const x = varyingOf(place.x, 'x', USUAL_PLACE.x as number);
  const y = varyingOf(place.y, 'y', USUAL_PLACE.y as number);
  const size = varyingOf(place.size, 'size', USUAL_PLACE.size as number);
  const turn = varyingOf(place.turn, 'turn', USUAL_PLACE.turn as number);
  const opacity = varyingOf(given.opacity, 'opacity', 1);
  const volume = varyingOf(given.volume, 'volume', 1);
  if (x === undefined || y === undefined || size === undefined || turn === undefined) return undefined;
  if (opacity === undefined || volume === undefined) return undefined;
  const effects = listOf(given.effects)
    .slice(0, MOST_EFFECTS)
    .flatMap((one) => effectOf(one) ?? []);
  const transition = lookOf(given.transition);
  return {
    ...{ at, lasts, what, place: { x, y, size, turn }, opacity, volume, effects },
    ...(given.fit === 'fill' ? { fit: given.fit } : {}),
    ...(transition ? { transition } : {}),
  };
}

/** As text, to be kept or sent. */
export const writeProject = (project: Project): string => JSON.stringify(project);
