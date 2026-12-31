/** The rows of the details: a name, and what it is set by. Each shows what it is now without being made again. */
import { LONGEST_TEXT } from '../core/project';
import type { Editor } from './editor';

export interface Row<T> {
  readonly element: HTMLElement;
  readonly show: (value: T) => void;
}
let ids = 0;

/** A number: a slider and a box, or a box alone. `shown` is how many of what the box counts there are to one of it. */
export function numberRow(
  name: string,
  {
    least,
    most,
    step,
    unit = '',
    shown = 1,
    slider = true,
    words,
    set,
    clear,
    settle,
  }: {
    least: number;
    most: number;
    step: number;
    unit?: string;
    shown?: number;
    slider?: boolean;
    /** What it does, where the name alone does not say. */
    words?: string;
    set: (value: number) => void;
    /** The box was emptied, where it can have nothing in it. In any other its number comes back. */
    clear?: () => void;
    /** It is let go of. */
    settle: () => void;
  },
): Row<number | undefined> {
  const element = document.createElement('div');
  element.className = 'row';
  const [label, held, box, after] = ['label', 'span', 'input', 'span'].map((tag) => document.createElement(tag)) as [HTMLLabelElement, HTMLElement, HTMLInputElement, HTMLElement]; // prettier-ignore
  box.id = `row-${++ids}`;
  [label.htmlFor, label.textContent] = [box.id, name];
  held.className = 'unit';
  after.textContent = unit;
  if (words) element.title = words;
  Object.assign(box, { type: 'number', min: String(least * shown), max: String(most * shown), step: String(step * shown) }); // prettier-ignore
  held.append(box, ...(unit ? [after] : []));
  element.append(label, held);
  const digits = Math.max(0, Math.ceil(-Math.log10(step * shown) - 1e-9));
  let now: number | undefined = least;
  const show = (value: number | undefined) => {
    now = value;
    // What is being typed is left alone until it is finished.
    if (document.activeElement !== box || !typing) box.value = value === undefined ? '' : String(Number((value * shown).toFixed(digits))); // prettier-ignore
    if (range && value !== undefined) range.value = String(value);
  };
  let typing = false;
  box.addEventListener('keydown', (event) => {
    const { key } = event;
    const way = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0;
    // Where there is nothing yet there is no more or less of it, and the browser begins.
    if (way && !typing && now !== undefined) {
      // From what it is and not from what is shown, which is rounded, or a frame more could be no more at all.
      event.preventDefault();
      set(Math.max(least, Math.min(most, now + way * step)));
      settle();
      return;
    }
    // By the arrows it is changed at once, and by letters once they are all there.
    if (key !== 'Enter' && key !== 'Tab') typing = !key.startsWith('Arrow');
  });
  box.addEventListener('input', () => {
    if (!typing && box.value !== '') set(Math.max(least, Math.min(most, Number(box.value) / shown)));
  });
  box.addEventListener('change', () => {
    if (typing && box.value !== '') set(Math.max(least, Math.min(most, Number(box.value) / shown)));
    // What is no number reads as nothing too, and is not meant as that.
    if (box.value === '' && !box.validity.badInput) clear?.();
    typing = false;
    show(now);
    settle();
  });
  let range: HTMLInputElement | undefined;
  if (slider) {
    range = document.createElement('input');
    Object.assign(range, { type: 'range', min: String(least), max: String(most), step: String(step) });
    range.setAttribute('aria-label', name);
    range.addEventListener('input', () => set(Number(range!.value)));
    range.addEventListener('change', settle);
    element.append(range);
  }
  return { element, show };
}

/** Words, over several lines or in one. Each letter is there at once. */
export function textRow(
  name: string,
  {
    lines = 0,
    set,
    settle,
  }: {
    /** How many are in sight, where it can say several. */ lines?: number;
    set: (text: string) => void;
    settle: () => void;
  },
): Row<string> {
  const element = document.createElement('label');
  element.className = 'row typed';
  const [label, box] = [document.createElement('span'), document.createElement(lines ? 'textarea' : 'input')];
  label.textContent = name;
  box.maxLength = LONGEST_TEXT;
  if (box instanceof HTMLInputElement) box.type = 'text';
  else box.rows = lines;
  box.addEventListener('input', () => set(box.value));
  box.addEventListener('change', settle);
  element.append(label, box);
  return {
    element,
    show(text) {
      // Written again only where it is another, or whoever types would be sent to its end.
      if (box.value !== text) box.value = text;
    },
  };
}

