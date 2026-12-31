/**
 * Draws the cards: words, a picture and a ground, each card once and as large as the frame, and again only when what it says
 * or how it looks has changed. From there it is a picture like any other. Fonts are here before any words are drawn, as a
 * browser that has measured with what it uses instead of one goes on doing so.
 */
import { piecesOf, poseOf, turnOf, wayOf, type Arriving, type Pose } from '../core/appearing';
import { saidBy, type Card, type Title } from '../core/cards';
import { layOut } from '../core/lines';
import type { Font, Pack } from '../core/pack';
import { FRAMES, type FrameId } from '../core/project';
import type { Compositor } from './compositor';

/** A title in sight, or that soon will be, by the name in `sourceOf`. */
export interface CardShown {
  readonly key: string;
  readonly title: Title;
  /** What it looks like, which comes with it, so that the cards are not downloaded twice. */
  readonly card: Card;
  /** How far on its words are, while they come. */
  readonly arriving?: Arriving;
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
  draw(arriving?: Arriving): ImageBitmap | undefined;
}
/** The words of one line of a card, as they are laid in its box. */
interface Run {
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

/** Draws one card at a time from the files it was given. The pack editor has one of its own, on the page. */
export interface Drawer {
  take(file: CardFile): Promise<void>;
  /** It goes by the files there are as it is laid. */
  lay(shown: CardShown, pack: Pack, shape: FrameId): Laid;
  has(media: string): boolean;
}

/** What is used where there is no font, how heavy each is, how far apart its letters are and its lines, in sizes. */
const HOW: Readonly<Record<Font, { readonly else: string; readonly weight: number; readonly apart: number; readonly leading: number }>> = {
  heading: { else: 'system-ui, sans-serif', weight: 900, apart: -0.025, leading: 1.05 },
  body: { else: 'system-ui, sans-serif', weight: 400, apart: 0, leading: 1.3 },
  label: { else: 'ui-monospace, monospace', weight: 500, apart: 0.02, leading: 1.3 },
}; // prettier-ignore
/** The size words are measured at. Their widths go by it, as nothing is rounded to whole pixels. */
const MEASURED = 100;
/** Round words on a block of their own, in pixels. */
const PAD = 20;
const EDGE = 6;
/** Whether what is read from right to left comes first in it. */
const FROM_RIGHT = /^[^\p{L}]*[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}]/u;

