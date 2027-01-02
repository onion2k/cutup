/**
 * Draws the cards: words, a picture and a ground, each card once and as large as the frame, and again only when what it says
 * or how it looks has changed. From there it is a picture like any other. Fonts are here before any words are drawn, as a
 * browser that has measured with what it uses instead of one goes on doing so.
 */
import {
  type Piece,
  isByPieces,
  pieceAt,
  piecesOf,
  poseOf,
  turnOf,
  wayOf,
  type Arriving,
  type Pose,
} from '../core/appearing';
import { saidBy, type Box, type Boxes, type Card, type Line, type Title } from '../core/cards';
import { writtenIn, type Following } from '../core/following';
import type { Shape } from '../core/figures';
import { ranTo, turnTo, wentTo, type Moved } from '../core/going';
import { layOut } from '../core/lines';
import { listOut, partsOf, SIZE, type Kind } from '../core/listing';
import type { Colour, Font, Pack } from '../core/pack';
import { contrast } from '../core/packing';
import { FRAMES, type By, type FrameId } from '../core/project';
import type { Compositor } from './compositor';

/** A title in sight, or that soon will be, by the name in `sourceOf`. */
export interface CardShown {
  readonly key: string;
  readonly title: Title;
  /** What it looks like, which comes with it, so that the cards are not downloaded twice. */
  readonly card: Card;
  /** How far on its words are, while they come. */
  readonly arriving?: Arriving;
  /** Which of its words is said, where it goes by that. */
  readonly following?: Following;
  /** What is drawn on it now, where it is drawn from its text. */
  readonly shapes?: readonly Shape[];
  /** What it is drawn with in place of the pack of the video, where it is the same with every one. */
  readonly pack?: Pack;
  /** Whether it is not seen yet, and is only to be ready by then. */
  readonly waits?: true;
}
/** A file that cards are drawn from: one that is new, or neither of the two where it is not wanted any more. */
export interface CardFile {
  readonly media: string;
  readonly font?: Blob;
  readonly picture?: ImageBitmap;
}
export interface Cards {
  take(file: CardFile): Promise<void>;
  /** Has these with the compositor, and no others. It gives those whose words are smaller than they are meant to be read at. */
  show(all: readonly CardShown[], pack: Pack, shape: FrameId, to: Compositor): readonly string[];
  /** The compositor has nothing any more. */
  forget(): void;
}

/** A card that is ready to be drawn. */
export interface Laid {
  /** Whether its words are smaller than they are meant to be read at. */
  readonly small: boolean;
  /** The card as a picture, or nothing where it has nothing to say and nothing behind it. */
  draw(arriving?: Arriving, following?: Following, shapes?: readonly Shape[]): ImageBitmap | undefined;
}
/** The words of one line of a card, as they are laid in its box. */
interface Run {
  /** Whether it is all that the card itself says, just as that was typed. */
  readonly main?: true;
  /** Has what is drawn next be in its font. */
  readonly ready: () => void;
  readonly right: boolean;
  /** How high each line is, and how wide it can be. */
  readonly high: number;
  readonly room: number;
  readonly colour: string;
  readonly block?: { readonly colour: string; readonly at: readonly [number, number, number, number] };
  /** `x` is where it begins, which is its right edge where it is read from there, and `y` what its letters stand on. */
  readonly lines: readonly { readonly text: string; readonly wide: number; readonly x: number; readonly top: number; readonly y: number }[]; // prettier-ignore
  /** What comes by itself in each of those, and how far into it, once that is wanted. */
  pieces?: { readonly by: string; readonly all: readonly (readonly { readonly text: string; readonly from: number; readonly wide: number }[])[] }; // prettier-ignore
}

/** All the words of a card, and by themselves the parts of what it says that take turns. */
interface Arranged {
  readonly runs: readonly Run[];
  readonly parts: readonly (readonly Run[])[];
  readonly small: boolean;
}

/** Draws one card at a time from the files it was given. The pack editor has one of its own, on the page. */
export interface Drawer {
  take(file: CardFile): Promise<void>;
  /** It goes by the files there are as it is laid. */
  lay(shown: CardShown, pack: Pack, shape: FrameId): Laid;
  has(media: string): boolean;
}

/** What is used where there is no font, how heavy each is, how far apart its letters are and its lines, in sizes. */
const HOW: Readonly<Record<Font | 'code', { readonly else: string; readonly weight: number; readonly apart: number; readonly leading: number }>> = {
  heading: { else: 'system-ui, sans-serif', weight: 900, apart: -0.025, leading: 1.05 },
  body: { else: 'system-ui, sans-serif', weight: 400, apart: 0, leading: 1.3 },
  label: { else: 'ui-monospace, monospace', weight: 500, apart: 0.02, leading: 1.3 },
  code: { else: 'ui-monospace, monospace', weight: 500, apart: 0, leading: 1.3 },
}; // prettier-ignore
/** The size words are measured at. Their widths go by it, as nothing is rounded to whole pixels. */
const MEASURED = 100;
/** Round words on a block of their own, in pixels. */
const PAD = 20;
/** How much less each of the blurs that letters can have is than the one before. */
const SOFTER = 0.6;
const EDGE = 6;
/** Whether what is read from right to left comes first in it. */
const FROM_RIGHT = /^[^\p{L}]*[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}]/u;

