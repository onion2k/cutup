/**
 * Zooms on the page: their rows in the details, the key that begins one, and the box of one on the picture, for as long as it is
 * drawn or changed. Meanwhile its clip is shown with none of its zooms, as a box can only be drawn on what is there to see.
 */
import { findItem, idOf } from '../core/edits';
import { FRAMES, LONGEST, RATE, type Item, type Project } from '../core/project';
import { addZoom, canZoom, dotsAt, removeZoom, setZoom, thereFrom, unzoomed, zoomIn, zoomsOf } from '../core/zoom';
import type { Drawing } from './drawing';
import type { Drag, Editor } from './editor';
import { picturesIn } from './handles';
import { button, group, numberRow, type Row } from './rows';
import { spoken } from './scale';

/** At more than so many times its own dots the details say that a file will look soft. */
const SOFT = 2;

/** Only for as long as it is on, as a button that is one of several to choose from has no line round it. */
const lit = (one: HTMLElement, on: boolean) => {
  if (on) one.setAttribute('aria-pressed', 'true');
  else one.removeAttribute('aria-pressed');
};

export interface Zooming {
  /** Whether a box is being drawn or changed, when nothing else on the picture is. */
  readonly on: boolean;
  /** The project as it is to be seen here. */
  plain(project: Project): Project;
  /** Has a box drawn on an item, or that of one of its zooms changed. */
  open(id: string | undefined, zoom?: string): void;
  show(): void;
  rows(id: string, add: (...all: HTMLElement[]) => void, shows: (show: (project: Project) => void) => void): void;
}

