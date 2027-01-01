/**
 * What has to do with a video being in several shapes: whether something is placed in all of them or in the one on show
 * alone, in which it lies by itself, and the row of all of them under the picture.
 */
import { setFrame, type Change } from '../core/edits';
import type { Fit, FrameId, Item, Project } from '../core/project';
import { laid, placedAt } from '../core/motion';
import { asOthers, isAlone } from '../core/shapes';
import type { Editor } from './editor';
import { button } from './rows';
import type { Sizes } from './sizes';
import type { Stage } from './stage';

export interface Shaping {
  /** Places an item as it is to be where the line is, in the shape on show alone where that is what is wanted. */
  readonly place: (project: Project, id: string, changes: Change) => Project;
  /** Has it lie in the middle of the frame, whole or filling it. */
  readonly lay: (project: Project, id: string, fit: 'whole' | Fit) => Project;
  /** What the details say of where an item lies by itself, and how each is shown. */
  rows(id: string, find: (project: Project) => Item): { readonly all: readonly HTMLElement[]; readonly show: (project: Project) => void }; // prettier-ignore
  show(): void;
  /** What the row is drawn on, while it is there. For the tests. */
  readonly stage: Stage | undefined;
}

export function createShaping(
  editor: Editor,
  {
    say,
    tell,
    ...around
  }: {
    readonly fileOf: (media: string) => Blob | undefined;
    readonly frame: () => number;
    readonly plays: () => boolean;
    readonly say: (words: string) => void;
    readonly tell: (words: string) => void;
  },
): Shaping {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [only, every, held] = [find('only'), find('every'), find('sizes')];
  /** What each is called where one is chosen, without its numbers. */
  const shapes = [...find<HTMLSelectElement>('frame').options].map(({ value, text }) => [value as FrameId, text.split(',')[0]!] as const); // prettier-ignore
  let alone = false;
  only.addEventListener('click', () => {
    alone = !alone;
    only.setAttribute('aria-pressed', String(alone));
  });

  let open = false;
  let sizes: Sizes | undefined;
  every.addEventListener('click', () => {
    open = !open;
    every.setAttribute('aria-pressed', String(open));
    held.hidden = !open;
    if (!open) {
      sizes?.close();
      sizes = undefined;
      return;
    }
    import('./sizes')
      .then(({ createSizes }) => {
        // It may have been closed meanwhile, or closed and opened again.
        if (!open || sizes) return;
        const press = (shape: FrameId) => void editor.edit((from) => setFrame(from, shape));
        sizes = createSizes(held, { ...around, project: () => editor.project, shapes, press });
        sizes.show();
      })
      .catch((error: unknown) => {
        console.warn(error);
        tell('The formats could not be shown. Reload the page to try again.');
      });
  });

  return {
    place: (project, id, changes) => placedAt(project, id, changes, alone, around.frame()),
    lay: (project, id, fit) => laid(project, id, fit, alone, around.frame()),
    rows(id, item) {
      const note = document.createElement('p');
      const back = button('Place it as in the other formats', () => {
        editor.edit((from) => asOthers(from, id, from.frame));
        say('It lies as in the other formats');
      });
      return {
        all: [note, back],
        show(project) {
          const its = item(project);
          const names = shapes.filter(([shape]) => isAlone(its, shape)).map(([, name]) => name);
          note.textContent = `Placed by itself in ${names.join(', ')}.`;
          note.hidden = !names.length;
          back.hidden = !isAlone(its, project.frame);
        },
      };
    },
    show: () => sizes?.show(),
    get stage() {
      return sizes?.stage;
    },
  };
}
