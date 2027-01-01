/** The rows that say how words come on, which a card and all captions have on the page of settings. */
import { canLeave, COMING, isByPieces, isThroughout, wayOf, WAYS } from '../core/appearing';
import { RATE, type Appearing, type By, type Project } from '../core/project';
import { choiceRow, numberRow, selectRow, type Row } from './rows';

const NAMES = [['letter', 'Letter'], ['word', 'Word'], ['all', 'All the text']] as const satisfies readonly (readonly [By, string])[]; // prettier-ignore

export function comingRows<From = Project>({
  now,
  set,
  settle,
  row,
  throughout = false,
  builds = false,
  follows = () => undefined,
}: {
  now: (from: From) => Appearing | undefined;
  /** `doing` is what makes many changes of one drag one step back. */
  set: (changes: Partial<Appearing> | 'none', doing?: string) => void;
  settle: () => void;
  /** Puts a row in, with how it finds what it is to show. */
  row: <T>(row: Row<T>, value: (from: From) => T) => void;
  /** Whether those are on offer that go on for as long as the words are there. */
  throughout?: boolean;
  /** Of a card that is drawn from its text, which builds up or does not. */
  builds?: boolean;
  /** Of captions that go by what is said: by which way words come where none is chosen, or `none` where they do not come. */
  follows?: (from: From) => string | undefined;
}): void {
  const some = (all: boolean) =>
    Object.entries(WAYS).filter(([id]) => isThroughout(id) === all && (id === 'build') === builds);
  const ways: [string, string, string?][] = [
    ['', 'None'],
    ...some(false).map(([id, { name }]): [string, string, string?] => throughout ? [id, name, 'As it comes in'] : [id, name]), // prettier-ignore
    ...(throughout ? some(true).map(([id, { name }]): [string, string, string] => [id, name, 'For as long as it is there']) : []), // prettier-ignore
  ];
  const way = selectRow('Text animation', (id) => set(id ? { id } : 'none'));
  row<{ readonly now: string; readonly follows: string | undefined }>(
    {
      element: way.element,
      show({ now, follows }) {
        // Words that are all there from the first have nothing to come by.
        way.element.hidden = follows === 'none';
        const usual = follows && wayOf(follows)?.name;
        const all = usual ? [['', `As usual, ${usual.toLowerCase()}`] as [string, string], ...ways.slice(1)] : ways;
        // One of a newer version is named as it is, or it would look as if there were none.
        way.show({ now, all: now && !wayOf(now) ? [...all, [now, now] as const] : all });
      },
    },
    (from) => ({ now: now(from)?.id ?? '', follows: follows(from) }),
  );
  /** What there is to say only of words that do come. */
  const only = <T>(
    { element, show }: Row<T>,
    value: (one: Appearing) => T,
    then?: (one: Appearing) => void,
    its?: (id: string) => boolean,
  ) =>
    row<Appearing | undefined>(
      {
        element,
        show(one) {
          element.hidden = !one || !(its ?? ((id) => !isThroughout(id)))(one.id);
          if (!one || element.hidden) return;
          show(value(one));
          then?.(one);
        },
      },
      // Each comes as it is said, and neither what comes at once nor for how long is for anyone to choose.
      (from) => (follows(from) ? undefined : now(from)),
    );
  const bys = choiceRow('Animate by', NAMES, (by) => set({ by }));
  only(bys, ({ by }) => by, ({ id }) => {
    const sudden = !!wayOf(id)?.sudden;
    const all = bys.element.querySelectorAll('button')[2]!;
    all.disabled = sudden;
    all.title = sudden ? 'A typewriter writes by the letter or the word' : '';
    // What moves all of the words as one has no use for it, nor has what is always by the word.
  }, (id) => isByPieces(id) && !wayOf(id)?.only); // prettier-ignore
  only(numberRow('Takes', { least: COMING.least / RATE, most: COMING.most / RATE, step: 1 / RATE, unit: 's', settle, words: 'From the first of them to the last being in its place', set: (to) => set({ lasts: Math.round(to * RATE) }, 'coming') }), ({ lasts }) => lasts / RATE); // prettier-ignore
}

/** The rows that say how the words of a card leave, which are there only where they do not move all through it. */
export function leavingRows<From = Project>({
  appears,
  now,
  set,
  settle,
  row,
}: {
  appears: (from: From) => Appearing | undefined;
  now: (from: From) => Appearing | undefined;
  set: (changes: Partial<Appearing> | 'none', doing?: string) => void;
  settle: () => void;
  row: <T>(row: Row<T>, value: (from: From) => T) => void;
}): void {
  const only = <T>({ element, show }: Row<T>, value: (one: Appearing | undefined) => T, always = false) =>
    row<readonly [boolean, Appearing | undefined]>(
      {
        element,
        show([stays, one]) {
          element.hidden = !stays || !(one || always);
          if (!element.hidden) show(value(one));
        },
      },
      (from) => [!isThroughout(appears(from)?.id ?? ''), now(from)],
    );
  const ways = [
    ['', 'Stay to the end'],
    ...Object.keys(WAYS).filter(canLeave).map((id) => [id, wayOf(id)!.goes!]),
  ] as [string, string][]; // prettier-ignore
  only(selectRow('As it leaves', (id) => set(id ? { id } : 'none')), (one) => ({ now: one?.id ?? '', all: one && !wayOf(one.id) ? [...ways, [one.id, one.id] as const] : ways }), true); // prettier-ignore
  only(selectRow('Leave by', (by) => set({ by: by as By })), (one) => ({ now: one!.by, all: NAMES.filter(([by]) => by !== 'all' || !wayOf(one!.id)?.sudden) })); // prettier-ignore
  only(numberRow('Leaving takes', { least: COMING.least / RATE, most: COMING.most / RATE, step: 1 / RATE, unit: 's', settle, words: 'From the first of them beginning to go to the last being gone', set: (to) => set({ lasts: Math.round(to * RATE) }, 'leaving') }), (one) => one!.lasts / RATE); // prettier-ignore
}
