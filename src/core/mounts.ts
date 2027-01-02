/**
 * What can be put round a recording of a screen, for it not to be a flat picture from edge to edge: a browser window, a phone,
 * or nothing but round corners and a shadow. It looks the same with every pack, and like the window or the phone of no company.
 * Here it is worked out where each part of it is and where that leaves room for the clip, and nowhere else.
 */
import type { Card } from './cards';
import type { Shape } from './figuring';
import type { Pack } from './pack';
import {
  cutShort,
  FRAMES,
  LONGEST_ADDRESS,
  type Box,
  type FrameId,
  type Item,
  type Mount,
  type MountKind,
  type Pane,
  type Panes,
} from './project';

/** An id is kept once given out. */
export const MOUNTS: Readonly<Record<MountKind, string>> = { plain: 'Plain', browser: 'Browser', phone: 'Phone' };
export const isMount = (kind: unknown): kind is MountKind => typeof kind === 'string' && Object.hasOwn(MOUNTS, kind);

/** All the colours there are in them, by the names that what is drawn has for colours. Words are in the font of the device. */
export const NEUTRAL: Pack = {
  /** What is written in, the phone and every shadow, the dots, the window, and the address in it. */
  colours: { paper: '#ffffff', ink: '#17181c', accent: '#b4b9c2', second: '#e4e7ec', subject: '#4b5563' },
  fonts: {},
  always: {},
};
/** What they are drawn on, which is nothing. */
export const BARE: Card = { name: '', marks: [], lines: [], asks: {} };

/** What is left of something typed as an address: one line, and no longer than there is room for. */
export const addressed = (text: string): string => cutShort(text.replace(/\s+/g, ' ').trim(), LONGEST_ADDRESS).trim();

interface Sides {
  readonly width: number;
  readonly height: number;
}
/** How much of the frame it takes up each way at most, before anyone says. */
const LARGE = 0.84;
/** How many times as high as it is wide a phone is, by which its screen is of the form that phones record in. */
const PHONE = 2.085;
/** How high the bar of a window is, which is less in a narrow one. */
const barOf = (wide: number) => Math.min(64, 0.05 * wide);
/** What is longer than this many times its width, or the reverse, has a frame of no more, and is cut off. */
const LONGEST = 4;
const SAME = 1e-6;

/** The form of a file, or the usual one where that is not known. */
const formOf = ({ width, height }: Sides) =>
  width > 0 && height > 0 ? Math.max(1 / LONGEST, Math.min(LONGEST, width / height)) : 16 / 9;
/** In the middle of the frame, and as large as goes in its part of that with all of the file to be seen in it. */
function ownPane(kind: MountKind, file: Sides, shape: FrameId): Pane {
  const { width, height } = FRAMES[shape];
  const [most, high] = [LARGE * width, LARGE * height];
  const form = formOf(file);
  // A bar is as high as is said above, which is the less of two, and so is the width that leaves room for it.
  const room = kind === 'phone' ? high / PHONE : kind === 'plain' ? high * form : Math.max((high - 64) * form, high / (1 / form + 0.05)); // prettier-ignore
  const across = Math.min(most, room);
  const down = kind === 'phone' ? across * PHONE : across / form + (kind === 'browser' ? barOf(across) : 0);
  const [wide, tall] = [across / width, down / height];
  return { x: (1 - wide) / 2, y: (1 - tall) / 2, wide, high: tall };
}
/** Whether a part of the frame is one that was given to a clip with its frame, and that nobody has changed since. */
export const isOwn = ({ x, y, wide, high }: Pane): boolean =>
  Math.abs(2 * x + wide - 1) < SAME && Math.abs(2 * y + high - 1) < SAME && Math.abs(Math.max(wide, high) - LARGE) < SAME; // prettier-ignore
/** Where one is in each shape: where it was put by hand or by a layout, and in all others as it is by itself. */
export const panesWith = (kind: MountKind, fileIn: (shape: FrameId) => Sides, panes?: Panes): Panes =>
  Object.fromEntries((Object.keys(FRAMES) as FrameId[]).map((shape) => [shape, panes && !isOwn(panes[shape]) ? panes[shape] : ownPane(kind, fileIn(shape), shape)])) as unknown as Panes; // prettier-ignore

/** One as it is in a part of the frame. Places are in pixels of the whole frame, and whole ones. */
export interface Mounted extends Mount {
  /** All of it but its shadow. */
  readonly box: Box;
  /** What is left in it for the clip, which is laid in that as if it were all of the frame. */
  readonly pane: Pane;
  /** How round the corners of that are, all of them or only those at the bottom. */
  readonly round: number;
  readonly sharp?: true;
  /** What of the frame lies over the clip and not under it. */
  readonly over?: { readonly box: Box; readonly round: number };
}

