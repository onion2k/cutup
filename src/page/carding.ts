/** The cards as they are worked on: the buttons that put one in, and the rows in the details that say what is on it. */
import { cardOf, cardsIn, type Title } from '../core/cards';
import { isThroughout, wayOf } from '../core/appearing';
import { moreOf } from '../core/figures';
import { bestOf } from '../core/going';
import {
  addCard,
  appearAlike,
  enoughOf,
  findItem,
  idOf,
  isDrawn,
  lengthen,
  setAppears,
  setLeaves,
  setTitle,
} from '../core/edits';
import { readMap, unknownIn } from '../core/mapped';
import { hadFrom } from '../core/pack';
import { overlapAt, type Media, type Project } from '../core/project';
import { comingRows, leavingRows } from './coming';
import type { Editor } from './editor';
import { fold } from './folds';
import { labellingRow } from './labelling';
import type { CardPictures } from './looks';
import { button, group, selectRow, textRow, type Row } from './rows';

/** Puts a button for each card that is on offer in `held`, as what it gives is called. Whoever presses one is taken to it. */
export function createCardButtons(
  held: HTMLElement,
  editor: Editor,
  { frame, go, edited, say, fileOf }: { fileOf: (media: string) => File | undefined; frame: () => number; go: (frame: number) => void; edited: () => void; say: (words: string) => void }, // prettier-ignore
): () => void {
  const named = (id: string) => cardOf({ style: id }, editor.project.pack).name;
  const put = (id: string) => () => {
    const { chosen } = editor;
    const layer = editor.project.layers.find((one) => one.id === chosen?.id || one.items.some((its) => its.id === chosen?.id)); // prettier-ignore
    const done = editor.edit((from) => addCard(from, id, frame(), layer?.id), { choose: (next) => ({ kind: 'item', id: idOf(next) }) }); // prettier-ignore
    say(done ? `${named(id)} was added. What it says is in the details.` : 'There is no room for it.');
    if (!done || editor.chosen?.kind !== 'item') return;
    const { items, i, item } = findItem(editor.project, editor.chosen.id)!;
    // Once it has wholly come, or it could not be read yet.
    const way = item.what.kind === 'title' ? (item.what.appears?.id ?? '') : '';
    go(item.at + (isThroughout(way) ? bestOf(way, item.lasts) : overlapAt(items, i)));
    edited();
  };
  // Those that are drawn in the style of any pack are shown as they will look, as their names alone say little of that.
  const [more, grid] = [fold('Charts, lists and more', 'cards'), document.createElement('div')];
  grid.className = 'pictured';
  more.append(grid);
  let pictures: Promise<CardPictures> | undefined;
  const drawMore = () => {
    if (!more.open) return;
    pictures ??= import('./looks').then(({ createCardPictures }) =>
      createCardPictures(grid, fileOf, (id) => put(id)()),
    );
    void pictures.then((its) => its.show(editor.project));
  };
  more.addEventListener('toggle', drawMore);
  let shown = '';
  return () => {
    const { pack } = editor.project;
    const all = cardsIn(editor.project).filter((id) => cardOf({ style: id }, pack) !== moreOf(id)).map((id) => [id, named(id)] as const); // prettier-ignore
    drawMore();
    // Made again only where they are others, or whoever is on one would lose their place.
    if (shown === (shown = JSON.stringify(all))) return;
    held.querySelector('.choices')?.remove();
    held.append(group(...all.map(([id, name]) => button(name, put(id)))), more);
  };
}

