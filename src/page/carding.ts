/** The cards as they are worked on: the buttons that put one in, and the rows in the details that say what is on it. */
import { ALWAYS, CARD_IDS, cardOf, CARDS, type CardId, type Title } from '../core/cards';
import { addCard, findItem, idOf, setPack, setTitle } from '../core/edits';
import { FONTS, hadFrom, offered, packOf, type Font } from '../core/pack';
import { overlapAt, type Media, type Project } from '../core/project';
import type { Editor } from './editor';
import { button, group, heading, selectRow, textRow, type Row } from './rows';

/** Puts a button for each card there is in `held`. Whoever presses one is taken to it. What it gives shows those
 * that are on offer. */
export function createCardButtons(
  held: HTMLElement,
  editor: Editor,
  { frame, go, edited, say }: { frame: () => number; go: (frame: number) => void; edited: () => void; say: (words: string) => void }, // prettier-ignore
): () => void {
  const put = (id: CardId) => () => {
    const { chosen } = editor;
    const layer = editor.project.layers.find((one) => one.id === chosen?.id || one.items.some((its) => its.id === chosen?.id)); // prettier-ignore
    const done = editor.edit((from) => addCard(from, id, frame(), layer?.id), { choose: (next) => ({ kind: 'item', id: idOf(next) }) }); // prettier-ignore
    say(done ? `${CARDS[id].name} was added. What it says is in the details.` : 'There is no room for it.');
    if (!done || editor.chosen?.kind !== 'item') return;
    const { items, i, item } = findItem(editor.project, editor.chosen.id)!;
    // Once it has wholly come, or it could not be read yet.
    go(item.at + overlapAt(items, i));
    edited();
  };
  const buttons = CARD_IDS.map((id) => [id, button(CARDS[id].name, put(id))] as const);
  held.append(group(...buttons.map(([, one]) => one)));
  return () => {
    const { cards } = offered(editor.project);
    for (const [id, one] of buttons) one.hidden = !!cards && !cards.has(id);
  };
}

const FACES: Readonly<Record<Font, string>> = { heading: 'Title font', body: 'Text font', label: 'Label font' };

/** The rows of one card. `row` puts each in, with how it finds what it is to show. */
export function cardRows(
  editor: Editor,
  id: string,
  title: Title,
  row: <T>(row: Row<T>, value: (project: Project) => T) => void,
  add: (...all: HTMLElement[]) => void,
  /** Pictures that the pack has and the project does not yet, and a way to have one. */
  more: {
    readonly pictures: () => readonly { readonly id: string; readonly name: string }[];
    readonly take: (id: string) => Promise<string | undefined>;
  },
): void {
  const settle = () => editor.settle();
  const now = (from: Project): Title => {
    const { what } = findItem(from, id)!.item;
    return what.kind === 'title' ? what : title;
  };
  const card = cardOf(title);
  const names = new Set(card.lines.map(({ name }) => name));
  const files = (from: Project, kind: Media['kind'], none: string) =>
    [['', none], ...from.media.filter((one) => one.kind === kind).map((one) => [one.id, one.name])] as [string, string][]; // prettier-ignore
  if (names.has('text'))
    row(textRow('Title', { lines: true, settle, set: (text) => editor.edit((from) => setTitle(from, id, { text }), { doing: `${id} text` }) }), (from) => now(from).text); // prettier-ignore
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
  add(heading('On every card', 'Typed once, for all the cards of this project.'));
  for (const [name, words] of Object.entries(ALWAYS))
    if (names.has(name))
      row(textRow(words, { settle, set: (text) => editor.edit((from) => setPack(from, { always: { [name]: text } }), { doing: `always ${name}` }) }), (from) => packOf(from).always[name] ?? ''); // prettier-ignore
  for (const font of FONTS)
    if (card.lines.some((line) => line.font === font))
      row(selectRow(FACES[font], (media) => editor.edit((from) => setPack(from, { fonts: { [font]: media } }))), (from) => ({ now: packOf(from).fonts[font] ?? '', all: files(from, 'font', 'This device’s own') })); // prettier-ignore
}
