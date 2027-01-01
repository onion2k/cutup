/** What is asked before the video is lined up: which cards come with it, with what that would do to what is there now. */
import { LONGEST, RATE } from '../core/project';
import { lengthAfter, outcomeOf } from '../core/outcome';
import { inOrder, lineUp } from '../core/shots';
import { missing } from '../core/tools';
import type { Editor } from './editor';
import { switchRow } from './rows';

const NAMES: Readonly<Record<string, string>> = { title: 'Add a title', credits: 'Add credits' };

/** Gives what opens it, with the cards there are none of to be added or left out until somebody says otherwise. */
export function createLining(editor: Editor, done: (words: string) => void): (cards: boolean) => void {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, asks, comes, go] = [find<HTMLDialogElement>('lining'), find('lining-cards'), find('lining-comes'), find<HTMLButtonElement>('lining-go')]; // prettier-ignore
  let cards: readonly string[] = [];
  const show = () => {
    const { project } = editor;
    const next = lineUp(project, { cards });
    go.disabled = next === project;
    const words =
      next !== project
        ? outcomeOf(project, next)
        : inOrder(project)
          ? ['All of it is where it belongs already.']
          : [`There is no room for all of it. A video can be ${LONGEST / RATE / 60} minutes at most.`];
    comes.replaceChildren(
      ...words.map((one) => {
        const line = document.createElement('li');
        line.textContent = one;
        return line;
      }),
    );
  };
  find('lining-close').addEventListener('click', () => dialog.close());
  go.addEventListener('click', () => {
    const before = editor.project;
    const moved = editor.edit((from) => lineUp(from, { cards }));
    dialog.close();
    if (moved) done(`The video is in the order of the script.${lengthAfter(before, editor.project)}`);
  });
  return (wanted) => {
    const none = missing(editor.project);
    cards = wanted ? none : [];
    asks.replaceChildren(
      ...none.map((style) => {
        const row = switchRow(NAMES[style]!, (is) => {
          cards = is ? [...cards, style] : cards.filter((one) => one !== style);
          show();
        });
        row.show(wanted);
        return row.element;
      }),
    );
    show();
    dialog.showModal();
  };
}
