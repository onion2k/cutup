/**
 * Credits: what is typed as `Written by: Ada` is what was done and who did it, side by side where a frame is wide and one
 * over the other where it is not. Here is where each of those goes, by whoever measures the words, with no drawing in it.
 */
import { layOut } from './lines';

export type Kind = 'head' | 'role' | 'name';
export interface Entry {
  readonly kind: Kind;
  readonly text: string;
  /** Of a name that stands beside what it did, though that is said only for the first of several. */
  readonly beside?: true;
}
export interface Piece {
  readonly kind: Kind;
  readonly text: string;
  /** From the left and the top of the list, and how high its line is. */
  readonly x: number;
  readonly top: number;
  readonly high: number;
  readonly wide: number;
}
export interface Listed {
  readonly pieces: readonly Piece[];
  readonly high: number;
  /** That of the names, by which the others go. */
  readonly size: number;
  readonly small: boolean;
}
export interface ListRoom {
  readonly width: number;
  /** All of it is to go in there, or as much as there is where it rolls by. */
  readonly height: number;
  readonly most: number;
  readonly least: number;
}

/** How large each is and how high its line, in sizes of the names. */
export const SIZE: { readonly [kind in Kind]: number } = { head: 1.1, role: 0.62, name: 1 };
const LEADING = 1.3;
/** From this wide on, in pixels, there is room for two beside each other. */
const WIDE = 1200;
/** Between two that stand beside each other, two that follow each other, and two parts of the list. */
const [BESIDE, AFTER, PART] = [0.8, 0.45, 1.3];

/** The parts of a text, which an empty line stands between, or else each of its lines. */
export function partsOf(text: string): string[] {
  const tidy = text.split('\n').map((line) => line.trim()).join('\n').trim(); // prettier-ignore
  const parts = tidy.split(/\n{2,}/);
  return (parts.length > 1 ? parts : tidy.split('\n')).filter(Boolean);
}
/** What each line of one part is. The first is what the part is called, where it is not itself about somebody. */
function entriesOf(part: string): Entry[] {
  const lines = part.split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean); // prettier-ignore
  let beside = false;
  return lines.flatMap((line, i): Entry[] => {
    const [, role, name] = /^([^:]{1,60}):\s+(.+)$/.exec(line) ?? [];
    if (role && name) {
      beside = true;
      return [{ kind: 'role', text: role }, { kind: 'name', text: name, beside }]; // prettier-ignore
    }
    if (!i) return [{ kind: 'head', text: line }];
    return [{ kind: 'name', text: line, ...(beside ? { beside } : {}) }];
  });
}

/** Lays them in a box. `wide` says how wide words are at a size of 1. */
export function listOut(text: string, room: ListRoom, wide: (kind: Kind, text: string) => number): Listed {
  const { width, height, most, least } = room;
  const parts = text.split(/\n\s*\n/).map(entriesOf).filter((part) => part.length); // prettier-ignore
  const two = width >= WIDE && parts.some((part) => part.some(({ beside }) => beside));
  const roomAt = (size: number, { kind, beside }: Entry) =>
    two && (beside || kind === 'role') ? (width - BESIDE * size) / 2 : width;
  /** Whether no word at this size has to be broken. */
  const unbroken = (size: number) =>
    parts.flat().every((one) => one.text.split(' ').every((word) => wide(one.kind, word) * size * SIZE[one.kind] <= roomAt(size, one))); // prettier-ignore
  const at = (size: number): Listed => {
    const pieces: Piece[] = [];
    let y = 0;
    parts.forEach((part, nth) => {
      if (nth) y += PART * size;
      let roleEnds = 0;
      part.forEach((one, i) => {
        const { kind, text, beside } = one;
        const [its, across] = [size * SIZE[kind], roomAt(size, one)];
        const { lines } = layOut(text, { width: across, height: Infinity, most: its, least: its, leading: LEADING }, (words) => wide(kind, words)); // prettier-ignore
        const before = part[i - 1];
        const sideBySide = two && beside && before?.kind === 'role';
        // Close under what was done, and farther from whoever came before.
        if (i && !sideBySide && !(before!.kind === 'role' && kind === 'name'))
          y += (kind === 'name' ? 0 : AFTER) * size;
        const [from, high] = [sideBySide ? y - roleEnds : y, LEADING * (two && kind === 'role' ? size : its)];
        lines.forEach((line, k) => {
          const w = Math.min(across, wide(kind, line) * its);
          const x = !two || across === width ? (width - w) / 2 : kind === 'role' ? across - w : width - across;
          pieces.push({ kind, text: line, x, top: from + k * high, high, wide: w });
        });
        const ends = from + lines.length * high;
        y = Math.max(y, ends);
        roleEnds = kind === 'role' ? lines.length * high : 0;
      });
    });
    return { pieces, high: y, size, small: size < least };
  };
  if (!parts.length) return { pieces: [], high: 0, size: most, small: false };
  for (let size = most; size >= least; size--) {
    if (!unbroken(size)) continue;
    const listed = at(size);
    if (listed.high <= height) return listed;
  }
  for (let size = least; size >= 1; size--) {
    const listed = at(size);
    if (listed.high <= height) return listed;
  }
  return at(height / at(1).high);
}
