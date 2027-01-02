/** Arrows, circles, boxes and lines on a clip: the buttons that begin one, their rows in the details, and each on the picture, by `onclip.ts`. */
import { layersAt } from '../core/at';
import { idOf } from '../core/edits';
import { seenOf } from '../core/recordings';
import { addMark, canMark, drawnSo, endsOf, isLine, MARKS, marksSeen, pressed, removeMark, setMark, wholeAt, WIDTHS, type MarkChange } from '../core/marks'; // prettier-ignore
import { packOf, type Colour } from '../core/pack';
import { LONGEST, MOST_MARKS, RATE, type Item, type Mark, type Project } from '../core/project';
import type { Ends, Spot } from '../core/spots';
import type { Editor } from './editor';
import { createRows, headOf, lit, type OnClip } from './onclip';
import { button, choiceRow, group, numberRow } from './rows';
import { spoken } from './scale';

/** What each is called, and what is said as it is to be drawn. */
const CALLED: Readonly<Record<Mark['kind'], readonly [name: string, hint: string]>> = {
  arrow: ['Arrow', 'Drag to what it is to point at'],
  circle: ['Circle', 'Drag over what it is to go round'],
  box: ['Box', 'Drag over what it is to go round'],
  underline: ['Underline', 'Drag along under it'],
};
const COLOUR_NAMES: Readonly<Record<Colour, string>> = { accent: 'Accent', second: 'Second', subject: 'Subject', ink: 'Ink', paper: 'Paper' }; // prettier-ignore
const WIDE_NAMES: Readonly<Record<keyof typeof WIDTHS, string>> = { thin: 'Thin', usual: 'Usual', thick: 'Thick' };
/** What the keyboard begins a line with. */
const BEGINS: Partial<Record<Mark['kind'], Ends>> = { arrow: [[0.3, 0.7], [0.5, 0.5]], underline: [[0.3, 0.5], [0.7, 0.5]] }; // prettier-ignore
/** How near to one a press is on it, in pixels of the frame. */
const NEAR = 18;

export interface Marking {
  /** Has one changed that is there, on the picture. */
  open(id: string, mark: string): void;
  /** Opens the one that is pressed on the picture at a place in the frame, where there is one. */
  press(item: string, at: Spot): boolean;
  rows(id: string, add: (...all: HTMLElement[]) => void, shows: (show: (project: Project) => void) => void): void;
}

