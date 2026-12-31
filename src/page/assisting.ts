/**
 * What whoever sits at the page sees of an assistant: a line at the top with the last thing it did and a way to take that back,
 * and under the page all that it did, what it last looked at, and the field that files are handed to it by. None of it is there
 * before an assistant has asked for something.
 */
import { button } from './rows';

export interface Assisting {
  show(): void;
  /** Says what was done. */
  log(words: string): void;
  /** Something can be taken back, until what this gives is called. */
  stepped(): () => void;
  /** The canvas that moments are drawn on, and what is on it now. */
  readonly sheet: HTMLCanvasElement;
  looked(words: string): void;
  /** What the canvas and the field are called, by which they are found. */
  readonly pictured: string;
  readonly field: string;
}
/** How many lines are kept. */
const MOST = 200;

export function createAssisting({
  undo,
  files,
}: {
  readonly undo: () => void;
  readonly files: (all: readonly File[]) => void;
}): Assisting {
  // prettier-ignore
  const [pictured, field] = ['What the assistant looked at', 'Files for the assistant'];
  const [bar, last, more] = [document.createElement('section'), document.createElement('p'), document.createElement('section')]; // prettier-ignore
  [bar.id, more.id, bar.hidden, more.hidden] = ['assistant', 'assistant-more', true, true];
  bar.setAttribute('aria-label', 'Assistant');
  more.setAttribute('aria-label', 'What the assistant did');
  last.setAttribute('role', 'status');
  last.textContent = 'An assistant is at work on this project.';
  const takes = button('Undo that', undo);
  takes.hidden = true;
  const sees = button('Show all of it', () => more.scrollIntoView({ block: 'start' }));
  bar.append(last, takes, sees);

  const [title, list, sheet, about] = [document.createElement('h2'), document.createElement('ol'), document.createElement('canvas'), document.createElement('p')]; // prettier-ignore
  title.textContent = 'What the assistant did';
  sheet.setAttribute('role', 'img');
  sheet.setAttribute('aria-label', pictured);
  sheet.hidden = true;
  const [label, input] = [document.createElement('label'), document.createElement('input')];
  [label.className, label.textContent] = ['button', field];
  Object.assign(input, { type: 'file', multiple: true });
  input.setAttribute('aria-label', field);
  input.addEventListener('change', () => {
    const all = [...(input.files ?? [])];
    input.value = '';
    if (all.length) files(all);
  });
  label.append(input);
  more.append(title, label, list, about, sheet);
  document.getElementById('app')!.querySelector('main')!.before(bar);
  document.getElementById('app')!.after(more);

  let steps = 0;
  return {
    ...{ sheet, pictured, field },
    show() {
      if (!bar.hidden) return;
      bar.hidden = more.hidden = false;
    },
    log(words) {
      const line = document.createElement('li');
      line.textContent = words;
      list.append(line);
      while (list.children.length > MOST) list.firstElementChild!.remove();
      last.textContent = `Assistant: ${words}`;
    },
    stepped() {
      steps++;
      takes.hidden = false;
      return () => {
        steps--;
        takes.hidden = !steps;
      };
    },
    looked(words) {
      sheet.hidden = false;
      about.textContent = words;
    },
  };
}
