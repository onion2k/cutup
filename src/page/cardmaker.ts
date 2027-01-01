/**
 * The cards of a pack as they are worked on: which there are, and what is on the one that is chosen, dragged about on the
 * card itself or set by its rows. All four shapes are on show, drawn by the same code as those in a video.
 */
import { ALWAYS, CAPTIONS, cardOf, CARDS, type Card, type Line, type Title } from '../core/cards';
import { clearOf } from '../core/clear';
import { SHAPES, SIZES } from '../core/look';
import { COLOURS, FONTS, type Colour, type Font, type Packed } from '../core/pack';
import * as packing from '../core/packing';
import type { Part } from '../core/packing';
import { FRAMES, type Appearing, type FrameId } from '../core/project';
import { downOf, sat, USUAL_ACROSS } from '../core/sitting';
import { createDrawer } from '../draw/card';
import { createPanel, type Bench, type Panel } from './bench';
import { comingRows, leavingRows } from './coming';
import { pictureOf } from './files';
import { button, group, heading, numberRow, selectRow, textRow } from './rows';

export const NAMES: Readonly<Record<Colour, string>> = { paper: 'Paper, behind words', ink: 'Ink, for words', accent: 'Accent', second: 'Second', subject: 'Subject' }; // prettier-ignore
export const FACES: Readonly<Record<Font, string>> = { heading: 'Title font', body: 'Text font', label: 'Label font' };
const SHAPE_NAMES: Readonly<Record<FrameId, string>> = { wide: 'Wide', square: 'Square', portrait: 'Portrait', tall: 'Tall' }; // prettier-ignore
/** How far an arrow moves a part, in pixels of the frame, and with the shift key. */
const STEP = 4;
/** How wide the small ones are drawn, and the large one at most, in pixels of the screen. */
const SMALL = 240;
const LARGE = 1200;
const NEW = '+';

export interface CardMaker extends Panel {
  /** Has another pack in hand, or none, with whatever the last was drawn from let go of. */
  renew(): void;
  /** Has a file at hand for what is drawn. */
  take(id: string): Promise<void>;
  /** Draws one of the cards wide, and small, on a canvas of someone else's. */
  paint(canvas: HTMLCanvasElement, style: string): void;
  /** Puts back what is being dragged, if anything is. */
  cancel(): boolean;
}