export function createMarking(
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
): Marking {
  // prettier-ignore
  const itemOf = (id: string): Item | undefined => seenOf(editor.project, id);
  const markOf = (project: Project, id: string, mark: string) => seenOf(project, id)?.marks?.find((one) => one.id === mark); // prettier-ignore
  /** The one whose rows are all there. */
  let picked: string | undefined;
  const pick = (mark: string) => {
    picked = mark;
  };
  const looksOf = (kind: Mark['kind']) => ({
    line: isLine(kind) ? ([kind === 'arrow' ? 'Where it comes from' : 'Where it begins', kind === 'arrow' ? 'What it points at' : 'Where it ends'] as const) : undefined, // prettier-ignore
    ...(BEGINS[kind] ? { begins: BEGINS[kind] } : {}),
    holds: (ends: Ends) => !!endsOf(kind, ends),
  });
  const draw = (id: string, kind: Mark['kind']) => {
    const item = itemOf(id);
    if (!item || !canMark(item)) return;
    const marks = item.marks ?? [];
    if (marks.length >= MOST_MARKS) return tell(`One clip can have no more than ${MOST_MARKS}. Remove one first.`);
    const into = frame() - item.at;
    if (into < 0 || into >= item.lasts) return tell('The line is not on this clip. Go to where it is to be seen.');
    const [name, hint] = CALLED[kind];
    onclip.open({
      ...{ id, name: `Draw ${kind === 'arrow' || kind === 'underline' ? 'an' : 'a'} ${name.toLowerCase()}`, hint },
      ...looksOf(kind),
      now: () => undefined,
      seen: (project, [from, to]) => drawnSo(project, id, frame(), { kind, from, to }),
      put([from, to]) {
        const line = frame();
        editor.edit((project) => addMark(project, id, line, { kind, from, to }));
        const made = markOf(editor.project, id, idOf(editor.project));
        if (!made) return tell('There is no room for it here. Go to another moment of it.');
        pick(made.id);
        onclip.close();
        const at = itemOf(id)!.at;
        say(`${name} from ${spoken(at + made.at)} to ${spoken(at + made.at + made.lasts)}`);
        // Where all of it is there to see.
        go(at + wholeAt(made));
      },
    });
  };

  return {
    open(id, mark) {
      const item = itemOf(id);
      const its = markOf(editor.project, id, mark);
      if (!item || !its) return;
      pick(mark);
      const line = frame() - item.at;
      const [from, to] = [Math.max(0, wholeAt(its)), Math.min(item.lasts - 1, its.at + its.lasts - 1)];
      onclip.open(
        {
          ...{ id, one: mark, name: CALLED[its.kind][0] },
          hint: isLine(its.kind) ? 'Drag it, or one of its ends' : 'Drag it, or one of its corners',
          ...looksOf(its.kind),
          now: (project) => {
            const now = markOf(project, id, mark);
            return now && [now.from, now.to];
          },
          change: (from, ends) => setMark(from, id, mark, { ends }),
        },
        item.at + Math.max(0, Math.min(to, Math.max(from, line))),
      );
    },
    press(id, at) {
      const item = itemOf(id);
      if (!item?.marks) return false;
      const all = layersAt(editor.project, frame()).flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to]));
      const shapes = all.find((one) => one.item === id)?.marks ?? [];
      const its = pressed(item.marks, frame() - item.at, shapes, at, NEAR);
      if (its) this.open(id, its.id);
      return !!its;
    },
    rows(id, add, shows) {
      const held = document.createElement('div');
      held.className = 'zooms';
      const begins = MARKS.map((kind) => [kind, button(CALLED[kind][0], () => draw(id, kind))] as const);
      const [all, legend] = [document.createElement('fieldset'), document.createElement('legend')];
      all.className = 'points';
      legend.textContent = 'Point at something';
      all.append(legend, group(...begins.map(([, one]) => one)));
      add(all, held);
      const show = createRows(held, (mark) => {
        const edit = (doing: string, to: MarkChange) => editor.edit((from) => setMark(from, id, mark, to), { doing: `${mark} ${doing}` }); // prettier-ignore
        const { element, box, all } = headOf({
          open: () => this.open(id, mark),
          play() {
            const { at, lasts } = itemOf(id)!;
            const its = markOf(editor.project, id, mark)!;
            watch(at + Math.max(0, its.at - RATE / 2), at + Math.min(lasts, its.at + its.lasts + RATE / 2) - 1);
          },
          remove() {
            const { kind } = markOf(editor.project, id, mark)!;
            editor.edit((from) => removeMark(from, id, mark));
            say(`${CALLED[kind][0]} taken out`);
            begins[0]![1].focus({ preventScroll: true });
          },
        });
        const seconds = (name: string, least: number, set: (to: number) => MarkChange) =>
          numberRow(name, { least, most: LONGEST / RATE, step: 1 / RATE, unit: 's', slider: false, settle: () => editor.settle(), set: (to) => edit(name, set(Math.round(to * RATE))) }); // prettier-ignore
        const from = seconds('Comes at', 0, (to) => ({ at: to }));
        const long = seconds('For', 1 / RATE, (to) => ({ to: itemOf(id)!.at + markOf(editor.project, id, mark)!.at + to })); // prettier-ignore
        const colours = Object.keys(COLOUR_NAMES) as Colour[];
        const colour = choiceRow('Colour', colours.map((one) => [one, COLOUR_NAMES[one]] as const), (to) => void (edit('colour', { colour: to }), editor.settle())); // prettier-ignore
        const dots = [...colour.element.querySelectorAll('button')].map((one) => {
          const dot = document.createElement('span');
          dot.className = 'swatch';
          one.prepend(dot);
          return dot;
        });
        const wide = choiceRow('Line', (Object.keys(WIDTHS) as (keyof typeof WIDTHS)[]).map((one) => [one, WIDE_NAMES[one]] as const), (to) => void (edit('wide', { wide: to }), editor.settle())); // prettier-ignore
        const more = document.createElement('div');
        more.className = 'zooms';
        more.append(from.element, long.element, colour.element, wide.element);
        element.append(group(...all), more);
        return {
          element,
          show(project, nth) {
            const item = seenOf(project, id)!;
            const its = item.marks!.find((one) => one.id === mark)!;
            const name = `${CALLED[its.kind][0]} ${nth + 1}`;
            element.setAttribute('aria-label', name);
            box.textContent = name;
            box.title = 'Goes there, and has it on the picture to be changed';
            lit(box, onclip.on?.one === mark);
            more.hidden = picked !== mark;
            from.show((item.at + its.at) / RATE);
            long.show(its.lasts / RATE);
            colour.show(its.colour ?? 'accent');
            wide.show(its.wide ?? 'usual');
            const { colours: now } = packOf(project);
            dots.forEach((dot, i) => (dot.style.background = now[colours[i]!]));
          },
        };
      });
      shows((project) => {
        const all = marksSeen(seenOf(project, id)!);
        if (!all.some((one) => one.id === picked)) picked = all.length === 1 ? all[0]!.id : undefined;
        show(project, all);
        const name = onclip.on?.one ? undefined : onclip.on?.hint;
        for (const [kind, one] of begins) lit(one, name !== undefined && !!onclip.on!.name.endsWith(` ${CALLED[kind][0].toLowerCase()}`)); // prettier-ignore
      });
    },
  };
}
