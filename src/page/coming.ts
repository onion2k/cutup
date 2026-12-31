/** The rows that say how words come on, which a card has in its details and all captions have in their panel. */
import { COMING, wayOf, WAYS } from '../core/appearing';
import { RATE, type Appearing, type By, type Project } from '../core/project';
import { choiceRow, numberRow, selectRow, type Row } from './rows';

const NAMES = [['letter', 'Letter'], ['word', 'Word'], ['all', 'All the text']] as const satisfies readonly (readonly [By, string])[]; // prettier-ignore

export function comingRows({
  now,
  set,
  settle,
  row,
}: {
  now: (project: Project) => Appearing | undefined;
  /** `doing` is what makes many changes of one drag one step back. */
  set: (changes: Partial<Appearing> | 'none', doing?: string) => void;
  settle: () => void;
  /** Puts a row in, with how it finds what it is to show. */
  row: <T>(row: Row<T>, value: (project: Project) => T) => void;
}): void {
  const ways = [['', 'None'], ...Object.entries(WAYS).map(([id, { name }]) => [id, name])] as [string, string][];
  row(
    selectRow('Text animation', (id) => set(id ? { id } : 'none')),
    (from) => {
      const id = now(from)?.id ?? '';
      // One of a newer version is named as it is, or it would look as if there were none.
      return { now: id, all: id && !wayOf(id) ? [...ways, [id, id] as const] : ways };
    },
  );
  /** What there is to say only of words that do come. */
  const only = <T>({ element, show }: Row<T>, value: (one: Appearing) => T, then?: (one: Appearing) => void) =>
    row<Appearing | undefined>(
      {
        element,
        show(one) {
          element.hidden = !one;
          if (!one) return;
          show(value(one));
          then?.(one);
        },
      },
      now,
    );
  const bys = choiceRow('Animate by', NAMES, (by) => set({ by }));
  only(bys, ({ by }) => by, ({ id }) => {
    const sudden = !!wayOf(id)?.sudden;
    const all = bys.element.querySelectorAll('button')[2]!;
    all.disabled = sudden;
    all.title = sudden ? 'A typewriter writes by the letter or the word' : '';
  }); // prettier-ignore
  only(numberRow('Takes', { least: COMING.least / RATE, most: COMING.most / RATE, step: 1 / RATE, unit: 's', settle, words: 'From the first of them to the last being in its place', set: (to) => set({ lasts: Math.round(to * RATE) }, 'coming') }), ({ lasts }) => lasts / RATE); // prettier-ignore
}