/** One of as many as there are, which can come and go. */
export function selectRow(
  name: string,
  set: (value: string) => void,
): Row<{ readonly now: string; readonly all: readonly (readonly [value: string, words: string, under?: string])[] }> {
  const element = document.createElement('label');
  element.className = 'row typed';
  const [label, box] = [document.createElement('span'), document.createElement('select')];
  label.textContent = name;
  box.addEventListener('change', () => set(box.value));
  element.append(label, box);
  let made = '';
  return {
    element,
    show({ now, all }) {
      if (made !== (made = JSON.stringify(all))) {
        box.replaceChildren();
        for (const [value, words, under] of all) {
          // Those that say what they stand under are in a group of that name, with those just before them that do too.
          const last = box.lastElementChild;
          const held = under && last instanceof HTMLOptGroupElement && last.label === under ? last : under ? document.createElement('optgroup') : box; // prettier-ignore
          if (held instanceof HTMLOptGroupElement && held !== last) box.append(Object.assign(held, { label: under }));
          held.append(new Option(words, value));
        }
      }
      box.value = now;
    },
  };
}

export function switchRow(name: string, set: (is: boolean) => void, words?: string): Row<boolean> {
  const element = document.createElement('label');
  element.className = 'row';
  if (words) element.title = words;
  const [label, box] = [document.createElement('span'), document.createElement('input')];
  [label.textContent, box.type] = [name, 'checkbox'];
  box.addEventListener('change', () => set(box.checked));
  element.append(label, box);
  return { element, show: (is) => (box.checked = is) };
}

/** A few answers, all on show. */
export function choiceRow<T extends string>(
  name: string,
  all: readonly (readonly [T, string])[],
  set: (value: T) => void,
): Row<T | undefined> {
  // prettier-ignore
  const element = document.createElement('fieldset');
  const [legend, held] = [document.createElement('legend'), document.createElement('div')];
  legend.textContent = name;
  held.className = 'choices';
  const buttons = all.map(([value, words]) => {
    const one = button(words, () => set(value));
    held.append(one);
    return [value, one] as const;
  });
  element.append(legend, held);
  return {
    element,
    show: (now) => buttons.forEach(([value, one]) => one.setAttribute('aria-pressed', String(value === now))),
  };
}

export function colourRow(
  name: string,
  set: (colour: readonly [number, number, number]) => void,
  settle: () => void,
  words?: string,
): Row<readonly number[]> {
  // prettier-ignore
  const element = document.createElement('label');
  element.className = 'row';
  if (words) element.title = words;
  const [label, box] = [document.createElement('span'), document.createElement('input')];
  [label.textContent, box.type] = [name, 'color'];
  const part = (at: number) => parseInt(box.value.slice(at, at + 2), 16) / 255;
  box.addEventListener('input', () => set([part(1), part(3), part(5)]));
  box.addEventListener('change', settle);
  element.append(label, box);
  const two = (value: number) => Math.round(value * 255).toString(16).padStart(2, '0'); // prettier-ignore
  return { element, show: (all) => (box.value = `#${all.slice(0, 3).map(two).join('')}`) };
}

export function button(words: string, press: () => void): HTMLButtonElement {
  const made = document.createElement('button');
  [made.type, made.textContent] = ['button', words];
  made.addEventListener('click', press);
  return made;
}
export function heading(words: string, under = ''): HTMLElement {
  const [held, made, soft] = [document.createElement('div'), document.createElement('h2'), document.createElement('p')];
  [made.textContent, soft.textContent] = [words, under];
  held.append(made, ...(under ? [soft] : []));
  return held;
}
export function group(...all: HTMLElement[]): HTMLElement {
  const held = document.createElement('div');
  held.className = 'choices';
  held.append(...all);
  return held;
}

/** Writes what a box holds, where that is something else, and leaves the keyboard where the change was. */
export function write(box: HTMLTextAreaElement, text: string): void {
  const was = box.value;
  if (was === text) return;
  let same = 0;
  while (same < Math.min(was.length, text.length) && was.at(-1 - same) === text.at(-1 - same)) same++;
  box.value = text;
  if (document.activeElement === box) box.setSelectionRange(text.length - same, text.length - same);
}
/** Has the way back in a panel of texts be the project's, as the browser forgets its own each time a text is cut or joined. */
export function ownUndo(panel: HTMLElement, editor: Editor): void {
  panel.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || !/^[zy]$/i.test(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.shiftKey || event.key.toLowerCase() === 'y') editor.redo();
    else editor.undo();
  });
}
