/**
 * Where captions are on the picture: how far across their lines lie, and how far down they are. All of them go by what the
 * project says, or else by its pack, and one can say something else for itself, as where it lies over what is to be seen.
 */
import { captionOf, withCaption, type Which } from './captions';
import { captionCard, cardOf, CARDS, type Box, type Boxes, type Card } from './cards';
import { clearOf } from './clear';
import type { Pack } from './pack';
import { FRAMES, type Across, type Caption, type Down, type FrameId, type Project, type Sits } from './project';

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

/** Where a caption is: as it says itself, or else as the project does, or its pack. */
export const sitsOf = ({ sits, pack, frame }: Project, its?: Sits): Required<Sits> => ({
  across: its?.across ?? sits?.across ?? pack?.across ?? USUAL_ACROSS,
  down: its?.down ?? sits?.down ?? downOf(pack, frame),
});

/** The card of the captions with its lines so. One that is that far down already stays just where its pack has it. */
export function sat(card: Card, { across, down }: Required<Sits>): Card {
  const by = Object.fromEntries(SHAPES.map((shape) => {
    if (downIn(card, shape) === down) return [shape, 0];
    const { top, bottom } = spanOf(card, shape);
    const [high, all] = [bottom - top, FRAMES[shape].height];
    const [, under, , thick] = CARDS.ticker.marks[0].at[shape];
    const usual = CARDS.captions.lines[0].at[shape];
    const to = down === 'top' ? under + thick + GAP : down === 'middle' ? (all - high) / 2 : usual[1] + usual[3] - high;
    return [shape, Math.round(Math.max(0, Math.min(all - high, to)) - top)];
  })) as Record<FrameId, number>; // prettier-ignore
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
      // A line by itself would be over the middle, as its box has room for two.
      ...(down === 'middle' && one.name === 'text' ? { middle: true as const } : {}),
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

/** Has all of them be there, but for those that say it themselves. What its pack says anyway is left to that. */
export function setSits(project: Project, changes: Sits): Project {
  const { sits: was, ...rest } = project;
  const wanted = { ...was, ...changes };
  const sits = tidied({
    across: wanted.across === (project.pack?.across ?? USUAL_ACROSS) ? undefined : wanted.across,
    down: SHAPES.every((shape) => downOf(project.pack, shape) === wanted.down) ? undefined : wanted.down,
  });
  if (same(sits, was)) return project;
  return sits ? { ...rest, sits } : rest;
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
