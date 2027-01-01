/** What stands before a row of the timeline: its name, and the button that folds the row to a strip, or unfolds it. */
/** On a phone its button would be wider than the name has room for, and there is the whole page to go down. */
export const canFold = (): boolean => !matchMedia('(max-width: 899px)').matches;

export interface Front {
  readonly element: HTMLElement;
  /** Says whose it is, and whether that is folded. */
  show(words: string, shut: boolean): void;
}

export function createFront(head: HTMLElement, press: () => void): Front {
  const [element, folds] = [document.createElement('div'), document.createElement('button')];
  [element.className, folds.className, folds.type] = ['front', 'icon folds', 'button'];
  // Written here and nowhere else.
  folds.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>';
  folds.addEventListener('click', (event) => {
    // What is under it in the timeline is not meant by this, and what is chosen stays so.
    event.stopPropagation();
    press();
  });
  element.append(head, folds);
  return {
    element,
    show(words, shut) {
      element.classList.toggle('shut', shut);
      folds.title = shut ? `Unfold ${words}` : `Fold ${words}`;
      folds.setAttribute('aria-label', `Row of ${words}`);
      folds.setAttribute('aria-expanded', String(!shut));
    },
  };
}
