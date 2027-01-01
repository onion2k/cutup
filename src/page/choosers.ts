/**
 * The transitions, or the effects, in the place of the details: they are for what is chosen, and opened from what is said of it.
 * They stay as one after another is tried, and go as soon as something else is chosen, or they would be put on that.
 */
import type { Editor } from './editor';

export type Choice = 'transitions' | 'effects';
export interface Choosers {
  open(choice: Choice): void;
  /** Sees to it that what is open is still for what is chosen. */
  show(): void;
}
/** `turned` is told once one is open, for its pictures to be drawn, and `lead` has the details in sight, on a phone as well. */
export function createChoosers(editor: Editor, turned: () => void, lead: () => void): Choosers {
  const panels = document.getElementById('panels')!;
  const details = document.getElementById('details-panel')!;
  let whose: string | undefined;
  const close = () => {
    delete panels.dataset.choosing;
    whose = undefined;
  };
  const back = () => {
    const was = panels.dataset.choosing;
    close();
    // What was just put on is what there is to be set.
    if (was === 'effects') [...details.querySelectorAll('.part')].at(-1)?.scrollIntoView({ block: 'nearest' });
    details.querySelector<HTMLElement>(`[data-opens="${was}"]`)?.focus({ preventScroll: true });
  };
  for (const one of panels.querySelectorAll<HTMLElement>('.chooser')) {
    one.querySelector('.back')!.addEventListener('click', back);
    one.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      back();
    });
  }
  return {
    open(choice) {
      lead();
      panels.dataset.choosing = choice;
      whose = editor.chosen?.id;
      const panel = document.getElementById(`${choice}-panel`)!;
      panel.scrollTop = 0;
      panel.querySelector<HTMLElement>('.back')!.focus({ preventScroll: true });
      turned();
    },
    show() {
      if (panels.dataset.choosing && (whose === undefined || editor.chosen?.id !== whose)) close();
    },
  };
}
