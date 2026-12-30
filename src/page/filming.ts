/**
 * What was filmed for each shot of the script, under its words, and ways to put more there: files dropped on the shot, picked
 * from the device, or picked from those of the project. Under the script is what puts the whole video in its order.
 */
import { findItem } from '../core/edits';
import { LONGEST, overlapAt, RATE, type Item, type Project, type Shot } from '../core/project';
import { film, inOrder, itemsOf, lineUp } from '../core/shots';
import { itemName } from './choosing';
import type { Editor } from './editor';
import { button } from './rows';
import type { Around } from './voicing';

export interface FilmRow {
  readonly element: HTMLElement;
  show(shot: Shot, i: number): void;
}
export interface Filming {
  /** Of one shot, whose files are dropped on `on`. */
  row(id: string, on: HTMLElement): FilmRow;
  show(): void;
}

/** A project, a pack or a font is of no shot, and goes where all other files that are dropped do. */
const ELSEWHERE = /\.(cutup|cutuppack|zip|ttf|otf|woff2?)$/i;

export function createFilming(
  editor: Editor,
  around: Around,
  say: (words: string) => void,
  tell: (words: string) => void,
): Filming {
  const [lines, out] = [document.getElementById('line-up') as HTMLButtonElement, document.getElementById('out-of-order')!]; // prettier-ignore
  const place = (id: string) => (editor.project.script ?? []).findIndex((one) => one.id === id);
  /** Shows an item, once it has wholly come. */
  const goTo = (id: string) => {
    const found = findItem(editor.project, id);
    if (found) around.go(found.item.at + overlapAt(found.items, found.i));
  };
  /** Says where a file went, which is nowhere where its shot was taken out meanwhile. */
  const done = (id: string, media: string) => {
    const its = itemsOf(editor.project, id).findLast(({ what }) => 'media' in what && what.media === media);
    if (!its) return;
    goTo(its.id);
    say(`${itemName(editor.project, its)} is on the timeline, as shot ${place(id) + 1}`);
  };

  const take = async (id: string, files: readonly File[]) => {
    if (!files.length) return;
    tell('');
    let last = '';
    let gone = false;
    const { wrong } = await around.take(files, (project, media) => {
      // It is kept in the project all the same, as is what is in no shot.
      if (media.kind === 'font') return project;
      if (!project.script?.some((shot) => shot.id === id)) {
        gone = true;
        return project;
      }
      const next = film(project, id, media.id);
      if (next === project) return undefined;
      last = media.id;
      return next;
    });
    tell([wrong, gone ? 'Its shot is gone, so it is only in Files.' : ''].filter(Boolean).join(' '));
    if (last) done(id, last);
  };
  const pick = (id: string, media: string) => {
    tell('');
    if (editor.edit((from) => film(from, id, media))) done(id, media);
    else tell('There is no room for it in the video.');
  };

  lines.addEventListener('click', () => {
    const moved = editor.edit((from) => lineUp(from));
    tell(moved ? '' : `There is no room for all of it. A video can be ${LONGEST / RATE / 60} minutes at most.`);
    if (moved) say('The video is in the order of the script');
  });

  let shown: Project | undefined;
  return {
    show() {
      const { project } = editor;
      if (project === shown) return;
      shown = project;
      out.hidden = inOrder(project);
      lines.disabled = out.hidden && lineUp(project) === project;
    },
    row(id, on) {
      const element = document.createElement('div');
      [element.className, element.role] = ['film', 'group'];
      const [name, all, label, input, files] = [document.createElement('span'), document.createElement('span'), document.createElement('span'), document.createElement('input'), document.createElement('div')]; // prettier-ignore
      name.textContent = 'Clip';
      const adds = document.createElement('label');
      adds.className = 'button';
      label.textContent = 'Add clip';
      Object.assign(input, { type: 'file', accept: 'image/*,video/*,audio/*', multiple: true });
      adds.append(label, input);
      input.addEventListener('change', () => {
        const chosen = [...(input.files ?? [])];
        input.value = '';
        void take(id, chosen);
      });
      // Those that are here already are listed once they are asked for.
      files.className = 'from';
      const shut = (is: boolean) => {
        files.hidden = is;
        opens.setAttribute('aria-expanded', String(!is));
        if (is) files.replaceChildren();
      };
      const opens = button('From Files', () => {
        shut(!files.hidden);
        if (!files.hidden) list();
      });
      const usable = () => editor.project.media.filter(({ kind }) => kind === 'video' || kind === 'image');
      let listed = '';
      const list = () => {
        const all = usable();
        listed = all.map((one) => one.id).join();
        files.replaceChildren(
          ...all.map((media) => {
            const one = button(media.name, () => {
              shut(true);
              opens.focus();
              pick(id, media.id);
            });
            one.title = media.name;
            return one;
          }),
        );
      };
      opens.classList.add('own');
      shut(true);
      const held = document.createElement('div');
      held.append(all, adds, opens, files);
      element.append(name, held);
      all.className = 'filmed';

      let depth = 0;
      const over = (is: boolean) => {
        if (!is) depth = 0;
        on.classList.toggle('over', is);
      };
      const isFile = ({ dataTransfer }: DragEvent) => !!dataTransfer?.types.includes('Files');
      on.addEventListener('dragenter', (event) => {
        if (!isFile(event)) return;
        depth++;
        over(true);
      });
      on.addEventListener('dragleave', (event) => {
        if (isFile(event) && --depth <= 0) over(false);
      });
      on.addEventListener('drop', (event) => {
        over(false);
        const dropped = [...(event.dataTransfer?.files ?? [])];
        if (!dropped.length || dropped.some((one) => ELSEWHERE.test(one.name))) return;
        event.preventDefault();
        event.stopPropagation();
        void take(id, dropped);
      });

      let made = '';
      return {
        element,
        show(shot, i) {
          const { project } = editor;
          element.setAttribute('aria-label', `Clips of shot ${i + 1}`);
          input.setAttribute('aria-label', `Add a clip for shot ${i + 1}`);
          opens.setAttribute('aria-label', `Pick a file of the project for shot ${i + 1}`);
          const media = usable();
          opens.hidden = !media.length;
          if (!files.hidden && listed !== media.map((one) => one.id).join()) list();
          // A voice has a row of its own.
          const its = itemsOf(project, shot.id).filter(({ what }) => what.kind !== 'sound');
          const words = (one: Item) => itemName(project, one);
          if (made === (made = JSON.stringify([i, its.map((one) => [one.id, words(one)])]))) return;
          all.replaceChildren(
            ...its.map((one) => {
              const chip = button(words(one), () => {
                editor.choose({ kind: 'item', id: one.id });
                goTo(one.id);
              });
              chip.title = words(one);
              chip.setAttribute('aria-label', `Go to ${words(one)}, shot ${i + 1}`);
              return chip;
            }),
          );
        },
      };
    },
  };
}
