/**
 * Draws the cards: words, a picture and a ground, each card once and as large as the frame, and again only when what it says
 * or how it looks has changed. From there it is a picture like any other. Fonts are here before any words are drawn, as a
 * browser that has measured with what it uses instead of one goes on doing so.
 */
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

/** Draws one card at a time from the files it was given. The pack editor has one of its own, on the page. */
export interface Drawer {
  take(file: CardFile): Promise<void>;
  /** The card as a picture, or nothing where it has nothing to say and nothing behind it, and if its words are small. */
  draw(shown: CardShown, pack: Pack, shape: FrameId): { readonly picture?: ImageBitmap; readonly small: boolean };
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

  function draw({ title, card }: CardShown, pack: Pack, shape: FrameId): { picture?: ImageBitmap; small: boolean } {
    const { width, height } = FRAMES[shape];
    const said = card.lines.flatMap((line) => {
      const text = saidBy(line, title, pack);
      return text ? [{ ...line, text }] : [];
    });
    if (!card.ground && !said.length) return { small: false };
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d')!;
    const { colours } = pack;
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
    if (picture && card.picture) {
      // Whole, and standing on the floor of its box.
      const [x, y, w, h] = card.picture[shape];
      const scale = Math.min(w / picture.width, h / picture.height);
      const [wide, high] = [picture.width * scale, picture.height * scale];
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, x + (w - wide) / 2, y + h - high, wide, high);
    }
    let small = false;
    for (const { text, font, most, least, colour, block, at } of said) {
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
      setAt(laid.size);
      const right = FROM_RIGHT.test(text);
      context.direction = right ? 'rtl' : 'ltr';
      context.textAlign = right ? 'right' : 'left';
      const high = leading * laid.size;
      if (block) {
        const across =
          Math.min(room.width, Math.max(...laid.lines.map((one) => context.measureText(one).width))) + 2 * pad;
        context.fillStyle = colours[block];
        context.fillRect(right ? x + w - across : x, y, across, laid.lines.length * high + pad);
      }
      context.fillStyle = colours[colour];
      // Each in the middle of its line, whatever its font makes of how high that is.
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText('x');
      laid.lines.forEach((one, i) => {
        // A system's own font can have wider letters when small than when measured, as Apple's has, so no line goes past its room.
        context.fillText(one, right ? x + w - pad : x + pad, y + pad / 2 + i * high + (high + up - down) / 2, room.width); // prettier-ignore
      });
    }
    return { picture: canvas.transferToImageBitmap(), small };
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
    draw,
    has: (media) => pictures.has(media) || faces.has(media),
  };
}

export function createCards(): Cards {
  // The types here are the page's, which know nothing of a worker's own scope.
  const drawer = createDrawer((self as unknown as { fonts: FontFaceSet }).fonts);
  /** What each that the compositor has was drawn from, and if its words are small. */
  const drawn = new Map<string, { readonly from: string; readonly small: boolean }>();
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
        const { key, title, card } = one;
        const from = JSON.stringify([title, card, pack, shape, title.picture !== undefined && drawer.has(title.picture), Object.values(pack.fonts).map((font) => drawer.has(font))]); // prettier-ignore
        if (drawn.get(key)?.from === from) continue;
        const { picture, small } = drawer.draw(one, pack, shape);
        if (picture) to.take(key, picture, { width: size.width, height: size.height, turn: 0 });
        else to.forget(key);
        picture?.close();
        drawn.set(key, { from, small });
      }
      return [...drawn].flatMap(([key, { small }]) => (small ? [key] : []));
    },
    forget: () => drawn.clear(),
  };
}
