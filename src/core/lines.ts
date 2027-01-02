/**
 * How words are laid in a box: where they break into lines, and how large they can be. They are always whole and inside it,
 * whatever they are. It is handed what measures them, so that it runs without a page.
 */
export interface Laid {
  readonly lines: readonly string[];
  readonly size: number;
  /** Whether they had to be smaller than they are meant to be read at. */
  readonly small: boolean;
}
export interface Room {
  readonly width: number;
  readonly height: number;
  /** The size they are at where there is room, and the least they are meant to be, in whole pixels. */
  readonly most: number;
  readonly least: number;
  /** From one line to the next, in sizes. */
  readonly leading: number;
  /** All of it stays in one line, and is smaller where that is too long. */
  readonly single?: boolean;
}

/** By letters as they are seen, so that neither an emoji nor an accent is taken apart. */
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** `wide` says how wide words are at a size of 1. */
export function layOut(text: string, room: Room, wide: (text: string) => number): Laid {
  const { width, height, most, least, leading, single } = room;
  const parts = text.split('\n').map((part) => (single ? [part] : part.split(/\s+/)).filter(Boolean));
  if (!parts.some((part) => part.length)) return { lines: [], size: most, small: false };
  /** The lines at this size, or nothing where a word is too wide and is not to be broken. */
  const linesAt = (size: number, breaks: boolean): string[] | undefined => {
    const fits = (line: string) => wide(line) * size <= width;
    const lines: string[] = [];
    for (const part of parts) {
      let line = '';
      for (const word of part) {
        const longer = line ? `${line} ${word}` : word;
        if (fits(longer)) {
          line = longer;
          continue;
        }
        if (line) lines.push(line);
        line = word;
        if (fits(word)) continue;
        if (!breaks) return undefined;
        line = '';
        for (const { segment } of letters.segment(word)) {
          if (line && !fits(line + segment)) {
            lines.push(line);
            line = '';
          }
          line += segment;
        }
      }
      lines.push(line);
    }
    return lines;
  };
  const goes = (size: number, breaks: boolean) => {
    const lines = linesAt(size, breaks);
    // One letter alone can be wider than the box, however it is broken.
    return lines && lines.length * leading * size <= height && lines.every((line) => wide(line) * size <= width)
      ? lines
      : undefined;
  };
  for (const [from, to, breaks] of [
    [most, least, false],
    [least, 1, true],
  ] as const)
    // prettier-ignore
    for (let size = from; size >= to; size--) {
      const lines = goes(size, breaks);
      if (lines) return { lines, size, small: size < least };
    }
  // So many lines that not even that will do. They are whole and inside it all the same.
  const lines = linesAt(1, true)!;
  const widest = Math.max(...lines.map(wide));
  return { lines, size: Math.min(1, height / (lines.length * leading), width / widest), small: true };
}
