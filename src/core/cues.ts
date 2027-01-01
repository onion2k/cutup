/**
 * What is heard by itself as one shot becomes another and as a title comes: a whoosh, a hit. None of it is on a layer, as those
 * of sound are for voices and music: it is worked out from what there is to see, so that it goes along with every edit. A project
 * has one sound of each kind that it needs, and which kind that is is said here, or by an item for itself.
 */
import type { Heard } from './at';
import { CLOSING, isTitleOf } from './cards';
import { addMediaAs, without } from './edits';
import { endOf, lengthOf, LIMITS, overlapAt, PARTS, RATE, type Item, type Media, type Project } from './project';

/** The kinds there are. An id given out is kept. */
export const CUES = {
  whoosh: 'Whoosh',
  zoom: 'Zoom',
  glitch: 'Glitch',
  drop: 'Water drop',
  shatter: 'Shatter',
  shutter: 'Shutter',
  burn: 'Burn',
  impact: 'Impact',
  chime: 'Chime',
  pop: 'Pop',
} as const;
export type CueId = keyof typeof CUES;
export const CUE_IDS = Object.keys(CUES) as CueId[];
/** What an item says that is to come with no sound. */
export const NO_CUE = 'none';
export const isCue = (id: string): id is CueId => Object.hasOwn(CUES, id);

/** What goes with a transition, by its id. One that is soft has none, and one that is not here has a whoosh. */
const BY: Readonly<Record<string, CueId | typeof NO_CUE>> = {
  ...{ Fade: NO_CUE, FadeColor: NO_CUE, DefocusBlur: NO_CUE, BokehDissolve: NO_CUE, FlowDissolve: NO_CUE },
  ...{ Dust: NO_CUE, Smoke: NO_CUE, HeatHaze: NO_CUE, InkBleed: NO_CUE },
  ...{ BlackHole: 'zoom', CircleLimit: 'zoom', CrossZoom: 'zoom', EndlessZoom: 'zoom', FractalDive: 'zoom', LensPush: 'zoom', Planet: 'zoom', Portal: 'zoom', Tunnel: 'zoom', ZoomThrough: 'zoom' }, // prettier-ignore
  ...{ GlitchMemories: 'glitch', Lightning: 'glitch', PixelSort: 'glitch', VhsTracking: 'glitch' },
  ...{ Caustics: 'drop', LiquidFill: 'drop', WaterDrop: 'drop' },
  ...{ Frost: 'shatter', Shatter: 'shatter' },
  ...{ Flash: 'shutter', PhotoDevelop: 'shutter' },
  ...{ BurnThrough: 'burn', FilmBurn: 'burn', Lava: 'burn' },
  ...{ CameraShake: 'impact' },
  ...{ Blocks: 'pop', Bubbles: 'pop', Dots: 'pop', Tiles: 'pop', VoxelRise: 'pop' },
};
export const cueBy = (transition: string): CueId | typeof NO_CUE =>
  Object.hasOwn(BY, transition) ? BY[transition]! : 'whoosh';

/** Whether it is the rest of a card that was cut in two, which has come already. */
const goesOn = (before: Item | undefined, { at, what }: Item): boolean =>
  !!before && endOf(before) === at && before.what.kind === 'title' && what.kind === 'title' && before.what.style === what.style && before.what.text === what.text; // prettier-ignore

/** Which kind is heard as one comes where it says nothing of that itself: a title has its own, and all else goes by its transition. */
export function usualCue(items: readonly Item[], i: number): string {
  const one = items[i]!;
  if (!goesOn(items[i - 1], one)) {
    if (isTitleOf(one.what, 'title')) return 'impact';
    if (CLOSING.some((style) => isTitleOf(one.what, style))) return 'chime';
  }
  return one.transition ? cueBy(one.transition.id) : NO_CUE;
}

/** One that is to be heard: for which item, of which kind, and on which frame, which can be half way through one. */
interface Comes {
  readonly item: string;
  readonly of: string;
  readonly on: number;
}
function comingIn({ cues, layers }: Project): readonly Comes[] {
  if (!cues) return [];
  return layers.flatMap(({ kind, items }) =>
    kind !== 'picture'
      ? []
      : items.flatMap((item, i): Comes[] => {
          const of = item.cue ?? usualCue(items, i);
          // Half way through becoming it, which is when a transition is fastest.
          return of === NO_CUE ? [] : [{ item: item.id, of, on: item.at + overlapAt(items, i) / 2 }];
        }),
  );
}
/** The sound that a project has of a kind. */
export const cueFile = ({ media }: Pick<Project, 'media'>, of: string): Media | undefined =>
  media.find(({ cue }) => cue?.of === of);
