/** The picture of a labelled card in the details, with a dot for each name that is moved to what it points at, by the mouse, a finger or the arrows. */
import type { Title } from '../core/cards';
import { setTitle } from '../core/edits';
import { pointedTo, readLabels } from '../core/labelled';
import type { Editor } from './editor';
import type { Row } from './rows';

/** How far an arrow moves one, in hundredths of the picture, and with Shift. */
const [STEP, LEAP] = [1, 10];

export function labellingRow(
  editor: Editor,
  id: string,
  {
    now,
    fileOf,
    choose,
  }: {
    now: () => Title;
    fileOf: (media: string) => File | undefined;
    /** Has a file be the picture on the card. */
    choose: (file: File) => void;
  },
): Row<Title> {
  const element = document.createElement('div');
  element.className = 'labelling';
  const [held, picture] = [document.createElement('div'), document.createElement('img')];
  held.className = 'held';
  picture.alt = '';
  picture.draggable = false;
  held.append(picture);
  const [pick, said, box] = [document.createElement('label'), document.createElement('span'), document.createElement('input')]; // prettier-ignore
  pick.className = 'button';
  Object.assign(box, { type: 'file', accept: 'image/*' });
  box.addEventListener('change', () => {
    const [file] = box.files ?? [];
    box.value = '';
    if (file) choose(file);
  });
  pick.append(said, box);
  element.append(held, pick);

  const point = (nth: number, across: number, down: number) =>
    editor.edit((from) => setTitle(from, id, { text: pointedTo(now().text, nth, across, down) }), { doing: `${id} dot ${nth}` }); // prettier-ignore
  const dots: HTMLButtonElement[] = [];
  const made = (nth: number) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.textContent = String(nth + 1);
    dot.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      event.preventDefault();
      dot.focus();
      dot.setPointerCapture(event.pointerId);
    });
    dot.addEventListener('pointermove', (event) => {
      if (!dot.hasPointerCapture(event.pointerId)) return;
      const { left, top, width, height } = held.getBoundingClientRect();
      point(nth, (100 * (event.clientX - left)) / width, (100 * (event.clientY - top)) / height);
    });
    dot.addEventListener('lostpointercapture', () => editor.settle());
    dot.addEventListener('keydown', (event) => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      const { across, down } = readLabels(now().text).labels[nth]!;
      const far = event.shiftKey ? LEAP : STEP;
      point(nth, across + by[0]! * far, down + by[1]! * far);
      editor.settle();
    });
    held.append(dot);
    return dot;
  };
  let shown: File | undefined;
  return {
    element,
    show({ text, picture: on }) {
      const file = on === undefined ? undefined : fileOf(on);
      held.hidden = !file;
      said.textContent = file ? 'Another picture…' : 'Choose a picture…';
      if (file && file !== shown) {
        const from = URL.createObjectURL(file);
        picture.onload = picture.onerror = () => URL.revokeObjectURL(from);
        picture.src = from;
      }
      shown = file;
      const { labels } = readLabels(text);
      while (dots.length > labels.length) dots.pop()!.remove();
      while (dots.length < labels.length) dots.push(made(dots.length));
      labels.forEach(({ says, across, down }, i) => {
        const dot = dots[i]!;
        [dot.style.left, dot.style.top] = [`${across}%`, `${down}%`];
        dot.setAttribute('aria-label', `Where ${says || `label ${i + 1}`} points: ${Math.round(across)} across, ${Math.round(down)} down`); // prettier-ignore
      });
    },
  };
}
