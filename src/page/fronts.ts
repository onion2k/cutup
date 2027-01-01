/**
 * What stands before a row of the timeline: its name, the button that mutes it where it has sound, and the one that folds it to a
 * strip, or unfolds it.
 */
/** On a phone its button would be wider than the name has room for, and there is the whole page to go down. */
export const canFold = (): boolean => !matchMedia('(max-width: 899px)').matches;

export interface Front {
  readonly element: HTMLElement;
  /** Says whose it is, whether that is folded, and whether it is muted, where it has any sound. */
  show(words: string, shut: boolean, muted?: boolean): void;
}

const LOUD = '<path d="M3 8v4h3l4 3.500v-11L6 8z" />';
const ICONS = {
  on: `${LOUD}<path d="M13 7.500a3.500 3.500 0 0 1 0 5M15 5.500a6.400 6.400 0 0 1 0 9" />`,
  off: `${LOUD}<path d="m13 8 4 4M17 8l-4 4" />`,
};

export function createFront(head: HTMLElement, press: () => void, mute?: () => void): Front {
  const mutes = document.createElement('button');
  [mutes.className, mutes.type] = ['icon mutes', 'button'];
  mutes.addEventListener('click', (event) => {
    event.stopPropagation();
    mute?.();
  });
  let drawn = '';
  const [element, folds] = [document.createElement('div'), document.createElement('button')];
  [element.className, folds.className, folds.type] = ['front', 'icon folds', 'button'];
  // Written here and nowhere else.
  folds.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>';
  folds.addEventListener('click', (event) => {
    // What is under it in the timeline is not meant by this, and what is chosen stays so.
    event.stopPropagation();
    press();
  });
  element.append(head, ...(mute ? [mutes] : []), folds);
  return {
    element,
    show(words, shut, muted) {
      mutes.hidden = muted === undefined;
      const icon = ICONS[muted ? 'off' : 'on'];
      // Written here and nowhere else, and only where it is another.
      if (icon !== drawn) mutes.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${(drawn = icon)}</svg>`;
      mutes.title = muted ? `Hear ${words} again` : `Mute ${words} while you edit. It is still in what you export.`;
      mutes.setAttribute('aria-label', `Mute ${words}`);
      mutes.setAttribute('aria-pressed', String(!!muted));
      element.classList.toggle('muted', !!muted);
      element.classList.toggle('shut', shut);
      folds.title = shut ? `Unfold ${words}` : `Fold ${words}`;
      folds.setAttribute('aria-label', `Row of ${words}`);
      folds.setAttribute('aria-expanded', String(!shut));
    },
  };
}
