/**
 * Where captions are on the picture: how far across their lines lie, and how far down they are. All of them go by what the
 * project says, or else by its pack, and one can say something else for itself, as where it lies over what is to be seen.
 */
import { captionOf, withCaption, type Which } from './captions';
import { captionCard, cardOf, CARDS, type Box, type Boxes, type Card } from './cards';
import { clearOf } from './clear';
import type { Pack } from './pack';
import {
  FRAMES,
  type Across,
  type AllSit,
  type Caption,
  type Down,
  type FrameId,
  type Project,
  type Sits,
} from './project';

/** From the left to the right, and from the top to the bottom, each by an id that is kept once given out. */
export const ACROSS = ['left', 'centre', 'right'] as const satisfies readonly Across[];
export const DOWN = ['top', 'middle', 'bottom'] as const satisfies readonly Down[];
/** How lines lie where nobody says. */
export const USUAL_ACROSS: Across = 'centre';
/** Under a line that runs along the top, so that both can be there at once. */
const GAP = 16;
const SHAPES = Object.keys(FRAMES) as FrameId[];

/** From the top to the bottom of all there is on a card, in one shape. */
function spanOf({ marks, lines, picture }: Card, shape: FrameId) {
  const all: Box[] = [...marks, ...lines].map(({ at }) => at[shape]);
  if (picture) all.push(picture[shape]);
  return { top: Math.min(...all.map(([, y]) => y)), bottom: Math.max(...all.map(([, y, , high]) => y + high)) };
}
/** Which third of the part that nothing is laid over the middle of a card is in. */
function downIn(card: Card, shape: FrameId): Down {
  const { top, bottom } = spanOf(card, shape);
  const { top: from, bottom: to } = clearOf(shape) ?? { top: 0, bottom: 1 };
  const part = ((top + bottom) / 2 / FRAMES[shape].height - from) / (to - from);
  return part < 1 / 3 ? 'top' : part < 2 / 3 ? 'middle' : 'bottom';
}
const captions = (pack: Pack | undefined) => cardOf(captionCard('', pack), pack);
/** How far down the captions of a pack are by themselves, which is as its card has them. */
export const downOf = (pack: Pack | undefined, shape: FrameId): Down => downIn(captions(pack), shape);

/** Where one is in the shape on show. A height goes before how far down it would be without. */
export interface Sitting extends Required<Sits> {
  readonly height?: number;
}
/** Where a caption is: as it says itself, or else as the project does, or its pack. */
export function sitsOf({ sits, pack, frame }: Project, its?: Sits): Sitting {
  const height = its?.down ? undefined : sits?.heights?.[frame];
  return {
    across: its?.across ?? sits?.across ?? pack?.across ?? USUAL_ACROSS,
    down: its?.down ?? sits?.down ?? downOf(pack, frame),
    ...(height === undefined ? {} : { height }),
  };
}

/** Of the place for two lines, what is under a first one. That is where it always is, whether there is a second or not. */
function underOne({ lines }: Card, shape: FrameId): number {
  const text = lines.find(({ name }) => name === 'text');
  return text ? Math.max(0, text.at[shape][3] - 1.3 * text.most - (text.block ? 20 : 0)) : 0;
}
/** How far down all that is on the card of the captions is to begin in one shape. */
function topIn(card: Card, { down, height }: Sitting, shape: FrameId): number {
  const { top, bottom } = spanOf(card, shape);
  const [high, all] = [bottom - top, FRAMES[shape].height];
  const room = Math.max(0, all - high);
  if (height !== undefined) return Math.round((room * height) / 100);
  if (downIn(card, shape) === down) return top;
  const [, under, , thick] = CARDS.ticker.marks[0].at[shape];
  const usual = CARDS.captions.lines[0].at[shape];
  const to = down === 'top' ? under + thick + GAP : down === 'middle' ? (room + underOne(card, shape)) / 2 : usual[1] + usual[3] - high; // prettier-ignore
  return Math.round(Math.max(0, Math.min(room, to)));
}
/** How far down all captions are in the shape on show, as a height, and whether what apps lay over a video is on them there. */
export function heightOf(project: Project): { readonly height: number; readonly covered: boolean } {
  const { frame, pack } = project;
  const card = captions(pack);
  const { top, bottom } = spanOf(card, frame);
  const [at, all] = [topIn(card, sitsOf(project), frame), FRAMES[frame].height];
  const clear = clearOf(frame);
  const room = all - (bottom - top);
  return {
    height: room > 0 ? Math.round((at / room) * 100) : 0,
    covered: !!clear && (at < Math.floor(clear.top * all) || at + bottom - top > Math.ceil(clear.bottom * all)),
  };
}

