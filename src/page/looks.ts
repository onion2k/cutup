/**
 * The looks that come with Cutup, in the window of packs: each as its own title card, drawn as it is in a video, to be put on
 * with one press. It is fetched as that window opens, and the fonts with it. The cards that go with any pack are shown so too.
 */
import { ALWAYS, cardOf } from '../core/cards';
import { MORE, shapesOn } from '../core/figures';
import { packOf, type Pack, type Packed } from '../core/pack';
import { FRAMES, type Project } from '../core/project';
import { createDrawer } from '../draw/card';
import type { Ready } from '../looks/looks';
import { pictureOf } from './files';
import { button } from './rows';

/** How wide each is until it is known how wide it is shown. */
const USUAL = 480;

/** Draws a whole card on a canvas just as large as that is shown, and by halves until then, as a thin line is missed by whatever makes it far smaller at once. */
function shrink(picture: ImageBitmap, canvas: HTMLCanvasElement): void {
  const wide = Math.round(canvas.clientWidth * devicePixelRatio) || USUAL;
  const high = (wide * FRAMES.wide.height) / FRAMES.wide.width;
  let from: ImageBitmap | OffscreenCanvas = picture;
  while (from.width >= wide * 2) {
    const half: OffscreenCanvas = new OffscreenCanvas(from.width / 2, from.height / 2);
    half.getContext('2d')!.drawImage(from, 0, 0, half.width, half.height);
    from = half;
  }
  [canvas.width, canvas.height] = [wide, Math.round(high)];
  canvas.getContext('2d')!.drawImage(from, 0, 0, canvas.width, canvas.height);
  picture.close();
}
/** A button with a picture over its name. */
function pictured(press: HTMLButtonElement, ...words: readonly HTMLElement[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [USUAL, (USUAL * FRAMES.wide.height) / FRAMES.wide.width];
  canvas.setAttribute('aria-hidden', 'true');
  press.append(canvas, ...words.flatMap((one) => [one, ' ']));
  return canvas;
}

export interface Looks {
  /** `on` is the id of the pack that the project wears. */
  show(on: string | undefined): void;
}
export function createLooks(
  box: HTMLElement,
  all: readonly Ready[],
  {
    packOf,
    fileOf,
    use,
  }: {
    /** The look as it is kept, where somebody has changed it, or else as it came. */
    readonly packOf: (look: Ready) => Packed;
    readonly fileOf: (pack: Packed, id: string) => Promise<File | undefined>;
    readonly use: (look: Ready) => void;
  },
): Looks {
  const draw = async (canvas: HTMLCanvasElement, pack: Packed) => {
    // One of its own for each time, as files of two versions of a look can go by one id.
    const drawer = createDrawer(document.fonts, `look-${pack.from.id}-${pack.from.made}`);
    for (const id of Object.values(pack.fonts)) {
      const font = await fileOf(pack, id);
      if (font) await drawer.take({ media: id, font });
    }
    const on = pack.cards?.title?.picture;
    const drawn = on && (await fileOf(pack, on));
    if (drawn) await drawer.take({ media: on, picture: await pictureOf(drawn) });
    const card = cardOf({ style: 'title' }, pack);
    const title = {
      kind: 'title',
      style: 'title',
      text: pack.cards?.title?.text ?? '',
      words: card.asks,
      ...(on ? { picture: on } : {}),
    } as const;
    const picture = drawer
      .lay({ key: 'title', title, card }, { ...pack, always: { ...ALWAYS, ...pack.always } }, 'wide')
      .draw();
    if (picture) shrink(picture, canvas);
  };
  /** One after another, as each is as large as a frame while it is drawn. */
  let before: Promise<unknown> = Promise.resolve();
  const rows = all.map((look) => {
    const press = button('', () => use(look));
    const [name, about] = [document.createElement('span'), document.createElement('span')];
    [name.className, about.className, about.textContent] = ['name', 'soft', look.about];
    const canvas = pictured(press, name, about);
    box.append(press);
    let drawn: Packed | undefined;
    return (on: string | undefined) => {
      const pack = packOf(look);
      name.textContent = pack.from.name;
      press.setAttribute('aria-pressed', String(on === pack.from.id));
      if (pack === drawn) return;
      drawn = pack;
      const mine = before.then(() => draw(canvas, pack));
      before = mine.catch(() => undefined);
      mine.catch((error: unknown) => {
        // It can be put on all the same, and is drawn when the window next opens.
        console.warn(error);
        if (drawn === pack) drawn = undefined;
      });
    };
  });
  return { show: (on) => rows.forEach((show) => show(on)) };
}

export interface CardPictures {
  show(project: Project): void;
}
/** The cards that are drawn in the style of any pack, each as it will be in that of this project. */
export function createCardPictures(
  box: HTMLElement,
  fileOf: (media: string) => File | undefined,
  put: (id: string) => void,
): CardPictures {
  const canvases = Object.entries(MORE).map(([id, { name }]) => {
    const [press, words] = [button('', () => put(id)), document.createElement('span')];
    [words.className, words.textContent] = ['name', name];
    box.append(press);
    return { id, press, canvas: pictured(press, words) };
  });
  let drawn = '';
  let before: Promise<unknown> = Promise.resolve();
  const draw = async (pack: Pack, from: string) => {
    const drawer = createDrawer(document.fonts, 'more');
    for (const id of new Set(Object.values(pack.fonts))) {
      const font = fileOf(id);
      if (font) await drawer.take({ media: id, font });
    }
    for (const { id, canvas } of canvases) {
      // Another pack is on by now, and all of them are drawn again for that.
      if (from !== drawn) return;
      const { asks, text } = MORE[id]!;
      const title = {
        kind: 'title',
        style: id,
        text,
        words: { ...asks, ...(asks.number ? { number: '1' } : {}) },
      } as const;
      const shapes = shapesOn(title, MORE[id]!, 'wide');
      const picture = drawer
        .lay({ key: id, title, card: MORE[id]!, ...(shapes ? { shapes } : {}) }, pack, 'wide')
        .draw();
      if (picture) shrink(picture, canvas);
    }
  };
  return {
    show(project) {
      const pack = packOf(project);
      // One of the same name that a pack has is among the others, and is that of the pack.
      for (const { id, press } of canvases) press.hidden = cardOf({ style: id }, project.pack) !== MORE[id];
      const now = JSON.stringify([pack.colours, pack.fonts]);
      if (now === drawn) return;
      drawn = now;
      before = before.then(() => draw(pack, now)).catch((error: unknown) => console.warn(error));
    },
  };
}