/** `fonts` is where fonts are for all of a page, or of a worker. `as` is before the names of those that are put there. */
export function createDrawer(fonts: FontFaceSet, as = 'card'): Drawer {
  const faces = new Map<string, FontFace>();
  const pictures = new Map<string, ImageBitmap>();

  /** Lays all of a card, so that it can be drawn as often as its words are on their way without being measured again. */
  function lay({ title, card }: CardShown, pack: Pack, shape: FrameId): Laid {
    const { width, height } = FRAMES[shape];
    const said = card.lines.flatMap((line) => {
      const text = saidBy(line, title, pack);
      return text ? [{ ...line, text }] : [];
    });
    if (!card.ground && !said.length) return { small: false, draw: () => undefined };
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d')!;
    const { colours } = pack;
    /** All that is under the words. */
    const under = () => {
      if (card.ground) {
        context.fillStyle = colours[card.ground];
        context.fillRect(0, 0, width, height);
      }
      for (const { at, colour, edge } of card.marks) {
        const [x, y, w, h] = at[shape];
        context.fillStyle = colours[edge ?? colour];
        context.fillRect(x, y, w, h);
        context.fillStyle = colours[colour];
        if (edge) context.fillRect(x + EDGE, y + EDGE, w - 2 * EDGE, h - 2 * EDGE);
      }
      const picture = title.picture === undefined ? undefined : pictures.get(title.picture);
      if (!picture || !card.picture) return;
      // Whole, and standing on the floor of its box.
      const [x, y, w, h] = card.picture[shape];
      const scale = Math.min(w / picture.width, h / picture.height);
      const [wide, high] = [picture.width * scale, picture.height * scale];
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, x + (w - wide) / 2, y + h - high, wide, high);
    };
    let small = false;
    const runs = said.map(({ text, font, most, least, colour, block, at }): Run => {
      const [x, y, w, h] = at[shape];
      const { else: other, weight, apart, leading } = HOW[font];
      const mine = pack.fonts[font];
      const setAt = (size: number) => {
        context.font = `${weight} ${size}px ${mine !== undefined && faces.has(mine) ? `${as}-${mine}, ` : ''}${other}`;
        context.letterSpacing = `${apart * size}px`;
        context.textRendering = 'geometricPrecision';
      };
      const pad = block ? PAD : 0;
      const known = new Map<string, number>();
      setAt(MEASURED);
      const wide = (text: string) => {
        const width = known.get(text) ?? context.measureText(text).width / MEASURED;
        known.set(text, width);
        return width;
      };
      const room = { width: w - 2 * pad, height: h - pad, most, least, leading };
      const laid = layOut(text, room, wide);
      small ||= laid.small;
      const right = FROM_RIGHT.test(text);
      const ready = () => {
        setAt(laid.size);
        context.direction = right ? 'rtl' : 'ltr';
        context.textAlign = right ? 'right' : 'left';
      };
      ready();
      const high = leading * laid.size;
      const widths = laid.lines.map((one) => context.measureText(one).width);
      const across = Math.min(room.width, Math.max(...widths)) + 2 * pad;
      // Each in the middle of its line, whatever its font makes of how high that is.
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText('x');
      return {
        ...{ ready, right, high, room: room.width, colour: colours[colour] },
        ...(block ? { block: { colour: colours[block], at: [right ? x + w - across : x, y, across, laid.lines.length * high + pad] as const } } : {}), // prettier-ignore
        lines: laid.lines.map((text, i) => {
          const top = y + pad / 2 + i * high;
          return { text, wide: widths[i]!, x: right ? x + w - pad : x + pad, top, y: top + (high + up - down) / 2 };
        }),
      };
    });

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
    /** What is drawn, as it lies on its way about a middle. */
    const posed = (
      { along, down, size, opacity }: Pose,
      { high, right }: Run,
      [x, y]: readonly [number, number],
      draw: () => void,
    ) => {
      // prettier-ignore
      context.save();
      context.globalAlpha = opacity;
      context.translate(x + (right ? -along : along) * high, y + down * high);
      context.scale(size, size);
      context.translate(-x, -y);
      draw();
      context.restore();
    };
    /** Words on their way. Each piece is at just the place that it has in its line, so that nothing jumps as they come to rest. */
    const partly = (run: Run, arriving: Arriving) => {
      const { ready, lines, room, high, right, colour, block } = run;
      const { id, by } = arriving;
      const way = wayOf(id);
      ready();
      if (run.pieces?.by !== by) {
        const all = lines.map((line) =>
          piecesOf(line.text, by).map(({ text, before }) => {
            const [ends, wide] = [context.measureText(before + text).width, context.measureText(text).width];
            return { text, from: ends - wide, wide };
          }),
        );
        run.pieces = { by, all };
      }
      const apart = run.pieces.all;
      const many = by === 'all' ? 1 : apart.reduce((sum, { length }) => sum + length, 0);
      const first = turnOf(arriving, 0, many);
      const all = by === 'all' && first !== undefined ? poseOf(id, first) : undefined;
      const [widest, tall] = [Math.min(room, Math.max(...lines.map(({ wide }) => wide))), lines.length * high];
      const { x: edge, top } = lines[0]!;
      const middle = [edge + (right ? -widest : widest) / 2, top + tall / 2] as const;
      if (block && first !== undefined) {
        // It comes with all of the words, or fades in under the first of them.
        const pose = all && !way?.behind ? all : { ...poseOf(id, 1), opacity: way?.sudden ? 1 : first };
        context.fillStyle = block.colour;
        posed(pose, run, middle, () => context.fillRect(...block.at));
      }
      context.fillStyle = colour;
      let nth = 0;
      lines.forEach(({ text, x, y, top, wide }, i) => {
        /** By how much a line that is wider than its room is pressed together. */
        const pressed = Math.min(1, room / wide);
        const pieces = all ? [{ text, from: 0, wide }] : apart[i]!;
        for (const { text, from, wide } of pieces) {
          const turn = all ? first : turnOf(arriving, nth++, many);
          if (turn === undefined) continue;
          const begins = x + (right ? -from : from) * pressed;
          context.save();
          if (way?.behind) {
            // Its own line, and a little more for what hangs below it. To the sides nothing is cut off.
            context.beginPath();
            context.rect(0, top - 0.1 * high, width, 1.25 * high);
            context.clip();
          }
          const about = all ? middle : ([begins + ((right ? -wide : wide) * pressed) / 2, top + high / 2] as const);
          posed(all ?? poseOf(id, turn), run, about, () => context.fillText(text, begins, y, wide * pressed));
          context.restore();
        }
      });
    };

    let kept: OffscreenCanvas | undefined;
    return {
      small,
      draw(arriving) {
        context.clearRect(0, 0, width, height);
        if (!arriving) {
          under();
          runs.forEach(whole);
          return canvas.transferToImageBitmap();
        }
        // The same under the words of each frame, and so drawn once.
        if (!kept) {
          under();
          kept = new OffscreenCanvas(width, height);
          kept.getContext('2d')!.drawImage(canvas, 0, 0);
        } else context.drawImage(kept, 0, 0);
        for (const run of runs) partly(run, arriving);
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
    show(all, pack, shape, to) {
      const keys = new Set(all.map(({ key }) => key));
      for (const key of drawn.keys()) {
        if (keys.has(key)) continue;
        to.forget(key);
        drawn.delete(key);
      }
      const size = FRAMES[shape];
      for (const one of all) {
        const { key, title, card, arriving } = one;
        const from = JSON.stringify([title, card, pack, shape, title.picture !== undefined && drawer.has(title.picture), Object.values(pack.fonts).map((font) => drawer.has(font))]); // prettier-ignore
        const was = drawn.get(key);
        const now = JSON.stringify(arriving ?? 0);
        if (was?.from === from && was.now === now) continue;
        const its = was?.from === from ? was : { from, laid: drawer.lay(one, pack, shape), now };
        its.now = now;
        drawn.set(key, its);
        const picture = its.laid.draw(arriving);
        if (picture) to.take(key, picture, { width: size.width, height: size.height, turn: 0 });
        else to.forget(key);
        picture?.close();
      }
      return [...drawn].flatMap(([key, { laid }]) => (laid.small ? [key] : []));
    },
    forget: () => drawn.clear(),
  };
}