/** The kinds that are heard in it, in the order that they are listed in. */
export function cuesUsed(project: Project): readonly string[] {
  const used = new Set(comingIn(project).map(({ of }) => of));
  return [...CUE_IDS.filter((id) => used.has(id)), ...[...used].filter((id) => !isCue(id))];
}
/** Those of them that it has no sound for yet. */
export const cuesMissing = (project: Project): readonly string[] => cuesUsed(project).filter((of) => !cueFile(project, of)); // prettier-ignore

/** How long one takes to go where the video ends before it does, in frames. */
const GOES = 10;
/** All of them as they are heard, each with its hit on its frame, or with its beginning left out where the video begins too late for it. */
export function cuesHeard(project: Project): readonly Heard[] {
  const ends = lengthOf(project);
  const volume = project.cues?.volume;
  if (!volume) return [];
  return comingIn(project).flatMap(({ item, of, on }): Heard[] => {
    const file = cueFile(project, of);
    if (!file?.cue) return [];
    const begins = on * PARTS - file.cue.hit;
    const at = Math.max(0, Math.ceil(begins / PARTS));
    const from = at * PARTS - begins;
    const whole = Math.floor((file.lasts - from) / PARTS);
    const lasts = Math.min(whole, ends - at);
    if (lasts < 1) return [];
    return [
      {
        ...{ item: `cue ${item}`, media: file.id, at, lasts, speed: 1, cue: true },
        from: from / (RATE * PARTS),
        volume: (volume * file.cue.gain) / 100,
        ...{ comes: 0, goes: lasts < whole ? Math.min(GOES, lasts) : 0, gone: 0, left: 0 },
        ...{ carriesOn: false, carriedOn: false },
      },
    ];
  });
}

/** Has them heard, this loud, or none of them. */
export function setCues(project: Project, volume: number | undefined): Project {
  const { cues, ...rest } = project;
  if (volume === undefined) return cues ? rest : project;
  const [least, most] = LIMITS.volume;
  if (Number.isNaN(volume)) return project;
  const held = Math.min(most, Math.max(least, volume)) + 0;
  return cues?.volume === held ? project : { ...rest, cues: { volume: held } };
}
/** Says which kind is heard as one item comes, or `none`, or that it is as usual, which is not kept. */
export function setCue(project: Project, id: string, of: string | undefined): Project {
  const layer = project.layers.find(({ items }) => items.some((one) => one.id === id));
  const i = layer?.items.findIndex((one) => one.id === id) ?? -1;
  const item = layer?.items[i];
  if (!layer || !item || layer.kind !== 'picture' || (of !== undefined && of !== NO_CUE && !isCue(of))) return project;
  const cue = of === usualCue(layer.items, i) ? undefined : of;
  if (item.cue === cue) return project;
  const rest = without(item, 'cue');
  const items = layer.items.with(i, cue === undefined ? rest : { ...rest, cue });
  return { ...project, layers: project.layers.map((one) => (one === layer ? { ...one, items } : one)) };
}
/** Has this file be the one sound of its kind, by an id that was given out for it. Any it takes the place of goes. */
export function putCue(project: Project, media: Omit<Media, 'id'>, id: string): Project {
  const { cue } = media;
  if (!cue || media.kind !== 'sound' || !media.heard) return project;
  const used = new Set(project.layers.flatMap(({ items }) => items.map(({ what }) => ('media' in what ? what.media : '')))); // prettier-ignore
  const left = project.media.filter((one) => one.cue?.of !== cue.of);
  const next = addMediaAs({ ...project, media: left }, media, id);
  if (!next.media.some((one) => one.id === id)) return project;
  // One that somebody put on a layer as well stays there, as a sound like any other.
  const stays = project.media.flatMap((one) => {
    if (one.cue?.of !== cue.of || !used.has(one.id)) return [];
    const rest: { -readonly [key in keyof Media]: Media[key] } = { ...one };
    delete rest.cue;
    return [rest];
  });
  return stays.length ? { ...next, media: [...stays, ...next.media] } : next;
}
