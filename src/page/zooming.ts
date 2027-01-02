/** Zooms on the page: their rows in the details, the key that begins one, and the box of one on the picture, by `onclip.ts`. */
import { idOf } from '../core/edits';
import { seenOf } from '../core/recordings';
import { FRAMES, LONGEST, RATE, type Item, type Project } from '../core/project';
import { boxFrom, boxOf, endsFrom } from '../core/spots';
import { addZoom, canZoom, dotsAt, removeZoom, setZoom, thereFrom, zoomIn, zoomsOf } from '../core/zoom';
import type { Editor } from './editor';
import { createRows, headOf, liesAt, lit, type OnClip } from './onclip';
import { button, group, numberRow, type Row } from './rows';
import { spoken } from './scale';

/** At more than so many times its own dots the details say that a file will look soft. */
const SOFT = 2;

export interface Zooming {
  /** Has a box drawn on an item, or that of one of its zooms changed. */
  open(id: string | undefined, zoom?: string): void;
  rows(id: string, add: (...all: HTMLElement[]) => void, shows: (show: (project: Project) => void) => void): void;
}

export function createZooming(
  editor: Editor,
  {
    onclip,
    frame,
    go,
    watch,
    say,
    tell,
  }: {
    onclip: OnClip;
    frame: () => number;
    go: (frame: number) => void;
    watch: (from: number, to: number) => void;
    say: (words: string) => void;
    tell: (words: string) => void;
  },
): Zooming {
  // prettier-ignore
  const itemOf = (id: string): Item | undefined => seenOf(editor.project, id);
  const zoomOf = (project: Project, id: string, zoom: string | undefined) => seenOf(project, id)?.zooms?.find((one) => one.id === zoom); // prettier-ignore

  return {
    open(id, zoom) {
      const item = id === undefined ? undefined : itemOf(id);
      if (!item || !canZoom(item)) return tell('There is no picture or video here to zoom in on.');
      const line = frame();
      const one = zoom ?? zoomIn(item, line)?.id;
      // Tried with a box that will do, so that nobody draws one for nothing.
      if (!one && addZoom(editor.project, item.id, line, [0, 0, 1, 1]) === editor.project)
        return tell('There is no room for a zoom here. Go to another moment of it.');
      const its = zoomOf(editor.project, item.id, one);
      onclip.open(
        {
          ...{ id: item.id, one },
          name: one ? 'The part that is zoomed in on' : 'Draw the part to zoom in on',
          hint: one ? 'Drag the box, or its corners' : 'Draw a box round what is to be large',
          darkens: true,
          holds: ([from, to]) => !!boxOf(boxFrom(from, to)),
          now: (project) => {
            const box = zoomOf(project, item.id, one)?.box;
            return box && endsFrom(box);
          },
          change: (from, ends) => setZoom(from, item.id, one!, { box: boxFrom(...ends) }),
          put(ends) {
            const line = frame();
            if (!editor.edit((from) => addZoom(from, item.id, line, boxFrom(...ends))))
              return tell('There is no room for a zoom here.');
            const made = zoomOf(editor.project, item.id, idOf(editor.project))!;
            const { at } = itemOf(item.id)!;
            onclip.close();
            say(`Zooms in from ${spoken(at + made.at)} to ${spoken(at + made.at + made.lasts)}`);
            // Where the box is what fills the picture, to see what came of it.
            go(at + thereFrom(made));
          },
        },
        its && item.at + Math.min(thereFrom(its), item.lasts - 1),
      );
    },
    rows(id, add, shows) {
      const held = document.createElement('div');
      held.className = 'zooms';
      const begin = button('Zoom in on a part', () => this.open(id));
      add(group(begin), held);
      const show = createRows(held, (zoom) => {
        const { element, box, all } = headOf({
          open: () => this.open(id, zoom),
          play() {
            const { at, lasts } = itemOf(id)!;
            const its = zoomOf(editor.project, id, zoom)!;
            watch(at + Math.max(0, its.at - RATE / 2), at + Math.min(lasts, its.at + its.lasts + RATE / 2) - 1);
          },
          remove() {
            editor.edit((from) => removeZoom(from, id, zoom));
            say('The zoom is taken out');
            begin.focus({ preventScroll: true });
          },
        });
        const seconds = (name: string, least: number, set: (to: number) => Parameters<typeof setZoom>[3]): Row<number | undefined> =>
          numberRow(name, { least, most: LONGEST / RATE, step: 1 / RATE, unit: 's', slider: false, settle: () => editor.settle(), set: (to) => editor.edit((from) => setZoom(from, id, zoom, set(Math.round(to * RATE))), { doing: `${zoom} ${name}` }) }); // prettier-ignore
        const from = seconds('Zooms in at', 0, (to) => ({ at: to }));
        const long = seconds('For', 1 / RATE, (to) => ({ to: itemOf(id)!.at + zoomOf(editor.project, id, zoom)!.at + to })); // prettier-ignore
        const soft = document.createElement('p');
        soft.setAttribute('role', 'status');
        element.append(group(...all), from.element, long.element, soft);
        return {
          element,
          show(project, nth) {
            const item = seenOf(project, id)!;
            const its = item.zooms!.find((one) => one.id === zoom)!;
            const name = `Zoom ${nth + 1}`;
            element.setAttribute('aria-label', name);
            box.textContent = name;
            box.title = 'Goes there, and has its box on the picture';
            lit(box, onclip.on?.one === zoom);
            from.show((item.at + its.at) / RATE);
            long.show(its.lasts / RATE);
            const seen = liesAt(project, id, item.at + thereFrom(its))?.shown;
            const file = 'media' in item.what ? project.media.find((one) => 'media' in item.what && one.id === item.what.media) : undefined; // prettier-ignore
            const larger = seen && file ? dotsAt(item, its, { kind: item.what.kind, ...seen }, file, FRAMES[project.frame], seen.pane) : 1; // prettier-ignore
            soft.hidden = larger <= SOFT;
            if (!soft.hidden) soft.textContent = `Here it is ${larger.toFixed(1)} times as large as it was made, and will look soft.`; // prettier-ignore
          },
        };
      });
      shows((project) => {
        show(project, zoomsOf(seenOf(project, id)!));
        lit(begin, onclip.on?.darkens === true && !onclip.on.one);
      });
    },
  };
}
