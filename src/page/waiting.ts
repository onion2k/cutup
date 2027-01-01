/**
 * What is said over the picture where an empty place is: what was to be there, and a way to put it there. It is in the page
 * and never in a frame, or it could be in a video that is exported. Each says it in the part of the frame that is its own.
 */
import { waitingIn } from '../core/backdrop';
import type { Editor } from './editor';
import { button } from './rows';

export interface Waiting {
  show(): void;
  /** The place that something let go of over the picture is for. */
  at(spot: { readonly clientX: number; readonly clientY: number }): string | undefined;
}
interface Its {
  readonly element: HTMLElement;
  readonly words: HTMLElement;
  readonly adds: HTMLButtonElement;
}
export function createWaiting(editor: Editor, frame: () => number, pick: (place: string) => void): Waiting {
  const held = document.getElementById('waiting')!;
  const all: Its[] = [];
  const make = (): Its => {
    const [element, words] = [document.createElement('div'), document.createElement('p')];
    const adds = button('', () => pick(element.dataset.place!));
    element.append(words, adds);
    return { element, words, adds };
  };
  return {
    show() {
      const places = waitingIn(editor.project, frame());
      held.hidden = !places.length;
      for (const { element } of all.splice(places.length)) element.remove();
      places.forEach(({ item: { id, shot: of, what, panes, effects }, pane }, i) => {
        const its = (all[i] ??= make());
        const { element, words, adds } = its;
        if (!element.isConnected) held.append(element);
        element.dataset.place = id;
        const part = (value: number) => `${value * 100}%`;
        const at = [part(pane.x), part(pane.y), part(pane.wide), part(pane.high)];
        (['left', 'top', 'width', 'height'] as const).forEach((side, k) => (element.style[side] = at[k]!));
        // Beside another of the same shot its words would say what is there already.
        const laidOut = !!panes || effects.length > 0;
        const shot = laidOut ? undefined : editor.project.script?.find((one) => one.id === of);
        const [says, adding] = [shot?.says || shot?.like || shot?.sees || (laidOut ? '' : 'This place is empty'), what.kind === 'empty' && what.of === 'image' ? 'Add a picture' : 'Add a clip']; // prettier-ignore
        words.hidden = !says;
        if (words.textContent !== says) words.textContent = says;
        if (adds.textContent !== adding) adds.textContent = adding;
      });
    },
    at({ clientX, clientY }) {
      const over = held.hidden ? [] : all.filter(({ element }) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        return left <= clientX && clientX < right && top <= clientY && clientY < bottom;
      }); // prettier-ignore
      return over.at(-1)?.element.dataset.place;
    },
  };
}
