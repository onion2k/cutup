/**
 * What a card looks like, read as if anyone had written it, as a pack that was sent or an answer that was pasted in has some.
 * What cannot be made sense of is left out and named, and the rest is brought within what a frame can hold. `packing.ts` has
 * what it makes read here too, so that nothing is made that could not be opened again.
 */
import { asked, type Box, type Boxes, type Card, type Line, type Mark } from './cards';
import { listOf, loose, nameOf, textOf } from './loose';
import { COLOURS, FONTS, type Colour, type Font } from './pack';
import { cutShort, FRAMES, type Across, type FrameId } from './project';

/** How many marks a card can have, and how many lines. */
export const MOST_PARTS = 12;
/** How large words can be asked for, in pixels of the whole frame. */
export const SIZES = { least: 12, most: 400 } as const;
/** The least a box can be either way, in pixels, as a rule across a card is thin. */
export const LEAST_BOX = 2;
export const SHAPES = Object.keys(FRAMES) as FrameId[];

const within = (value: number, least: number, most: number) => Math.max(least, Math.min(most, Math.round(value))) + 0;
const known = <T extends string>(all: readonly T[], value: unknown): T | undefined => all.find((one) => one === value);

function boxOf(value: unknown, shape: FrameId): Box | undefined {
  const all = listOf(value);
  if (all.length !== 4 || !all.every(Number.isFinite)) return undefined;
  const [left, top, width, height] = all as [number, number, number, number];
  const { width: wide, height: high } = FRAMES[shape];
  const [x, y] = [within(left, 0, wide - LEAST_BOX), within(top, 0, high - LEAST_BOX)];
  return [x, y, within(width, LEAST_BOX, wide - x), within(height, LEAST_BOX, high - y)];
}
/** Where something goes in each shape, or nothing where any of the four does not say. */
function boxesOf(value: unknown): Boxes | undefined {
  const given = loose(value) ?? {};
  const all = SHAPES.map((shape) => [shape, boxOf(given[shape], shape)] as const);
  return all.every(([, box]) => box) ? (Object.fromEntries(all) as unknown as Boxes) : undefined;
}
const colourOf = (value: unknown): Colour | undefined => known(COLOURS, value);

function markOf(value: unknown): Mark | undefined {
  const { colour, edge, at } = loose(value) ?? {};
  const [its, round, boxes] = [colourOf(colour), colourOf(edge), boxesOf(at)];
  if (!its || !boxes || (edge !== undefined && !round)) return undefined;
  return { colour: its, at: boxes, ...(round ? { edge: round } : {}) };
}
function lineOf(value: unknown): Line | undefined {
  const { name, says, font, most, least, colour, block, at, list, across, middle } = loose(value) ?? {};
  const its = { name: nameOf(name), font: known<Font>(FONTS, font), colour: colourOf(colour), block: colourOf(block), at: boxesOf(at) }; // prettier-ignore
  if (!its.name || !its.font || !its.colour || !its.at || (block !== undefined && !its.block)) return undefined;
  if (!Number.isFinite(most) || (least !== undefined && !Number.isFinite(least))) return undefined;
  const lies = known<Across>(['left', 'centre', 'right'], across);
  const large = within(most as number, SIZES.least, SIZES.most);
  return {
    ...{ name: its.name, font: its.font, colour: its.colour, at: its.at },
    ...{ most: large, least: within((least as number | undefined) ?? SIZES.least, SIZES.least, large) },
    ...(typeof says === 'string' && says.trim() ? { says: cutShort(says) } : {}),
    ...(its.block ? { block: its.block } : {}),
    ...(list === true ? { list } : {}),
    ...(lies ? { across: lies } : {}),
    ...(middle === true ? { middle } : {}),
  };
}

/** The look of one card, or nothing where it is none at all. `called` is what it goes by in what is said of it. */
export function lookFrom(value: unknown, called: string, problems: string[]): Card | undefined {
  const given = loose(value);
  if (!given || !Array.isArray(given.lines) || !Array.isArray(given.marks ?? [])) {
    problems.push(`What the card ${called} looks like could not be read.`);
    return undefined;
  }
  const { name, ground, picture, asks } = given;
  const parts = <T>(of: string, all: unknown, read: (one: unknown) => T | undefined): T[] =>
    listOf(all).flatMap((one, i) => {
      const its = i < MOST_PARTS ? read(one) : undefined;
      if (!its) problems.push(`${of} ${i + 1} of the card ${called} could not be read.`);
      return its ? [its] : [];
    });
  const [marks, lines] = [parts('Mark', given.marks, markOf), parts('Line', given.lines, lineOf)];
  const [behind, framed] = [colourOf(ground), boxesOf(picture)];
  if (ground !== undefined && !behind) problems.push(`The ground of the card ${called} could not be read.`);
  if (picture !== undefined && !framed) problems.push(`The picture of the card ${called} could not be read.`);
  return {
    name: (textOf(name)?.trim() && textOf(name)!.slice(0, 60)) || called,
    ...(behind ? { ground: behind } : {}),
    ...{ marks, lines },
    ...(framed ? { picture: framed } : {}),
    asks: asked(lines, loose(asks) ?? {}),
  };
}