/** The card of the captions with its lines so. One that is that far down already stays just where its pack has it. */
export function sat(card: Card, sitting: Sitting): Card {
  const { across } = sitting;
  const by = Object.fromEntries(SHAPES.map((shape) => [shape, topIn(card, sitting, shape) - spanOf(card, shape).top])) as Record<FrameId, number>; // prettier-ignore
  const moved = (at: Boxes) => Object.fromEntries(SHAPES.map((shape) => {
    const [x, y, wide, high] = at[shape];
    return [shape, [x, y + by[shape], wide, high]];
  })) as unknown as Boxes; // prettier-ignore
  return {
    ...card,
    marks: card.marks.map((one) => ({ ...one, at: moved(one.at) })),
    lines: card.lines.map((one) => ({
      ...one,
      at: moved(one.at),
      across,
    })),
    ...(card.picture ? { picture: moved(card.picture) } : {}),
  };
}

/** What is said of where they are, without what is not said, or nothing at all. */
function tidied(sits: { readonly [key in keyof Sits]: Sits[key] | undefined }): Sits | undefined {
  const { across, down } = sits;
  return across || down ? { ...(across ? { across } : {}), ...(down ? { down } : {}) } : undefined;
}
const same = (a: Sits | undefined, b: Sits | undefined) => a?.across === b?.across && a?.down === b?.down;

/**
 * Has all of them be there, but for those that say it themselves. What its pack says anyway is left to that. Whoever says how far
 * down they are means that of every shape, and no height is left.
 */
export function setSits(project: Project, changes: Sits): Project {
  const { sits: was, ...rest } = project;
  const wanted = { ...was, ...changes };
  const sits = tidied({
    across: wanted.across === (project.pack?.across ?? USUAL_ACROSS) ? undefined : wanted.across,
    down: SHAPES.every((shape) => downOf(project.pack, shape) === wanted.down) ? undefined : wanted.down,
  });
  const heights = changes.down ? undefined : was?.heights;
  if (same(sits, was) && heights === was?.heights) return project;
  return sits || heights ? { ...rest, sits: { ...sits, ...(heights ? { heights } : {}) } } : rest;
}
/** Has all of them be at a height in the shape on show, which is none where they would be there without. */
export function setHeight(project: Project, to: number): Project {
  const height = Math.max(0, Math.min(100, Math.round(to))) + 0;
  if (!Number.isFinite(height) || heightOf(project).height === height) return project;
  const { sits: was, ...rest } = project;
  const { heights: had = {}, ...sits } = was ?? {};
  const others = Object.entries(had).filter(([shape]) => shape !== project.frame);
  const bare = { ...rest, sits: { ...sits, heights: Object.fromEntries(others) } };
  const all = heightOf(bare).height === height ? others : [...others, [project.frame, height]];
  if (all.length) return { ...rest, sits: { ...sits, heights: Object.fromEntries(all) as AllSit['heights'] & object } };
  return tidied(sits) ? { ...rest, sits } : rest;
}
/** How many captions say themselves where they are. */
export const apartFrom = ({ media }: Project): number =>
  media.reduce((sum, { captions = [] }) => sum + captions.filter(({ sits }) => sits).length, 0);
/** Has every one of those be where all the others are. */
export function gather(project: Project): Project {
  if (!apartFrom(project)) return project;
  const bare = (caption: Caption): Caption => {
    const { sits, ...rest } = caption;
    return sits ? rest : caption;
  };
  return { ...project, media: project.media.map((one) => (one.captions?.some(({ sits }) => sits) ? { ...one, captions: one.captions.map(bare) } : one)) }; // prettier-ignore
}
/** Has one of them be there whatever is said of all, or with nothing where all the others are. */
export function setCaptionSits(project: Project, which: Which, changes: Sits | undefined): Project {
  const caption = captionOf(project, which);
  if (!caption) return project;
  const { sits: was, ...rest } = caption;
  const sits = changes && tidied({ ...was, ...changes });
  if (same(sits, was)) return project;
  const next: Caption = sits ? { ...rest, sits } : rest;
  return withCaption(project, which, next);
}