/** The rows of one card. `row` puts each in, with how it finds what it is to show. */
export function cardRows(
  editor: Editor,
  id: string,
  title: Title,
  row: <T>(row: Row<T>, value: (project: Project) => T) => void,
  add: (...all: HTMLElement[]) => void,
  /** Puts what is wanted a few times only on the page of settings, under a name. */
  away: (name: string, rows: () => void) => void,
  /** Pictures that the pack has and the project does not yet, and a way to have one. */
  more: {
    readonly pictures: () => readonly { readonly id: string; readonly name: string }[];
    readonly take: (id: string) => Promise<string | undefined>;
    readonly fileOf: (media: string) => File | undefined;
    /** Has a file be the picture on a card. */
    readonly choose: (id: string, file: File) => void;
    /** Plays the words of a card as they come. */
    /** As its words come, or as they leave. */
    readonly watch: (id: string, leaves?: boolean) => void;
    readonly say: (words: string) => void;
  },
): void {
  const settle = () => editor.settle();
  const now = (from: Project): Title => {
    const { what } = findItem(from, id)!.item;
    return what.kind === 'title' ? what : title;
  };
  const card = cardOf(title, editor.project.pack);
  const names = new Set(card.lines.map(({ name }) => name));
  const files = (from: Project, kind: Media['kind'], none: string) =>
    [['', none], ...from.media.filter((one) => one.kind === kind).map((one) => [one.id, one.name])] as [string, string][]; // prettier-ignore
  const lists = card.lines.some(({ list }) => list);
  const how = card.figure && moreOf(title.style)?.how;
  if (names.has('text') || how)
    row(textRow(lists ? 'Credits' : how ? 'What it shows' : 'Title', { lines: lists || how ? 7 : 3, settle, set: (text) => editor.edit((from) => setTitle(from, id, { text }), { doing: `${id} text` }) }), (from) => now(from).text); // prettier-ignore
  if (lists || how) {
    const said = document.createElement('p');
    said.textContent = how || 'A line each, such as Filmed by: Ada. An empty line begins a new part, and a line with no colon at its start is what that part is called.'; // prettier-ignore
    add(said);
  }
  if (card.figure?.kind === 'map') {
    const lost = document.createElement('p');
    lost.setAttribute('role', 'status');
    add(lost);
    row({ element: lost, show: (all: readonly string[]) => {
      lost.hidden = !all.length;
      lost.textContent = all.length ? `${unknownIn(all)} Look at how ${all.length > 1 ? 'they are' : 'it is'} spelled, or type the latitude and longitude, such as 51.5, -0.1: ${all[0]}.` : '';
    } }, (from) => readMap(now(from).text).lost); // prettier-ignore
  }
  if (card.figure?.kind === 'labels')
    row(labellingRow(editor, id, { now: () => now(editor.project), fileOf: more.fileOf, choose: (file) => more.choose(id, file) }), now); // prettier-ignore
  for (const [name, words] of Object.entries(card.asks))
    row(textRow(words, { settle, set: (text) => editor.edit((from) => setTitle(from, id, { words: { [name]: text } }), { doing: `${id} ${name}` }) }), (from) => now(from).words?.[name] ?? ''); // prettier-ignore
  if (card.picture) {
    // One that is only in the pack is brought first, and is known here by its id there.
    const theirs = 'pack ';
    const pick = async (value: string) => {
      const picture = value.startsWith(theirs) ? await more.take(value.slice(theirs.length)) : value;
      if (picture !== undefined) editor.edit((from) => setTitle(from, id, { picture }));
    };
    const all = (from: Project) => {
      const had = Object.keys(from.pack?.from ? hadFrom(from, from.pack.from.id) : {});
      const rest = more.pictures().filter((one) => !had.includes(one.id));
      return [
        ...files(from, 'image', 'None'),
        ...rest.map((one) => [`${theirs}${one.id}`, one.name] as [string, string]),
      ];
    };
    row(
      selectRow('Picture', (value) => void pick(value)),
      (from) => ({ now: now(from).picture ?? '', all: all(from) }),
    );
  }
  const short = document.createElement('p');
  short.setAttribute('role', 'status');
  short.textContent = 'This card is over before all of its words are in their place, or have left it. Have them come or go sooner, or the card be longer.'; // prettier-ignore
  const fast = document.createElement('p');
  fast.setAttribute('role', 'status');
  fast.textContent = 'This goes by faster than most people can read it.';
  const longer = group(
    button('Give it more time', () => {
      if (editor.edit((from) => lengthen(from, id))) more.watch(id);
      else more.say('There is no room for this card to be longer.');
    }),
  );
  const others = button('Same on every card', () => {
    const done = editor.edit((from) => appearAlike(from, id));
    more.say(done ? 'The words of every card come and go like these.' : 'Those of every card do already.');
  });
  const watch = button('Watch it', () => more.watch(id, !now(editor.project).appears));
  const both = group(watch, others);
  add(short, fast, longer);
  // A little faster than most would like is no fault.
  row({ element: fast, show: (is: boolean) => (fast.hidden = longer.hidden = !is) }, (from) =>
    (enoughOf(from, id) ?? 0) * 0.8 > findItem(from, id)!.item.lasts); // prettier-ignore
  row({ element: short, show: (is: boolean) => (short.hidden = !is) }, (from) => {
    const { items, i, item } = findItem(from, id)!;
    const { appears, leaves } = now(from);
    if (isThroughout(appears?.id ?? '')) return false;
    const takes = (one: typeof appears) => (one && wayOf(one.id) ? one.lasts - (one.gone ?? 0) : 0);
    const room = item.lasts - overlapAt(items, i) - overlapAt(items, i + 1);
    return takes(appears) + takes(leaves) > (leaves ? room : item.lasts - overlapAt(items, i));
  });
  away('Text animation', () => {
    comingRows({
      ...{ settle, row, now: (from) => now(from).appears, throughout: true, builds: !!card.figure },
      set(changes, doing) {
        const done = editor.edit((from) => setAppears(from, id, changes), doing ? { doing: `${id} ${doing}` } : {});
        // One that is dragged is watched once it is let go of.
        if (done && !doing && changes !== 'none') more.watch(id);
      },
    });
    // What is drawn from its text has no words that go by themselves.
    if (!card.figure)
      leavingRows({
        ...{ settle, row, appears: (from) => now(from).appears, now: (from) => now(from).leaves },
        set(changes, doing) {
          const done = editor.edit((from) => setLeaves(from, id, changes), doing ? { doing: `${id} ${doing}` } : {});
          if (done && !doing && changes !== 'none') more.watch(id, true);
        },
      });
    add(both);
    row({ element: both, show: ([some, many]: readonly [boolean, boolean]) => {
      [watch.hidden, others.hidden] = [!some, !many];
      both.hidden = !some && !many;
    } }, (from) => {
      const titles = from.layers.flatMap(({ items }) => items.flatMap(({ what }) => what.kind === 'title' && !isDrawn(from, what) ? [what] : []));
      const its = ({ appears, leaves }: Title) => JSON.stringify([appears, leaves]);
      return [!!(now(from).appears ?? now(from).leaves), !card.figure && titles.some((one) => its(one) !== its(now(from)))] as const;
    }); // prettier-ignore
  });
}
