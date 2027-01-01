/**
 * Says at the top whether the project is kept, and where. Nothing else tells whoever works on it that it is there in this browser
 * and nowhere else, or that a video is not a project that can be gone on with.
 */
import type { Keeping } from './keeping';

/** How long it may take before it is said that it does, in milliseconds. Each change is kept in less, and would only flicker. */
const PATIENCE = 1000;
const WORDS = { saved: 'Saved on this device', saving: 'Saving…', lost: 'Not saved' } as const;

/** `backup` has a file of all of it be downloaded, and says what became of that. */
export function createSaved({ backup }: { readonly backup: () => Promise<string> }): { show(keeping: Keeping): void } {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [sign, words, dialog, about, said] = [find<HTMLButtonElement>('is-saved'), find('is-saved-words'), find<HTMLDialogElement>('saved'), find('saved-about'), find('saved-said')]; // prettier-ignore
  const makes = find<HTMLButtonElement>('backup');
  let now: Keeping | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shown: keyof typeof WORDS | 'none' | undefined;

  const write = (state: keyof typeof WORDS | 'none') => {
    if (shown !== state) {
      shown = state;
      sign.hidden = state === 'none';
      sign.dataset.state = state;
      if (state !== 'none') words.textContent = WORDS[state];
    }
    if (!now || !dialog.open) return;
    const at = now.when && new Date(now.when).toLocaleTimeString(undefined, { timeStyle: 'short' });
    about.textContent =
      state === 'lost'
        ? 'This project could not all be kept in this browser, and may be gone once the page is closed. Download a backup.'
        : `Your project is kept in this browser as you work.${at ? ` The last change was at ${at}.` : ''}`;
  };
  const show = (keeping: Keeping) => {
    now = keeping;
    const { state } = keeping;
    if (state !== 'saving') {
      clearTimeout(timer);
      timer = undefined;
      write(state);
    } else if (shown !== 'saving') {
      // The first time there is nothing it could go on saying.
      if (shown === undefined || shown === 'none') write('saving');
      else timer ??= setTimeout(() => now?.state === 'saving' && write('saving'), PATIENCE);
    }
  };

  sign.addEventListener('click', () => {
    said.textContent = '';
    dialog.showModal();
    if (shown) write(shown);
  });
  find('saved-close').addEventListener('click', () => dialog.close());
  makes.addEventListener('click', () => {
    makes.disabled = true;
    said.textContent = 'Making the file…';
    void backup()
      .catch((error: unknown) => {
        console.warn(error);
        return 'The backup could not be made.';
      })
      .then((words) => {
        said.textContent = words;
        makes.disabled = false;
        makes.focus();
      });
  });
  find('saved-all').addEventListener('click', () => {
    dialog.close();
    find('projects').click();
  });
  return { show };
}