/** `came` is told once there is another file at hand to draw from. */
export function createCardMaker(box: HTMLElement, bench: Bench, came: () => void): CardMaker {
  const drawer = createDrawer(document.fonts, 'pack');
  const taken = new Set<string>();
  let chosen = '';
  let part: Part | undefined;
  let shape: FrameId = 'wide';

  const cards = () => Object.keys(packing.cardsOf(bench.pack));
  const card = (): Card => cardOf({ style: chosen }, bench.pack);
  const its = <T extends Line>(one: Part | undefined) => (one?.of === 'lines' ? (card().lines[one.at] as T | undefined) : undefined); // prettier-ignore
  const change = (by: (card: Card) => Card, doing?: string) =>
    bench.edit((pack) => packing.setCard(pack, chosen, by), doing && `${chosen} ${doing}`);
  const wordsOf = (name: string, { asks } = card()) => (name === 'text' ? 'The card’s own words' : (ALWAYS[name] ?? asks[name] ?? name)); // prettier-ignore
  /** What a part is called among the rest of its card. */
  const called = (one: Part): string => {
    if (one.of === 'picture') return 'Picture';
    if (one.of === 'marks') return `Mark ${one.at + 1}`;
    const line = card().lines[one.at]!;
    return line.says ? `“${line.says}”` : wordsOf(line.name);
  };
  const parts = (from = card()): Part[] => [
    ...from.marks.map((_, at): Part => ({ of: 'marks', at })),
    ...(from.picture ? [{ of: 'picture' } as const] : []),
    ...from.lines.map((_, at): Part => ({ of: 'lines', at })),
  ];
  const same = (a: Part | undefined, b: Part | undefined) => JSON.stringify(a) === JSON.stringify(b);
  const choose = (next: Part | undefined) => {
    part = next;
    show();
  };

  const [list, room, sight, all, rows] = ['div', 'div', 'div', 'div', 'div'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
  [list.className, room.className, sight.className, all.className, rows.className] = ['kinds', 'sight', 'large', 'shapes', 'part rows']; // prettier-ignore
  // For the keyboard to go to, where what it was on has gone.
  rows.tabIndex = -1;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  sight.append(canvas);
  const small = document.createElement('p');
  small.setAttribute('role', 'status');
  room.append(sight, small, all);
  box.append(list, room, rows);

  /** The card with something for all it can say, so that nothing on it is out of sight while it is worked on. */
  const shown = (pack: Packed, style: string): { readonly title: Title; readonly pack: Packed } => {
    const { text, picture } = packing.cardsOf(pack)[style]!;
    const { asks } = cardOf({ style }, pack);
    return {
      title: { kind: 'title', style, text, words: asks, ...(picture ? { picture } : {}) },
      pack: { ...pack, always: { ...ALWAYS, ...pack.always } },
    };
  };
  const drawn = new WeakMap<HTMLCanvasElement, string>();
  const draw = (canvas: HTMLCanvasElement, to: FrameId, width: number, style = chosen): boolean | undefined => {
    const { title, pack } = shown(bench.pack, style);
    const look = cardOf({ style }, bench.pack);
    const { colours, fonts, always } = pack;
    const from = JSON.stringify([title, look, colours, fonts, always, to, width, [title.picture, ...Object.values(fonts)].map((id) => id !== undefined && drawer.has(id))]); // prettier-ignore
    if (drawn.get(canvas) === from) return undefined;
    drawn.set(canvas, from);
    const whole = FRAMES[to];
    [canvas.width, canvas.height] = [width, Math.round((width * whole.height) / whole.width)];
    const laid = drawer.lay(
      {
        key: style,
        title,
        card: style === CAPTIONS ? sat(look, { across: pack.across ?? USUAL_ACROSS, down: downOf(pack, to) }) : look,
      },
      pack,
      to,
    );
    const picture = laid.draw();
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    if (picture) context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture?.close();
    return laid.small;
  };

  const shapes = SHAPES.map((to) => {
    const [one, its] = [button('', () => { shape = to; show(); }), document.createElement('canvas')]; // prettier-ignore
    const name = document.createElement('span');
    name.textContent = SHAPE_NAMES[to];
    one.append(its, name);
    all.append(one);
    return [to, one, its] as const;
  });

  // Dragging: a part by its middle, and the one that is chosen by its corners as well.
  let drag: { readonly from: Packed; readonly doing: string; readonly over: AbortController } | undefined;
  let drags = 0;
  const stop = () => {
    drag?.over.abort();
    drag = undefined;
    bench.settle();
  };
  const cancel = () => {
    if (!drag) return false;
    const { from, doing } = drag;
    bench.edit(() => from, doing);
    stop();
    return true;
  };
  const begin = (one: Part, event: PointerEvent, corner: string | undefined) => {
    const box = packing.boxesIn(card(), one)?.[shape];
    if (!box || drag) return;
    event.preventDefault();
    const scale = FRAMES[shape].width / sight.getBoundingClientRect().width;
    const [to, over] = [shape, new AbortController()];
    const doing = `drag ${++drags}`;
    drag = { from: bench.pack, doing, over };
    const { signal } = over;
    const mine = (by: (event: PointerEvent) => void) => (next: PointerEvent) => {
      if (next.pointerId === event.pointerId) by(next);
    };
    sight.setPointerCapture(event.pointerId);
    sight.addEventListener('pointermove', mine((next) => {
      const [across, down] = [(next.clientX - event.clientX) * scale, (next.clientY - event.clientY) * scale];
      const at = corner ? packing.sized(box, across, down, to, corner.includes('w'), corner.includes('n')) : packing.moved(box, across, down, to); // prettier-ignore
      bench.edit((pack) => packing.setCard(pack, chosen, (card) => packing.place(card, one, to, at)), doing);
    }), { signal }); // prettier-ignore
    sight.addEventListener('pointerup', mine(stop), { signal });
    sight.addEventListener(
      'pointercancel',
      mine(() => void cancel()),
      { signal },
    );
  };
  const pieceFor = (one: Part): HTMLButtonElement => {
    const piece = button('', () => choose(one));
    piece.className = 'piece';
    piece.setAttribute('aria-label', `${called(one)}, on the card`);
    for (const corner of ['nw', 'ne', 'se', 'sw']) {
      const grip = document.createElement('span');
      [grip.className, grip.dataset.grip] = ['grip', corner];
      [grip.style.left, grip.style.top] = [corner.includes('w') ? '0' : '100%', corner.includes('n') ? '0' : '100%'];
      piece.append(grip);
    }
    piece.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      const was = same(part, one);
      if (!was) choose(one);
      // A finger may be going over the page, and moves nothing by its first touch.
      if (!was && event.pointerType !== 'mouse') return;
      piece.focus({ preventScroll: true });
      begin(one, event, (event.target as HTMLElement).dataset.grip);
    });
    piece.addEventListener('keydown', (event) => {
      const { key, shiftKey, ctrlKey, metaKey, altKey } = event;
      if (key === 'Delete' || key === 'Backspace') {
        event.preventDefault();
        takeOff(one);
        return;
      }
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
      if (!by || ctrlKey || metaKey || altKey) return;
      event.preventDefault();
      part = one;
      const far = shiftKey ? STEP * 10 : STEP;
      change(
        (from) => {
          const box = packing.boxesIn(from, one)?.[shape];
          return box ? packing.place(from, one, shape, packing.moved(box, by[0]! * far, by[1]! * far, shape)) : from;
        },
        `${JSON.stringify(one)} by the arrows`,
      );
    });
    piece.addEventListener('blur', () => bench.settle());
    return piece;
  };
  const takeOff = (one: Part) => {
    const name = called(one);
    part = undefined;
    change((from) => packing.dropPart(from, one));
    bench.say(`${name} was taken off the card`);
  };
  let pieces: { readonly one: Part; readonly element: HTMLButtonElement }[] = [];
  let piecesOf = '';
  const showPieces = () => {
    const now = parts();
    const next = JSON.stringify([chosen, now.map(called)]);
    if (next !== piecesOf) {
      piecesOf = next;
      const on = sight.contains(document.activeElement);
      for (const { element } of pieces) element.remove();
      pieces = now.map((one) => ({ one, element: pieceFor(one) }));
      sight.append(...pieces.map(({ element }) => element));
      if (on) (pieces.find(({ one }) => same(one, part))?.element ?? rows).focus();
    }
    const { width, height } = FRAMES[shape];
    for (const { one, element } of pieces) {
      const [x, y, w, h] = packing.boxesIn(card(), one)![shape];
      const { style } = element;
      [style.left, style.top] = [`${(x / width) * 100}%`, `${(y / height) * 100}%`];
      [style.width, style.height] = [`${(w / width) * 100}%`, `${(h / height) * 100}%`];
      element.setAttribute('aria-pressed', String(same(one, part)));
    }
  };

  const which = createPanel(
    list,
    bench,
    () => [chosen, cards().map((id) => [id, cardOf({ style: id }, bench.pack).name])],
    ({ add }) => {
      const there = cards();
      const press = (id: string) => {
        const one = button(cardOf({ style: id }, bench.pack).name, () => {
          [chosen, part] = [id, undefined];
          show();
        });
        one.setAttribute('aria-pressed', String(id === chosen));
        return one;
      };
      const more = (words: string, style?: keyof typeof CARDS) => button(words, () => {
        let made = '';
        bench.edit((pack) => {
          const { pack: next, id } = packing.addCard(pack, style);
          made = id;
          return next;
        });
        if (!made) return bench.say('There is no room for another card');
        [chosen, part] = [made, undefined];
        show();
      }); // prettier-ignore
      const gone = Object.entries(CARDS).filter(([id]) => !there.includes(id));
      add(
        group(...there.map(press)),
        group(more('New card'), ...gone.map(([id, { name }]) => more(`Put back ${name}`, id as keyof typeof CARDS))),
      );
    },
  );

  const colours = (none?: string): [string, string][] => [
    ...(none === undefined ? [] : [['', none] as [string, string]]),
    ...COLOURS.map((name): [string, string] => [name, NAMES[name]]),
  ];
  const settle = () => bench.settle();
  const details = createPanel(
    rows,
    bench,
    () => [chosen, part, shape, chosen && parts().map(called), chosen && its(part)?.name, bench.pack.cards?.[chosen]?.look && true, bench.pack.media.map(({ id, name }) => [id, name])], // prettier-ignore
    ({ add, row, each }) => {
      if (!chosen) return;
      add(heading('On this card'));
      const press = (one: Part) => {
        const pressed = button(called(one), () => choose(one));
        pressed.setAttribute('aria-pressed', String(same(one, part)));
        return pressed;
      };
      const more = (words: string, of: Part['of']) => {
        const one = button(words, () => {
          let next: Part | undefined;
          change((from) => {
            const made = packing.addPart(from, of);
            next = made?.part;
            return made?.card ?? from;
          });
          if (next) choose(next);
          else bench.say('There is no room for more of those');
        });
        return one;
      };
      add(
        group(...parts().map(press)),
        group(more('Add words', 'lines'), more('Add a mark', 'marks'), ...(card().picture ? [] : [more('Add a picture', 'picture')])), // prettier-ignore
      );
      if (part && packing.boxesIn(card(), part)) showPart(part, { add, row, each });

      add(heading(`The card ${card().name}`, 'What you change here is in every video made with the pack from now on.'));
      const start = (pack: Packed) => packing.cardsOf(pack)[chosen] ?? { text: '' };
      row(textRow('Name of the card', { settle, set: (name) => name.trim() && change((from) => ({ ...from, name }), 'name') }), () => card().name); // prettier-ignore
      if (card().lines.some(({ name }) => name === 'text'))
        row(textRow('Says at first', { lines: 3, settle, set: (text) => bench.edit((pack) => packing.setStart(pack, chosen, { text }), `${chosen} text`) }), (pack) => start(pack).text); // prettier-ignore
      if (card().picture)
        row(selectRow('Picture at first', (picture) => bench.edit((pack) => packing.setStart(pack, chosen, { picture }))), (pack) => ({ now: start(pack).picture ?? '', all: [['', 'None'] as [string, string], ...pack.media.filter(({ kind }) => kind === 'image').map(({ id, name }): [string, string] => [id, name])] })); // prettier-ignore
      const moves = (key: 'appears' | 'leaves') => ({
        ...{ row, settle, now: (pack: Packed) => start(pack)[key] },
        set: (to: Partial<Appearing> | 'none', doing?: string) =>
          void bench.edit((pack) => packing.setStart(pack, chosen, { [key]: to }), doing && `${chosen} ${doing}`),
      });
      if (chosen !== CAPTIONS) {
        comingRows<Packed>({ ...moves('appears'), throughout: true });
        leavingRows<Packed>({ ...moves('leaves'), appears: (pack) => start(pack).appears });
      }
      row(selectRow('Behind it', (to) => change((from) => (to ? { ...from, ground: to as Colour } : packing.without(from, 'ground')))), () => ({ now: card().ground ?? '', all: colours('Nothing, so the video is seen') })); // prettier-ignore
      const own = bench.pack.cards?.[chosen]?.look && Object.hasOwn(CARDS, chosen);
      add(
        group(
          ...(own ? [button('As it was at first', () => { part = undefined; bench.edit((pack) => packing.plainCard(pack, chosen)); })] : []), // prettier-ignore
          button('Take it out of the pack', () => {
            const { name } = card();
            part = undefined;
            bench.edit((pack) => packing.dropCard(pack, chosen));
            bench.say(`${name} was taken out`);
          }),
        ),
      );
    },
  );
  const showPart = (one: Part, { add, row, each }: Parameters<Parameters<typeof createPanel>[3]>[0]) => {
    const doing = JSON.stringify(one);
    const set = (changes: Parameters<typeof packing.restyle>[2], of?: string) => change((from) => packing.restyle(from, one, changes), of && `${doing} ${of}`); // prettier-ignore
    add(heading(called(one)));
    if (one.of === 'lines') {
      const line = () => card().lines[one.at]!;
      const { name } = line();
      const known = ['text', ...Object.keys(ALWAYS), ...Object.keys(card().asks)];
      row(selectRow('Which words', (to) => change((from) => packing.restyle(from, one, { name: to === NEW ? packing.newWords(from) : to }))), () => ({ now: line().name, all: [...known.map((name): [string, string] => [name, wordsOf(name)]), [NEW, 'Others, asked for in each video'] as [string, string]] })); // prettier-ignore
      if (Object.hasOwn(card().asks, name))
        row(textRow('Asked for as', { settle, set: (to) => to.trim() && change((from) => ({ ...from, asks: { ...from.asks, [name]: to } }), `ask ${name}`) }), () => card().asks[name] ?? ''); // prettier-ignore
      row(textRow('Always says instead', { settle, set: (says) => set({ says: says || undefined }, 'says') }), () => line().says ?? ''); // prettier-ignore
      row(selectRow('Font', (font) => set({ font: font as Font })), () => ({ now: line().font, all: FONTS.map((font): [string, string] => [font, FACES[font]]) })); // prettier-ignore
      row(selectRow('Colour', (colour) => set({ colour: colour as Colour })), () => ({ now: line().colour, all: colours() })); // prettier-ignore
      row(selectRow('Block behind', (block) => set({ block: (block || undefined) as Colour | undefined })), () => ({ now: line().block ?? '', all: colours('None') })); // prettier-ignore
      row(numberRow('Largest', { ...SIZES, step: 1, unit: 'px', settle, set: (most) => set({ most }, 'most') }), () => line().most); // prettier-ignore
      row(numberRow('Smallest', { ...SIZES, step: 1, unit: 'px', settle, set: (least) => set({ least }, 'least') }), () => line().least); // prettier-ignore
    }
    if (one.of === 'marks') {
      const mark = () => card().marks[one.at]!;
      row(selectRow('Colour', (colour) => set({ colour: colour as Colour })), () => ({ now: mark().colour, all: colours() })); // prettier-ignore
      row(selectRow('Line round it', (edge) => set({ edge: (edge || undefined) as Colour | undefined })), () => ({ now: mark().edge ?? '', all: colours('None') })); // prettier-ignore
    }
    const [to, { width, height }] = [shape, FRAMES[shape]];
    const at = (from = card()) => packing.boxesIn(from, one)![to];
    add(heading(`Where it is, ${SHAPE_NAMES[to].toLowerCase()}`));
    const side = (name: string, i: 0 | 1 | 2 | 3, most: number) =>
      row(numberRow(name, { least: i < 2 ? 0 : 2, most, step: 1, unit: 'px', slider: false, settle, set: (value) => change((from) => {
        const [x, y, w, h] = at(from);
        const box = i === 0 ? packing.moved([x, y, w, h], value - x, 0, to) : i === 1 ? packing.moved([x, y, w, h], 0, value - y, to) : i === 2 ? packing.sized([x, y, w, h], value - w, 0, to) : packing.sized([x, y, w, h], 0, value - h, to);
        return packing.place(from, one, to, box);
      }, `${doing} side ${i}`) }), () => at()[i]); // prettier-ignore
    side('From the left', 0, width);
    side('From the top', 1, height);
    side('Width', 2, width);
    side('Height', 3, height);
    const clear = clearOf(to);
    if (clear && one.of !== 'marks') {
      const note = document.createElement('p');
      note.setAttribute('role', 'status');
      note.textContent = 'Phones lay buttons and names over some of this.';
      add(note);
      each(() => {
        const [x, y, w, h] = at();
        note.hidden = x >= clear.left * width && y >= clear.top * height && x + w <= clear.right * width && y + h <= clear.bottom * height; // prettier-ignore
      });
    }
    const raise = (words: string, by: -1 | 1) => {
      const press = button(words, () => {
        if (one.of === 'picture') return;
        change((from) => packing.raise(from, one, by));
        choose({ of: one.of, at: one.at + by });
      });
      press.disabled = one.of === 'picture' || !card()[one.of][one.at + by];
      return press;
    };
    add(
      group(
        button('The same in every shape', () => {
          change((from) => packing.spread(from, one, to));
          bench.say(`${called(one)} is in the same place in every shape`);
        }),
        ...(one.of === 'picture' ? [] : [raise('Further back', -1), raise('Further forward', 1)]),
        button('Take it off', () => takeOff(one)),
      ),
    );
  };

  let due = 0;
  const show = () => {
    const there = cards();
    if (!there.includes(chosen)) [chosen, part] = [there[0] ?? '', undefined];
    if (chosen && part && !packing.boxesIn(card(), part)) part = undefined;
    which.show();
    details.show();
    room.hidden = !chosen;
    if (!chosen) return;
    showPieces();
    for (const [to, one] of shapes) one.setAttribute('aria-pressed', String(to === shape));
    const { width, height } = FRAMES[shape];
    sight.style.setProperty('--ratio', String(width / height));
    canvas.setAttribute('aria-label', `The card ${card().name}, ${SHAPE_NAMES[shape].toLowerCase()}`);
    // However many changes come before the next frame, each is drawn once.
    if (due) return;
    due = requestAnimationFrame(() => {
      due = 0;
      if (!box.offsetParent || !chosen) return;
      const its = Math.round(Math.min(LARGE, sight.clientWidth * devicePixelRatio)) || SMALL;
      const is = draw(canvas, shape, its);
      if (is !== undefined) small.textContent = is ? 'Some of its words are too small to be read easily.' : '';
      for (const [to, , one] of shapes) draw(one, to, SMALL);
    });
  };
  return {
    show,
    cancel,
    paint: (canvas, style) => void draw(canvas, 'wide', SMALL * 3, style),
    renew() {
      for (const media of taken) void drawer.take({ media });
      taken.clear();
      [chosen, part, shape] = ['', undefined, 'wide'];
    },
    async take(id) {
      const [file, media] = [bench.fileOf(id), bench.pack.media.find((one) => one.id === id)];
      if (!file || (media?.kind !== 'font' && media?.kind !== 'image')) return;
      taken.add(id);
      if (media.kind === 'font') await drawer.take({ media: id, font: file });
      else {
        const picture = await pictureOf(file).catch(() => undefined);
        if (picture) await drawer.take({ media: id, picture });
      }
      show();
      came();
    },
  };
}