/** `fonts` is where fonts are for all of a page, or of a worker. `as` is before the names of those that are put there. */
export function createDrawer(fonts: FontFaceSet, as = 'card'): Drawer {
  const faces = new Map<string, FontFace>();
  const pictures = new Map<string, ImageBitmap>();

  /** Lays all of a card, so that it can be drawn as often as its words are on their way without being measured again. */
  function lay({ title, card, shapes: first }: CardShown, pack: Pack, shape: FrameId): Laid {
    const { width, height } = FRAMES[shape];
    const said = card.lines.flatMap((line) => {
      const text = saidBy(line, title, pack);
      return text ? [{ ...line, text }] : [];
    });
    if (!card.ground && !said.length && !first) return { small: false, draw: () => undefined };
    const canvas = new OffscreenCanvas(width, height);
    /** What all is drawn with, which for letters that are blurred together is that of a canvas of their own. */
    let context = canvas.getContext('2d')!;
    const { colours } = pack;
    const ground = () => {
      if (!card.ground) return;
      context.fillStyle = colours[card.ground];
      context.fillRect(0, 0, width, height);
    };
    /** What lies on the ground, under the words. */
    const marks = () => {
      for (const { at, colour, edge } of card.marks) {
        const [x, y, w, h] = at[shape];
        context.fillStyle = colours[edge ?? colour];
        context.fillRect(x, y, w, h);
        context.fillStyle = colours[colour];
        if (edge) context.fillRect(x + EDGE, y + EDGE, w - 2 * EDGE, h - 2 * EDGE);
      }
      const picture = title.picture === undefined ? undefined : pictures.get(title.picture);
      // On one that is drawn from its text it lies where that has it.
      if (!picture || !card.picture || card.figure) return;
      // Whole, and standing on the floor of its box.
      const [x, y, w, h] = card.picture[shape];
      const scale = Math.min(w / picture.width, h / picture.height);
      const [wide, high] = [picture.width * scale, picture.height * scale];
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, x + (w - wide) / 2, y + h - high, wide, high);
    };
    /** What is drawn on it from its text, which is between the two. */
    let shapes = first;
    /** All that is under the words. */
    const under = () => {
      ground();
      marks();
      if (shapes) figure(shapes);
    };
    const setAt = (font: Font | 'code', size: number) => {
      const { else: other, weight, apart } = HOW[font];
      const mine = font === 'code' ? undefined : pack.fonts[font];
      context.font = `${weight} ${size}px ${mine !== undefined && faces.has(mine) ? `${as}-${mine}, ` : ''}${other}`;
      context.letterSpacing = `${apart * size}px`;
      context.textRendering = 'geometricPrecision';
    };
    const known = new Map<string, number>();
    /** How wide words are at a size of 1. */
    const wideIn = (font: Font | 'code', text: string) => {
      const name = `${font} ${text}`;
      let its = known.get(name);
      if (its === undefined) {
        setAt(font, MEASURED);
        known.set(name, (its = context.measureText(text).width / MEASURED));
      }
      return its;
    };
    const readyAt = (font: Font | 'code', size: number, right: boolean) => () => {
      setAt(font, size);
      context.direction = right ? 'rtl' : 'ltr';
      context.textAlign = right ? 'right' : 'left';
    };
    /** What the letters of a line stand on that is this high: each in its middle, whatever its font makes of how high that is. */
    const standsIn = (high: number) => {
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText('x');
      return (high + up - down) / 2;
    };
    interface Words extends Omit<Line, 'font'> {
      readonly font: Font | 'code';
      readonly text: string;
      readonly single?: true;
    }
    /** The words of a line, and how large they came out. */
    const laidIn = (
      { name, says, text, font, most, least, colour, block, at, across: lies, middle, single }: Words,
      by = most,
    ): { readonly runs: readonly Run[]; readonly size: number; readonly small: boolean } => {
      const [x, y, w, h] = at[shape];
      const { leading } = HOW[font];
      const pad = block ? PAD : 0;
      const room = { width: w - 2 * pad, height: h - pad, most: by, least: Math.min(by, least), leading, single };
      const laid = layOut(text, room, (words) => wideIn(font, words));
      const right = FROM_RIGHT.test(text);
      const ready = readyAt(font, laid.size, right);
      ready();
      const high = leading * laid.size;
      const widths = laid.lines.map((one) => context.measureText(one).width);
      const across = Math.min(room.width, Math.max(...widths)) + 2 * pad;
      const stands = standsIn(high);
      const all = laid.lines.length * high + pad;
      const begins = middle ? y + Math.max(0, (h - all) / 2) : y;
      const side = lies ?? (right ? 'right' : 'left');
      /** From the left of its box to something this wide in it. */
      const from = (wide: number) => (side === 'left' ? 0 : side === 'right' ? w - wide : (w - wide) / 2);
      const run: Run = {
        ...{ ready, right, high, room: room.width, colour: colours[colour] },
        ...(name === 'text' && says === undefined ? { main: true } : {}),
        ...(block ? { block: { colour: colours[block], at: [x + from(across), begins, across, all] as const } } : {}), // prettier-ignore
        lines: laid.lines.map((text, i) => {
          const top = begins + pad / 2 + i * high;
          const wide = Math.min(widths[i]!, room.width);
          const left = x + from(wide + 2 * pad) + pad;
          return { text, wide: widths[i]!, x: right ? left + wide : left, top, y: top + stands };
        }),
      };
      return { runs: [run], size: laid.size, small: laid.small };
    };
    /** The same of credits, which go on below their box where they roll by. */
    const listed = (
      { text, font, most, least, colour, at }: Words,
      rolls: boolean,
      by = most,
    ): ReturnType<typeof laidIn> => {
      const [x, y, w, h] = at[shape];
      const fonts: Readonly<Record<Kind, Font | 'code'>> = { head: 'heading', role: 'label', name: font };
      const said = (kind: Kind, words: string) => (kind === 'role' ? words.toUpperCase() : words);
      const room = { width: w, height: rolls ? Infinity : h, most: by, least: Math.min(by, least) };
      const { pieces, high, size, small } = listOut(text, room, (kind, words) =>
        wideIn(fonts[kind], said(kind, words)),
      );
      const down = rolls ? y : y + (h - high) / 2;
      const runs = (['head', 'role', 'name'] as const).flatMap((kind) =>
        [false, true].flatMap((right): Run[] => {
          const its = pieces.filter((one) => one.kind === kind && FROM_RIGHT.test(one.text) === right);
          if (!its.length) return [];
          const ready = readyAt(fonts[kind], size * SIZE[kind], right);
          ready();
          const { high } = its[0]!;
          const stands = standsIn(high);
          const lines = its.map(({ text, x: from, top, wide }) => ({ text: said(kind, text), wide, x: x + from + (right ? wide : 0), top: down + top, y: down + top + stands })); // prettier-ignore
          return [
            {
              ready,
              right,
              high,
              room: Math.max(...lines.map(({ wide }) => wide)) + 1,
              colour: colours[colour],
              lines,
            },
          ];
        }),
      );
      return { runs, size, small };
    };
    /** All of the words as one way of moving has them: of those that take turns, each part by itself. */
    const arranged = (id: string | undefined): Arranged => {
      const [rolls, takes] = [id === 'roll', id === 'turns'];
      const lay = (line: Words, by?: number) => (line.list ? listed(line, rolls, by) : laidIn(line, by));
      let small = false;
      const [runs, parts]: [Run[], Run[][]] = [[], []];
      for (const line of said) {
        if (takes && line.name === 'text') {
          // As large as the largest of them can be, all of them.
          const all = partsOf(line.text).map((text) => ({ ...line, text }));
          const size = Math.min(...all.map((one) => lay(one).size));
          parts.push(...all.map((one) => [...lay(one, size).runs]));
          small ||= size < line.least;
          continue;
        }
        const its = lay(line);
        runs.push(...its.runs);
        small ||= its.small;
      }
      return { runs, parts, small };
    };
    const ways = new Map<string, Arranged>();
    const arrangedBy = (id: string | undefined): Arranged => {
      const name = id === 'roll' || id === 'turns' ? id : '';
      const its = ways.get(name) ?? arranged(name);
      ways.set(name, its);
      return its;
    };

    /** Words as they are for good. */
    const whole = ({ ready, lines, room, colour, block }: Run) => {
      ready();
      if (block) {
        context.fillStyle = block.colour;
        context.fillRect(...block.at);
      }
      context.fillStyle = colour;
      // A system's own font can have wider letters when small than when measured, as Apple's has, so no line goes past its room.
      for (const { text, x, y } of lines) context.fillText(text, x, y, room);
    };
    /** What can be read on a colour, of the two that are for words. */
    const readOn = (on: Colour): Colour =>
      contrast(colours.paper, colours[on]) > contrast(colours.ink, colours[on]) ? 'paper' : 'ink';
    /** The words on a figure, each as it is laid, and those that go together all of one size. */
    const wordsOn = (all: readonly Shape[]) => {
      const its = all.flatMap((one) => {
        if (!('words' in one) || !one.words) return [];
        const { words: text, at, over, top, across } = one;
        const colour = one.colour ?? readOn(over ?? 'paper');
        const line: Words = { ...one, name: 'figure', text, colour, at: { [shape]: at } as Boxes, ...(top ? {} : { middle: true }), ...(across ? { across } : {}) }; // prettier-ignore
        return [{ one, line, laid: laidIn(line) }];
      });
      const sizes = new Map<string, number>();
      for (const { one, laid } of its) if (one.like) sizes.set(one.like, Math.min(laid.size, sizes.get(one.like) ?? Infinity)); // prettier-ignore
      return its.map(({ one, line, laid }) => {
        const size = sizes.get(one.like ?? '') ?? laid.size;
        return { one, runs: size < laid.size ? laidIn(line, size).runs : laid.runs, small: size < one.least };
      });
    };
    /** Outlines as they were read, as reading one of thousands of points takes longer than drawing it. */
    const outlines = new Map<string, Path2D>();
    const outlineOf = (path: string) => {
      const its = outlines.get(path) ?? new Path2D(path);
      outlines.set(path, its);
      return its;
    };
    const figure = (all: readonly Shape[]) => {
      for (const one of all) {
        if ('words' in one) continue;
        context.globalAlpha = one.on ?? 1;
        context.fillStyle = context.strokeStyle = colours[one.colour ?? 'ink'];
        context.beginPath();
        if ('shade' in one) {
          const [x, y, w, h] = one.shade;
          context.save();
          // A dot less than the box, or there would be a line between the two.
          context.rect(0, 0, width, height);
          context.roundRect(x + 1, y + 1, w - 2, h - 2, one.round);
          context.clip('evenodd');
          context.shadowColor = context.fillStyle;
          context.shadowBlur = one.soft;
          // What casts it is out of sight.
          [context.shadowOffsetX, context.shadowOffsetY] = [2 * width, one.soft / 4];
          context.beginPath();
          context.roundRect(x - 2 * width, y, w, h, one.round);
          context.fill();
          context.restore();
          continue;
        }
        if ('box' in one) {
          context.roundRect(...one.box, one.round ?? 0);
          context.fill();
          continue;
        }
        if ('strokes' in one) {
          context.save();
          context.rect(...one.inside);
          context.clip();
          context.beginPath();
          for (const [first, ...rest] of one.strokes) {
            context.moveTo(...first!);
            for (const at of rest) context.lineTo(...at);
          }
          [context.lineJoin, context.lineCap, context.lineWidth] = ['round', 'round', one.wide];
          context.stroke();
          context.restore();
          continue;
        }
        if ('picture' in one) {
          const picture = title.picture === undefined ? undefined : pictures.get(title.picture);
          context.imageSmoothingQuality = 'high';
          if (picture) context.drawImage(picture, ...one.picture);
          continue;
        }
        if ('path' in one) {
          const [x, y, across, down] = one.by;
          const moved = new Path2D();
          // It is made larger and not what draws it, or its line would be too, and by more one way than the other.
          moved.addPath(outlineOf(one.path), new DOMMatrix([across, 0, 0, down, x, y]));
          context.save();
          context.roundRect(...one.inside, one.round ?? 0);
          context.clip();
          context.lineJoin = 'round';
          context.lineWidth = one.wide ?? 0;
          if (one.wide) context.stroke(moved);
          else context.fill(moved);
          context.restore();
          continue;
        }
        context.lineWidth = one.wide;
        [context.lineJoin, context.lineCap] = ['round', 'line' in one ? 'round' : 'butt'];
        if ('line' in one) for (const at of one.line) context.lineTo(...at);
        else
          context.arc(
            ...one.ring,
            (2 * (one.from ?? 0) - 0.5) * Math.PI,
            (2 * ((one.from ?? 0) + one.part) - 0.5) * Math.PI,
          );
        context.stroke();
      }
      for (const { one, runs } of wordsOn(all)) {
        context.globalAlpha = one.on ?? 1;
        let left = one.letters ?? Infinity;
        for (const run of runs) {
          const lines = run.lines.map((line) => {
            const text = line.text.slice(0, left);
            left = Math.max(0, left - line.text.length - 1);
            return { ...line, text };
          });
          whole({ ...run, lines });
        }
      }
      context.globalAlpha = 1;
    };
    /** What is drawn, as it lies on its way about a middle. */
    const posed = (
      { along, down, size, opacity, far, turn, shown, wide, tall, blur, ends }: Pose,
      { high, right }: Run,
      /** The middle of it, and half of how wide and how high it is. */
      [x, y, w, h]: readonly [number, number, number, number],
      draw: () => void,
    ) => {
      context.save();
      context.globalAlpha = opacity;
      context.translate(x + (right ? -along : along) * high + far * width, y + down * high);
      context.rotate(turn * 2 * Math.PI);
      context.scale(size * wide, size * tall);
      context.translate(-x, -y);
      // A browser that has none of this shows it sharp.
      if (blur > 0) context.filter = `blur(${(blur * high).toFixed(2)}px)`;
      if (shown < 1) {
        // A little more than it takes up, as letters lean over the edge of it.
        context.beginPath();
        context.rect(
          right !== !!ends ? x + w - 2 * w * shown : x - w - high,
          y - h - high,
          2 * w * shown + high,
          2 * (h + high),
        );
        context.clip();
      }
      draw();
      context.restore();
    };
    /** What of each line comes by itself. The font is ready. */
    const apartBy = (run: Run, by: By) => {
      if (run.pieces?.by !== by) {
        const all = run.lines.map((line) =>
          piecesOf(line.text, by).map(({ text, before }) => {
            const [ends, wide] = [context.measureText(before + text).width, context.measureText(text).width];
            return { text, from: ends - wide, wide };
          }),
        );
        run.pieces = { by, all };
      }
      return run.pieces.all;
    };
    /** Pieces that are as blurred as each other, blurred as one, as a blur for each letter takes many times as long. */
    const softly = (
      run: Run,
      way: string,
      blur: number,
      all: readonly (readonly [Piece, Parameters<typeof piece>[3]])[],
    ) => {
      const { high, right, colour } = run;
      const lefts = all.map(([, { begins, wide }]) => begins - (right ? wide : 0));
      const tops = all.map(([, { top }]) => top);
      const [x, y] = [Math.min(...lefts) - high, Math.min(...tops) - high].map(Math.floor) as [number, number];
      const w = Math.ceil(Math.max(...all.map(([, { wide }], i) => lefts[i]! + wide)) + high) - x;
      const h = Math.ceil(Math.max(...tops) + 2 * high) - y;
      const main = context;
      aside ??= new OffscreenCanvas(width, height).getContext('2d')!;
      context = aside;
      context.clearRect(0, 0, width, height);
      run.ready();
      context.fillStyle = colour;
      for (const [its, at] of all) piece(run, way, its, at);
      context = main;
      context.save();
      context.filter = `blur(${blur.toFixed(2)}px)`;
      context.drawImage(aside.canvas, x, y, w, h, x, y, w, h);
      context.restore();
    };
    let aside: OffscreenCanvasRenderingContext2D | undefined;
    /** The bar of colour that words come out of, over as much of their line as letters take up. */
    const barred = (run: Run, { bar }: Pose, [x, y, w, h]: readonly [number, number, number, number]) => {
      if (!bar || bar[1] <= bar[0]) return;
      const [from, to] = run.right ? [1 - bar[1], 1 - bar[0]] : bar;
      context.fillStyle = lit(run);
      context.fillRect(x - w + 2 * w * from, y - 0.9 * h, 2 * w * (to - from), 1.8 * h);
      context.fillStyle = run.colour;
    };
    /** A piece on its way. */
    const piece = (
      run: Run,
      way: string,
      { pose, turn, nth }: Piece,
      {
        text,
        begins,
        wide,
        top,
        y,
      }: {
        readonly text: string;
        readonly begins: number;
        readonly wide: number;
        readonly top: number;
        readonly y: number;
      },
    ) => {
      const { high, right } = run;
      context.save();
      if (wayOf(way)?.behind) {
        // Its own line, and a little more for what hangs below it. To the sides nothing is cut off.
        context.beginPath();
        context.rect(0, top - 0.1 * high, width, 1.25 * high);
        context.clip();
      }
      const about = [begins + (right ? -wide : wide) / 2, top + high / 2, wide / 2, high / 2] as const;
      const says = turn < 1 ? (wayOf(way)?.says?.(text, turn, nth) ?? text) : text;
      posed(pose, run, about, () => context.fillText(says, begins, y, wide));
      context.restore();
      barred(run, pose, about);
    };
    /** Words on their way. Each piece is at just the place that it has in its line, so that nothing jumps as they come to rest. */
    const partly = (run: Run, arriving: Arriving) => {
      const { ready, lines, room, right, colour, block } = run;
      const { id, by } = arriving;
      const way = wayOf(id);
      ready();
      const apart = apartBy(run, by);
      const many = by === 'all' ? 1 : apart.reduce((sum, { length }) => sum + length, 0);
      // The last of them to leave has what is behind them go with it.
      const first = turnOf(arriving, 0, many);
      const one = by === 'all' ? pieceAt(arriving, 0, 1) : undefined;
      const all = one?.pose;
      const { left, right: ends, top, bottom } = extent([run], []);
      const middle = [(left + ends) / 2, (top + bottom) / 2, (ends - left) / 2, (bottom - top) / 2] as const;
      if (block && first !== undefined) {
        // It comes with all of the words, or fades in under the first of them.
        const pose = all && !way?.behind ? all : { ...poseOf(id, 1), opacity: way?.sudden || way?.keeps ? 1 : first };
        context.fillStyle = block.colour;
        posed(pose, run, middle, () => context.fillRect(...block.at));
      }
      context.fillStyle = colour;
      const soft = new Map<number, (readonly [Piece, Parameters<typeof piece>[3]])[]>();
      let nth = 0;
      lines.forEach(({ text, x, y, top, wide }, i) => {
        /** By how much a line that is wider than its room is pressed together. */
        const pressed = Math.min(1, room / wide);
        const pieces = all ? [{ text, from: 0, wide }] : apart[i]!;
        for (const { text, from, wide } of pieces) {
          const its = one ?? (by === 'all' ? undefined : pieceAt(arriving, nth++, many));
          if (!its) continue;
          const begins = x + (right ? -from : from) * pressed;
          if (all && !way?.behind)
            posed(all, run, middle, () => context.fillText(its.turn < 1 ? (way?.says?.(text, its.turn, i) ?? text) : text, begins, y, wide * pressed)); // prettier-ignore
          else {
            const at = { text, begins, wide: wide * pressed, top, y };
            const blur = its.pose.blur * run.high;
            // One of less than half a dot is as good as sharp.
            if (blur < 0.5) piece(run, id, { ...its, pose: { ...its.pose, blur: 0 } }, at);
            else {
              // To the nearest of a few, as no eye can tell. They are the same few dots for all words, as the first blur of each size is slow.
              const step = SOFTER ** Math.round(Math.log(blur) / Math.log(SOFTER));
              const all = soft.get(step) ?? [];
              soft.set(step, [...all, [{ ...its, pose: { ...its.pose, blur: 0 } }, at]]);
            }
          }
        }
      });
      for (const [blur, all] of soft) softly(run, id, blur, all);
      if (all && !way?.behind) barred(run, all, middle);
    };

    /** A word that is come to by what is said, and by no others. */
    const still = (way: string, turn: number): Piece => ({ pose: poseOf(way, turn), turn, nth: 0 });
    /** How bright a word is to be by itself on what is behind it, as different from the others as the pack allows. */
    const lit = (run: Run) => {
      const others = [colours.accent, colours.subject, colours.second, colours.paper].filter(
        (one) => one !== run.colour,
      );
      const on = run.block?.colour;
      if (!on) return others[0] ?? run.colour;
      return [4.5, 3].flatMap((least) => others.filter((one) => contrast(one, on) >= least))[0] ?? run.colour;
    };
    /** What can be read on the colour of the words themselves: what is behind them, or else the ground of the pack. */
    const onWords = ({ colour, block }: Run) =>
      block?.colour ?? (contrast(colours.paper, colour) > contrast(colours.ink, colour) ? colours.paper : colours.ink);

    /** The words of a caption as they are said: those that have come, or all of them with the one that is said marked. */
    const spoken = (run: Run, { style, word, way = '', turns = [] }: Following) => {
      const { ready, lines, room, high, right, colour, block } = run;
      if (style !== 'arrive' && word < 0) return whole(run);
      ready();
      // A piece is known by how many letters come before it, however the words were laid.
      const ends: number[] = [];
      for (const one of writtenIn(title.text)) ends.push((ends.at(-1) ?? 0) + one.length);
      const wordAt = (letter: number) =>
        Math.max(
          0,
          ends.findIndex((end) => end > letter),
        );
      let letter = 0;
      const pieces = apartBy(run, 'word').flatMap((all, i) => {
        const { x, y, top, wide: whole } = lines[i]!;
        const pressed = Math.min(1, room / whole);
        return all.map(({ text, from, wide }) => {
          const first = wordAt(letter);
          letter += text.replace(/\s/g, '').length;
          return { text, i, begins: x + (right ? -from : from) * pressed, wide: wide * pressed, top, y, first, last: wordAt(letter - 1) }; // prettier-ignore
        });
      });
      if (style === 'arrive') {
        const there = pieces.filter(({ first }) => first <= word);
        if (!there.length) return;
        const turnAt = (nth: number) => turns[nth - (word + 1 - turns.length)] ?? 1;
        if (block) {
          // What is behind them grows with them to either side, and has all of its lines but those that are still to come.
          const reach = (all: typeof there) => {
            const lefts = all.map(({ begins, wide }) => (right ? begins - wide : begins));
            return [Math.min(...lefts), Math.max(...all.map(({ wide }, i) => lefts[i]! + wide))] as const;
          };
          const now = reach(there);
          const before = there.filter(({ first }) => first < word);
          // The first of all grows from the side that it is read from.
          const was = before.length ? reach(before) : right ? ([now[1], now[1]] as const) : ([now[0], now[0]] as const);
          const part = 1 - (1 - turnAt(word)) ** 3;
          const [from, to] = [0, 1].map((k) => was[k]! + (now[k]! - was[k]!) * part) as [number, number];
          context.fillStyle = block.colour;
          context.fillRect(from - PAD, block.at[1], to - from + 2 * PAD, (there.at(-1)!.i + 1) * high + PAD);
        }
        context.fillStyle = colour;
        for (const one of there) piece(run, way, still(way, turnAt(one.first)), one);
        return;
      }
      if (block) {
        context.fillStyle = block.colour;
        context.fillRect(...block.at);
      }
      for (const { text, begins, wide, top, y, first, last } of pieces) {
        const is = first <= word && word <= last;
        const left = right ? begins - wide : begins;
        if (is) {
          const over = 0.12 * high;
          context.fillStyle = style === 'box' ? colour : lit(run);
          if (style === 'box') context.fillRect(left - over, top + 0.06 * high, wide + 2 * over, 0.88 * high);
          else context.fillRect(left, top + 0.88 * high, wide, 0.07 * high);
          if (style === 'box') context.fillStyle = onWords(run);
        } else context.fillStyle = colour;
        context.fillText(text, begins, y, wide);
      }
    };
    /** One word by itself, where all of them would be, half way between the top and the bottom of that, and larger. */
    const alone = (
      { text, font, most, colour, block, at, across = 'centre' }: Words,
      { word, way = '', turns = [] }: Following,
    ) => {
      const says = writtenIn(text)[word];
      if (!says) return;
      const [x, y, w, h] = at[shape];
      const { leading } = HOW[font];
      const room = w - 2 * PAD;
      const size = Math.min(1.8 * most, (h - PAD) / leading, room / wideIn(font, says));
      const right = FROM_RIGHT.test(says);
      const ready = readyAt(font, size, right);
      ready();
      const [high, wide] = [leading * size, Math.min(room, wideIn(font, says) * size)];
      const aside = across === 'left' ? PAD : across === 'right' ? w - wide - PAD : (w - wide) / 2;
      const [left, top] = [x + aside, y + (h - high) / 2];
      const run: Run = { ready, right, high, room, colour: colours[colour], lines: [] };
      const turn = turns.at(-1) ?? 1;
      if (block) {
        context.fillStyle = colours[block];
        const pose = {
          ...poseOf(way, 1),
          size: wayOf(way)?.behind ? 1 : Math.max(0.8, Math.min(1, poseOf(way, turn).size)),
        };
        posed(pose, run, [left + wide / 2, y + h / 2, wide / 2, high / 2], () => context.fillRect(left - PAD, top - PAD / 2, wide + 2 * PAD, high + PAD)); // prettier-ignore
      }
      context.fillStyle = colours[colour];
      piece(run, way, still(way, turn), {
        text: says,
        begins: right ? left + wide : left,
        wide,
        top,
        y: top + standsIn(high),
      });
    };

    /** A line that runs along: all that the card itself says, in one, as large as it is meant to be. */
    const runAlong = ({ text, font, most, colour, block, at }: Words, arriving: Arriving) => {
      const [x, y, w, h] = at[shape];
      // Over a video it stays in its box, and otherwise it goes from one side of the frame to the other.
      const [left, room] = card.ground ? [0, width] : [x, w];
      const { leading } = HOW[font];
      const size = Math.min(most, h / leading);
      const one = text.trim().replace(/\s*\n\s*/g, '   ');
      const right = FROM_RIGHT.test(one);
      const wide = wideIn(font, one) * size;
      readyAt(font, size, right)();
      const [high, ran] = [leading * size, ranTo(arriving, wide, room)];
      const top = y + (h - high) / 2;
      context.save();
      context.beginPath();
      context.rect(left, 0, room, height);
      context.clip();
      if (block) {
        context.fillStyle = colours[block];
        context.fillRect(left, top - PAD / 2, room, high + PAD);
      }
      context.fillStyle = colours[colour];
      context.fillText(one, right ? left + room - ran : left + ran, top + standsIn(high));
      context.restore();
    };
    /** From the left, the top, the right and the bottom, all that these words and what goes with them take up. */
    const extent = (runs: readonly Run[], more: readonly Box[]): Moved => {
      const boxes = [
        ...more,
        ...runs.flatMap(({ lines, right, high, room, block }) => [
          ...(block ? [block.at] : []),
          ...lines.map(({ x, top, wide }) => [right ? x - Math.min(wide, room) : x, top, Math.min(wide, room), high] as const), // prettier-ignore
        ]),
      ];
      return {
        left: Math.min(width, ...boxes.map(([x]) => x)),
        top: Math.min(height, ...boxes.map(([, y]) => y)),
        right: Math.max(0, ...boxes.map(([x, , w]) => x + w)),
        bottom: Math.max(0, ...boxes.map(([, y, , h]) => y + h)),
      };
    };
    const onCard = [
      ...card.marks.map(({ at }) => at[shape]),
      ...(card.picture && title.picture !== undefined ? [card.picture[shape]] : []),
    ];

    const sheets = new Map<string, OffscreenCanvas>();
    /** What is the same for each frame, and so drawn once. It is drawn on the card itself, which has to be empty. */
    const sheet = (name: string, draw: () => void) => {
      const had = sheets.get(name);
      if (had) return had;
      const made = new OffscreenCanvas(width, height);
      draw();
      made.getContext('2d')!.drawImage(canvas, 0, 0);
      context.clearRect(0, 0, width, height);
      sheets.set(name, made);
      return made;
    };
    /** All of a card that moves for as long as it is there. */
    const going = (arriving: Arriving) => {
      const { runs, parts } = arrangedBy(arriving.id);
      const frame = { width, height };
      switch (arriving.id) {
        case 'roll': {
          const { y } = wentTo(arriving, extent(runs, onCard), frame);
          ground();
          context.save();
          context.translate(0, y);
          marks();
          for (const run of runs) whole({ ...run, lines: run.lines.filter(({ top }) => top + y < height && top + 2 * run.high + y > 0) }); // prettier-ignore
          context.restore();
          return;
        }
        case 'ticker': {
          const runs = said.find(({ name }) => name === 'text') ?? said[0];
          context.drawImage(sheet('under', under), 0, 0);
          for (const line of said) if (line !== runs) laidIn(line).runs.forEach(whole);
          if (runs) runAlong(runs, arriving);
          return;
        }
        case 'turns': {
          const { nth, opacity } = turnTo(arriving, parts.length);
          context.drawImage(sheet('under', under), 0, 0);
          runs.forEach(whole);
          context.globalAlpha = opacity;
          parts[nth]?.forEach(whole);
          context.globalAlpha = 1;
          return;
        }
        default: {
          // With nothing behind it what the words lie on goes along. As one picture it moves by less than a dot at a time.
          const moved = extent(runs, card.ground ? [] : onCard);
          const front = sheet('front', () => {
            if (!card.ground) marks();
            runs.forEach(whole);
          });
          if (card.ground) context.drawImage(sheet('under', under), 0, 0);
          const { x, y, size } = wentTo(arriving, moved, frame);
          const [across, down] = [(moved.left + moved.right) / 2, (moved.top + moved.bottom) / 2];
          context.save();
          context.imageSmoothingQuality = 'high';
          context.translate(across + x, down + y);
          context.scale(size, size);
          context.drawImage(front, -across, -down);
          context.restore();
        }
      }
    };

    return {
      // A line that runs along is as large as it is meant to be, however much it says.
      small: title.appears?.id !== 'ticker' && (arrangedBy(title.appears?.id).small || (!!first && wordsOn(first).some(({ small }) => small))), // prettier-ignore
      draw(arriving, following, now = first) {
        shapes = now;
        context.clearRect(0, 0, width, height);
        const main = said.find(({ name, says, list }) => name === 'text' && says === undefined && !list);
        if (following && main) {
          context.drawImage(sheet('under', under), 0, 0);
          for (const run of arrangedBy(undefined).runs) {
            if (!run.main) whole(run);
            else if (following.style === 'single') alone(main, following);
            else spoken(run, following);
          }
        } else if (arriving && !isByPieces(arriving.id)) going(arriving);
        else if (arriving) {
          // What lies over a video goes with the last of its words, or an empty strip would be left there.
          const { leaves, into, lasts } = arriving;
          if (leaves && !card.ground) context.globalAlpha = Math.min(1, (into + 1) / (0.35 * lasts));
          context.drawImage(sheet('under', under), 0, 0);
          context.globalAlpha = 1;
          for (const run of arrangedBy(undefined).runs) partly(run, arriving);
        } else {
          under();
          arrangedBy(undefined).runs.forEach(whole);
        }
        return canvas.transferToImageBitmap();
      },
    };
  }

  return {
    async take({ media, font, picture }) {
      const [face, was] = [faces.get(media), pictures.get(media)];
      if (face) fonts.delete(face);
      was?.close();
      faces.delete(media);
      pictures.delete(media);
      if (picture) pictures.set(media, picture);
      if (!font) return;
      try {
        // It is as heavy as it is asked to be, or a font that comes in one weight would be made heavier.
        const made = new FontFace(`${as}-${media}`, await font.arrayBuffer(), { weight: '1 1000' });
        fonts.add(await made.load());
        faces.set(media, made);
      } catch (error) {
        console.warn(error);
      }
    },
    lay,
    has: (media) => pictures.has(media) || faces.has(media),
  };
}

