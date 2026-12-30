/** Finding the silences in what is chosen, which are shown on it in the timeline before anything is cut. */
import { cutAway, cuttable, silencesIn, USUAL_HUSH, withPair, type Hush, type Span } from '../core/silences';
import { findItem } from '../core/edits';
import { RATE, type Item, type Project } from '../core/project';
import { canBeHeard } from '../core/tools';
import type { Editor } from './editor';
import { button, group, numberRow, type Row } from './rows';
import { lasting } from './scale';

export interface Hushing {
  /** Shows the silences of what is chosen, or cuts them where they are on show. */
  press(): void;
  /** What of an item would be cut, while that is on show. */
  marks(item: Item): readonly Span[];
  /** Which item it is on for. */
  readonly on: string | undefined;
  rows(id: string, add: (...all: HTMLElement[]) => void, row: <T>(row: Row<T>, value: (project: Project) => T) => void): void; // prettier-ignore
}

export function createHushing(
  editor: Editor,
  {
    loud,
    changed,
    say,
    tell,
  }: {
    /** How loud a file is at each of its frames, once all of it is known. */
    loud: (media: string) => Float32Array | undefined;
    changed: () => void;
    say: (words: string) => void;
    tell: (words: string) => void;
  },
): Hushing {
  let on: string | undefined;
  let hush = USUAL_HUSH;
  let found: { readonly by: string; readonly loud: Float32Array; readonly spans: readonly Span[] } | undefined;

  const open = () => (on !== undefined && editor.chosen?.kind === 'item' && editor.chosen.id === on ? on : undefined);
  /** Nothing where it is still being listened to. */
  const spansOf = (item: Item): readonly Span[] | undefined => {
    const its = 'media' in item.what ? loud(item.what.media) : undefined;
    if (!its) return undefined;
    const by = JSON.stringify([item.what, item.lasts, hush]);
    // It is asked for with each small picture that is drawn.
    if (found?.by !== by || found.loud !== its) found = { by, loud: its, spans: silencesIn(item, its, hush) };
    return cuttable(editor.project, withPair(editor.project, item.id), found.spans);
  };
  const itemOf = (id: string) => findItem(editor.project, id)?.item;
  const many = (spans: readonly Span[]) => {
    const frames = spans.reduce((sum, { from, to }) => sum + to - from, 0);
    return `${spans.length === 1 ? '1 silence' : `${spans.length} silences`}, ${lasting(frames)} in all`;
  };
  const show = (id: string | undefined) => {
    on = id;
    changed();
  };
  const cut = () => {
    const id = open();
    const item = id && itemOf(id);
    const spans = item && spansOf(item);
    if (!item || !spans) return tell('It is still being listened to.');
    if (!spans.length) return tell('There is no silence in it to cut.');
    const words = many(spans);
    if (!editor.edit((from) => cutAway(from, withPair(from, item.id), spans))) return tell('There is no room for so many pieces. A longer silence to look for finds fewer.'); // prettier-ignore
    tell('');
    say(`${words}, cut`);
    show(undefined);
  };

  return {
    press() {
      if (open()) return cut();
      const { chosen, project } = editor;
      const item = chosen?.kind === 'item' ? itemOf(chosen.id) : undefined;
      if (!item || !canBeHeard(project, item)) return tell('Choose something with sound in it to find its silences.');
      tell('');
      show(item.id);
      const spans = spansOf(item);
      say(spans ? many(spans) : 'Listening');
    },
    marks: (item) => (item.id === open() ? (spansOf(item) ?? []) : []),
    get on() {
      return open();
    },
    rows(id, add, row) {
      if (open() !== id) {
        add(button('Find the silences', () => this.press()));
        return;
      }
      const part = document.createElement('div');
      part.className = 'part';
      part.setAttribute('role', 'group');
      part.setAttribute('aria-label', 'Silences');
      const title = document.createElement('h3');
      title.textContent = 'Silences';
      const count = document.createElement('p');
      count.setAttribute('role', 'status');
      part.append(title, count);
      const cutting = button('Cut them out', cut);
      const of = (
        name: string,
        key: keyof Hush,
        words: string,
        more: { least: number; most: number; step: number; unit: string; shown: number },
      ) => {
        // prettier-ignore
        const one = numberRow(name, { ...more, words, settle() {}, set: (to) => {
          hush = { ...hush, [key]: key === 'level' ? to : Math.round(to) };
          changed();
        } }); // prettier-ignore
        row(one, () => hush[key]);
        part.append(one.element);
      };
      const seconds = { step: 1, unit: 's', shown: 1 / RATE };
      of('Quieter than', 'level', 'Of how loud it usually gets', { least: 0.01, most: 0.5, step: 0.01, unit: '%', shown: 100 }); // prettier-ignore
      of('Longer than', 'least', 'Shorter ones are left as they are', { least: 3, most: 90, ...seconds });
      of('Left at each end', 'spare', 'So that no word is cut short', { least: 0, most: 30, ...seconds });
      part.append(
        group(
          cutting,
          button('Leave them', () => show(undefined)),
        ),
      );
      add(part);
      row({ element: count, show: (words: string) => (count.textContent = words) }, () => {
        const item = itemOf(id);
        const spans = item && spansOf(item);
        cutting.disabled = !spans?.length;
        return spans ? (spans.length ? many(spans) : 'There are none like this.') : 'Listening…';
      });
      part.prepend(title, count);
    },
  };
}
