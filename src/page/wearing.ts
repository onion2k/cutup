/** How a project is known wherever one is listed: by its picture, and by the pack it goes by, with its colours beside its name. */
import type { Project } from '../core/project';
import { wornBy, type Listed, type Worn } from './kept';
import type { Store } from './store';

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

/** The picture of a project that is listed, or its place where there is none. */
export function faceOf(store: Store | undefined, { picture }: Listed): HTMLElement {
  const box = document.createElement('span');
  box.className = 'face';
  if (picture)
    void store?.file(picture, 'picture').then((file) => {
      if (!file) return;
      const image = new Image();
      image.onload = image.onerror = () => URL.revokeObjectURL(image.src);
      [image.alt, image.src] = ['', URL.createObjectURL(file)];
      box.append(image);
    });
  return box;
}