/** How far it stays from the edge of the video, in parts of the shorter side of that, for there to be something round it. */
const MARGIN = 0.04;
/** What is smaller than this would be a few dots, and is left out: the bar of a window, and how wide a phone is. */
const [LEAST_BAR, LEAST_PHONE] = [12, 120];
export function mountOn(mount: Mount, { x, y, wide, high }: Pane, { width, height }: Sides): Mounted {
  // A part that goes up to the edge, as those of most layouts do, has it stand back by as much on every side.
  const near = Math.min(x * width, y * height, (1 - x - wide) * width, (1 - y - high) * height);
  const by = Math.max(0, Math.min(MARGIN * Math.min(width, height) - near, Math.min(wide * width, high * height) / 10));
  const [left, top] = [Math.round(x * width + by), Math.round(y * height + by)];
  const [right, bottom] = [Math.round((x + wide) * width - by), Math.round((y + high) * height - by)];
  const box: Box = [left, top, right - left, bottom - top];
  const paned = ([x, y, w, h]: Box): Pane => ({ x: x / width, y: y / height, wide: w / width, high: h / height });
  const round = Math.round(Math.min(20, 0.03 * Math.min(box[2], box[3])));
  if (mount.kind === 'browser') {
    const bar = Math.round(barOf(box[2]));
    if (bar >= LEAST_BAR && box[3] >= 4 * bar)
      return { ...mount, box, pane: paned([left, top + bar, box[2], box[3] - bar]), round, sharp: true };
  }
  if (mount.kind === 'phone') {
    const across = Math.round(Math.min(box[2], box[3] / PHONE));
    const down = Math.min(box[3], Math.round(across * PHONE));
    if (across >= LEAST_PHONE) {
      const [x, y] = [left + Math.round((box[2] - across) / 2), top + Math.round((box[3] - down) / 2)];
      const edge = Math.round(0.035 * across);
      const [w, h] = [Math.round(0.26 * across), Math.round(0.055 * across)];
      const over = { box: [x + Math.round((across - w) / 2), y + edge + Math.round(0.03 * across), w, h] as Box, round: h / 2 }; // prettier-ignore
      const screen: Box = [x + edge, y + edge, across - 2 * edge, down - 2 * edge];
      return {
        kind: mount.kind,
        box: [x, y, across, down],
        pane: paned(screen),
        round: Math.round(0.13 * across) - edge,
        over,
      };
    }
  }
  return { kind: 'plain', box, pane: paned(box), round };
}
/** What there is of the frame for an item itself, without what is round it, where that is not all of it. */
export function roomOf({ panes, mount }: Pick<Item, 'panes' | 'mount'>, shape: FrameId): Pane | undefined {
  const all = panes?.[shape];
  return mount && all ? mountOn(mount, all, FRAMES[shape]).pane : all;
}
/** What its picture is known by, which says all of it. So two that are the same have one, and none is drawn twice. */
export const nameOfMount = ({ kind, says = '', box }: Mounted): string => `mount ${kind} ${box.join(' ')} ${says}`;

/** What is drawn of it, from the back to the front. The clip lies over all of this. */
export function shapesOfMount({ kind, says, box, pane, round, over }: Mounted, frame: Sides): readonly Shape[] {
  const [x, y, w, h] = box;
  const edge = Math.round(pane.x * frame.width) - x;
  const outer = round + edge;
  const shade: Shape = { shade: box, round: outer, soft: Math.min(44, 0.06 * Math.min(w, h)), colour: 'ink', on: 0.4 };
  if (kind === 'plain') return [shade];
  if (kind === 'phone') return [shade, { box, round: outer, colour: 'ink' }, ...(over ? [{ ...over, colour: 'ink' } as const] : [])]; // prettier-ignore
  const bar = Math.round(pane.y * frame.height) - y;
  const dot = 0.2 * bar;
  const address: Box = [x + w * 0.25, y + bar * 0.18, w * 0.5, bar * 0.64];
  return [
    shade,
    // A little less than all of it beneath the clip, or a pale line would be seen round the corners of that.
    { box: [x, y, w, bar + round], round, colour: 'second' },
    { box: [x + 1, y + bar, w - 2, h - bar - 1], round, colour: 'paper' },
    { box: [x + 1, y + bar, w - 2, round], colour: 'paper' },
    ...[1, 2, 3].map((nth): Shape => ({ box: [x + (0.15 + nth * 0.35) * bar, y + (bar - dot) / 2, dot, dot], round: dot / 2, colour: 'accent' })), // prettier-ignore
    { box: address, round: address[3] / 2, colour: 'paper' },
    // In one line, however small that makes it.
    ...(says ? [{ words: says, at: [address[0] + bar / 3, address[1], address[2] - (2 * bar) / 3, address[3]], font: 'body', most: 0.42 * bar, least: 1, colour: 'subject', across: 'centre', single: true } as const] : []), // prettier-ignore
  ];
}