export function createCards(): Cards {
  // The types here are the page's, which know nothing of a worker's own scope.
  const drawer = createDrawer((self as unknown as { fonts: FontFaceSet }).fonts);
  /** What each that the compositor has was laid from, and how far on its words were. */
  const drawn = new Map<string, { readonly from: string; readonly laid: Laid; now: string }>();
  return {
    take: (file) => drawer.take(file),
    show(all, usual, shape, to) {
      const keys = new Set(all.map(({ key }) => key));
      for (const key of drawn.keys()) {
        if (keys.has(key)) continue;
        to.forget(key);
        drawn.delete(key);
      }
      const size = FRAMES[shape];
      for (const one of all) {
        const { key, title, card, arriving, following, shapes, waits, pack = usual } = one;
        const from = JSON.stringify([title, card, pack, shape, title.picture !== undefined && drawer.has(title.picture), Object.values(pack.fonts).map((font) => drawer.has(font))]); // prettier-ignore
        const was = drawn.get(key);
        const now = JSON.stringify([arriving, following, shapes]);
        if (was?.from === from && (waits || was.now === now)) continue;
        const its = was?.from === from ? was : { from, laid: drawer.lay(one, pack, shape), now };
        its.now = now;
        drawn.set(key, its);
        const picture = its.laid.draw(arriving, following, shapes);
        if (picture) to.take(key, picture, { width: size.width, height: size.height, turn: 0 });
        else to.forget(key);
        picture?.close();
      }
      return [...drawn].flatMap(([key, { laid }]) => (laid.small ? [key] : []));
    },
    forget: () => drawn.clear(),
  };
}
