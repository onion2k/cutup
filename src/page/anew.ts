/**
 * What is asked before a video is started from another: what of that one is to be in it. The new one is made beside it from
 * what is kept, as a copy is, so nothing of the first is ever opened or written.
 */
import { again, USUALLY, type Keeps } from '../core/again';
import { placesIn } from '../core/backdrop';
import { filesOf, type Kept } from './kept';
import { switchRow } from './rows';

const ROWS: readonly (readonly [keyof Keeps, string])[] = [
  ['music', 'Keep the music'],
  ['clips', 'Keep the clips'],
  ['pictures', 'Keep the pictures'],
  ['words', 'Keep the words'],
];

/** The same as it is kept for a new one, by another id and with no name, and how many places wait for something in it. */
export function begunFrom({ project, files }: Kept, id: string, keeps: Keeps): { kept: Kept; places: number } {
  const next = again(project, keeps);
  const its = filesOf(next, new Map(Object.entries(files)));
  return { kept: { id, name: '', changed: Date.now(), project: next, files: its }, places: placesIn(next).length };
}
export const waits = (places: number): string =>
  places ? `${places === 1 ? 'One place waits' : `${places} places wait`} for a clip. Files you add go in them, in order.` : ''; // prettier-ignore

/** Asks, and does it with what was chosen. */
export function askAnew(title: string, begin: (keeps: Keeps) => void): void {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, asks] = [find<HTMLDialogElement>('anew'), find('anew-keeps')];
  let keeps = USUALLY;
  find('anew-of').textContent = `${title} stays as it is.`;
  asks.replaceChildren(
    ...ROWS.map(([key, name]) => {
      const row = switchRow(name, (is) => (keeps = { ...keeps, [key]: is }));
      row.show(keeps[key]);
      return row.element;
    }),
  );
  find('anew-close').onclick = () => dialog.close();
  find('anew-go').onclick = () => {
    dialog.close();
    begin(keeps);
  };
  dialog.showModal();
}
