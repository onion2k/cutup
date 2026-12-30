/** Which pack a project goes by, as it is said wherever a project is: its name, with its colours beside it. */
import type { Project } from '../core/project';
import { wornBy, type Worn } from './kept';

const NONE = 'No pack';

/** The colours are only to be seen, as they say nothing that the name does not. */
export function wearing(worn: Worn | undefined): HTMLElement[] {
  const name = document.createElement('span');
  [name.className, name.textContent] = ['pack', worn?.name ?? NONE];
  if (!worn) return [name];
  const [before, colours] = [document.createElement('span'), document.createElement('span')];
  [before.className, before.textContent, colours.className] = ['unseen', 'Pack: ', 'colours'];
  colours.setAttribute('aria-hidden', 'true');
  for (const colour of worn.colours) {
    const one = document.createElement('i');
    one.style.background = colour;
    colours.append(one);
  }
  return [colours, before, name];
}

/** Has a button say it of the project that is open. */
export function createWearing(button: HTMLButtonElement): { show(project: Project): void } {
  let last: Project['pack'] | null = null;
  return {
    show({ pack }) {
      if (pack === last) return;
      last = pack;
      const worn = wornBy(pack);
      button.replaceChildren(...wearing(worn));
      button.title = worn ? `${worn.name} is the pack of this project` : 'Choose a pack';
    },
  };
}