export function createZooming(
  editor: Editor,
  {
    frame,
    go,
    plays,
    pause,
    again,
    watch,
    say,
    tell,
  }: {
    frame: () => number;
    go: (frame: number) => void;
    plays: () => boolean;
    pause: () => void;
    /** What is to be seen is something else, though the project is not. */
    again: () => void;
    watch: (from: number, to: number) => void;
    say: (words: string) => void;
    tell: (words: string) => void;
  },
): Zooming {
  // prettier-ignore
  let now: { readonly id: string; readonly zoom?: string | undefined } | undefined;
  let drawing: Drawing | undefined;
  let drag: Drag | undefined;
  /** Where the keyboard was. */
  let back: Element | null = null;
  const itemOf = (id: string): Item | undefined => findItem(editor.project, id)?.item;
  const zoomOf = (id: string, zoom: string | undefined) => itemOf(id)?.zooms?.find((one) => one.id === zoom);
  /** Where a picture lies with none of its zooms, and what of it is shown. */
  const liesAt = (project: Project, id: string, at: number) => picturesIn(unzoomed(project, id), at).find(({ shown }) => shown.item === id); // prettier-ignore

  const close = () => {
    if (!now) return;
    const held = document.activeElement?.closest('#drawing');
    now = undefined;
    drag?.cancel();
    drag = undefined;
    drawing?.close();
    drawing = undefined;
    if (held && back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    again();
  };
  /** Whether what it is drawn on is still there to be seen, and is what is chosen. */
  const stands = () => {
    const { chosen } = editor;
    return !!now && !plays() && chosen?.kind === 'item' && chosen.id === now.id && !chosen.also && !!liesAt(editor.project, now.id, frame()) && (!now.zoom || !!zoomOf(now.id, now.zoom)); // prettier-ignore
  };
  const draw = async () => {
    const mine = now;
    const { openDrawing } = await import('./drawing');
    if (!mine || now !== mine) return;
    const { id, zoom } = mine;
    let box: readonly [number, number, number, number] | undefined;
    drawing = openDrawing({
      name: zoom ? 'The part that is zoomed in on' : 'Draw the part to zoom in on',
      hint: zoom ? 'Drag the box, or its corners' : 'Draw a box round what is to be large',
      frame: () => FRAMES[editor.project.frame],
      lies: () => liesAt(editor.project, id, frame())!.pass,
      now: () => zoomOf(id, zoom)?.box,
      to(next) {
        box = next;
        if (zoom) (drag ??= editor.drag()).to((from) => setZoom(from, id, zoom, { box: next }));
      },
      done(how) {
        drag?.[how]();
        drag = undefined;
        if (zoom || how === 'cancel' || !box) return;
        const line = frame();
        if (!editor.edit((from) => addZoom(from, id, line, box!))) return tell('There is no room for a zoom here.');
        const made = zoomOf(id, idOf(editor.project))!;
        const { at } = itemOf(id)!;
        close();
        say(`Zooms in from ${spoken(at + made.at)} to ${spoken(at + made.at + made.lasts)}`);
        // Where the box is what fills the picture, to see what came of it.
        go(at + thereFrom(made));
      },
      close,
    });
  };

  return {
    get on() {
      return !!now;
    },
    plain: (project) => (now ? unzoomed(project, now.id) : project),
    open(id, zoom) {
      const item = id === undefined ? undefined : itemOf(id);
      if (!item || !canZoom(item)) return tell('There is no picture or video here to zoom in on.');
      const line = frame();
      const which = zoom ?? zoomIn(item, line)?.id;
      if (now?.id === item.id && now.zoom === which) return close();
      // Tried with a box that will do, so that nobody draws one for nothing.
      if (!which && addZoom(editor.project, item.id, line, [0, 0, 1, 1]) === editor.project)
        return tell('There is no room for a zoom here. Go to another moment of it.');
      close();
      tell('');
      if (plays()) pause();
      back = document.activeElement;
      editor.choose({ kind: 'item', id: item.id });
      now = { id: item.id, zoom: which };
      const its = zoomOf(item.id, which);
      if (its) go(item.at + Math.min(thereFrom(its), item.lasts - 1));
      again();
      void draw().catch(() => {
        close();
        tell('What a box is drawn with could not be fetched. Try it again.');
      });
    },
    show() {
      if (!now) return;
      if (stands()) drawing?.show();
      else close();
    },
    rows(id, add, shows) {
      const held = document.createElement('div');
      held.className = 'zooms';
      const begin = button('Zoom in on a part', () => this.open(id));
      add(group(begin), held);
      interface Its {
        readonly element: HTMLElement;
        show(project: Project, nth: number): void;
      }
      const make = (zoom: string): Its => {
        const element = document.createElement('div');
        element.className = 'points';
        element.setAttribute('role', 'group');
        const box = button('', () => this.open(id, zoom));
        const play = button('Play it', () => {
          const { at, lasts } = itemOf(id)!;
          const its = zoomOf(id, zoom)!;
          watch(at + Math.max(0, its.at - RATE / 2), at + Math.min(lasts, its.at + its.lasts + RATE / 2) - 1);
        });
        const out = button('Remove', () => {
          editor.edit((from) => removeZoom(from, id, zoom));
          say('The zoom is taken out');
          begin.focus({ preventScroll: true });
        });
        const seconds = (name: string, least: number, set: (to: number) => Parameters<typeof setZoom>[3]): Row<number | undefined> =>
          numberRow(name, { least, most: LONGEST / RATE, step: 1 / RATE, unit: 's', slider: false, settle: () => editor.settle(), set: (to) => editor.edit((from) => setZoom(from, id, zoom, set(Math.round(to * RATE))), { doing: `${zoom} ${name}` }) }); // prettier-ignore
        const from = seconds('Zooms in at', 0, (to) => ({ at: to }));
        const long = seconds('For', 1 / RATE, (to) => ({ to: itemOf(id)!.at + zoomOf(id, zoom)!.at + to }));
        const soft = document.createElement('p');
        soft.setAttribute('role', 'status');
        element.append(group(box, play, out), from.element, long.element, soft);
        return {
          element,
          show(project, nth) {
            const item = findItem(project, id)!.item;
            const its = item.zooms!.find((one) => one.id === zoom)!;
            const name = `Zoom ${nth + 1}`;
            element.setAttribute('aria-label', name);
            box.textContent = name;
            box.title = 'Goes there, and has its box on the picture';
            lit(box, now?.zoom === zoom);
            from.show((item.at + its.at) / RATE);
            long.show(its.lasts / RATE);
            const seen = liesAt(project, id, item.at + thereFrom(its))?.shown;
            const file = 'media' in item.what ? project.media.find((one) => 'media' in item.what && one.id === item.what.media) : undefined; // prettier-ignore
            const larger = seen && file ? dotsAt(item, its, { kind: item.what.kind, ...seen }, file, FRAMES[project.frame], seen.pane) : 1; // prettier-ignore
            soft.hidden = larger <= SOFT;
            if (!soft.hidden) soft.textContent = `Here it is ${larger.toFixed(1)} times as large as it was made, and will look soft.`; // prettier-ignore
          },
        };
      };
      const all = new Map<string, Its>();
      shows((project) => {
        const zooms = zoomsOf(findItem(project, id)!.item);
        for (const [zoom, { element }] of all)
          if (!zooms.some((one) => one.id === zoom)) {
            element.remove();
            all.delete(zoom);
          }
        zooms.forEach((one, i) => {
          let its = all.get(one.id);
          if (!its) all.set(one.id, (its = make(one.id)));
          if (held.children[i] !== its.element) held.insertBefore(its.element, held.children[i] ?? null);
          its.show(project, i);
        });
        lit(begin, !!now && !now.zoom);
      });
    },
  };
}
