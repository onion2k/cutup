/** Finding the silences in what is chosen, or in all that is said where nothing is, which are shown on it in the timeline before anything is cut. */
import { cutAll, cuttable, silencesIn, spokenIn, USUAL_HUSH, withPair, type Hush, type Span } from '../core/silences';
import { findItem } from '../core/edits';
import { lengthAfter } from '../core/outcome';
import { RATE, type Item, type Project } from '../core/project';
import { canBeHeard } from '../core/tools';
import { idsOf } from './choosing';
import type { Editor } from './editor';
import { button, group, numberRow, type Row } from './rows';
import { lasting } from './scale';

export interface Hushing {
  /** Shows the silences of what is chosen, or cuts them where they are on show. */
  press(): void;
  /** What of an item would be cut, while that is on show. */
  marks(item: Item): readonly Span[];
  /** Which items it is on for, if any. */
  readonly on: string | undefined;
  /** Shows the silences of all that is said, whatever is chosen. */
  all(): void;
  /** The rows for these, or a button that has them shown. */
  rows(ids: readonly string[], add: (...all: HTMLElement[]) => void, row: <T>(row: Row<T>, value: (project: Project) => T) => void): void; // prettier-ignore
}

export function createHushing(
  editor: Editor,
  {
    loud,
    changed,
    say,
    tell,
    done,
  }: {
    /** How loud a file is at each of its frames, once all of it is known. */
    loud: (media: string) => Float32Array | undefined;
    changed: () => void;
    say: (words: string) => void;
    tell: (words: string) => void;
    /** Says what was done, with a way back from it. */
    done: (words: string) => void;
  },
): Hushing {
  /** Which are searched, and what was chosen as that began. Whoever chooses something else is done with it. */
  let on: { readonly ids: readonly string[]; readonly chosen: string } | undefined;
  let hush = USUAL_HUSH;
  const found = new Map<
    string,
    { readonly by: string; readonly loud: Float32Array; readonly spans: readonly Span[] }
  >();

  const chosen = () =>
    editor.chosen && editor.chosen.kind !== 'item' ? editor.chosen.id : idsOf(editor.chosen).join();
  const open = () => (on && on.chosen === chosen() ? on.ids.filter((id) => itemOf(id)) : []);
  /** Nothing where it is still being listened to. */
  const spansOf = (item: Item): readonly Span[] | undefined => {
    const its = 'media' in item.what ? loud(item.what.media) : undefined;
    if (!its) return undefined;
    const by = JSON.stringify([item.what, item.lasts, hush]);
    // It is asked for with each small picture that is drawn.
    let had = found.get(item.id);
    if (had?.by !== by || had.loud !== its) found.set(item.id, (had = { by, loud: its, spans: silencesIn(item, its, hush) })); // prettier-ignore
    return cuttable(editor.project, withPair(editor.project, item.id), had.spans);
  };
  const itemOf = (id: string) => findItem(editor.project, id)?.item;
  /** Those of all of them, by item, or nothing while any is being listened to. */
  const spansIn = (ids: readonly string[]): ReadonlyMap<string, readonly Span[]> | undefined => {
    const all = new Map<string, readonly Span[]>();
    for (const id of ids) {
      const spans = spansOf(itemOf(id)!);
      if (!spans) return undefined;
      all.set(id, spans);
    }
    return all;
  };
  const many = (all: ReadonlyMap<string, readonly Span[]>) => {
    const spans = [...all.values()].flat();
    const frames = spans.reduce((sum, { from, to }) => sum + to - from, 0);
    const clips = [...all.values()].filter((one) => one.length).length;
    return `${spans.length === 1 ? '1 silence' : `${spans.length} silences`}${all.size > 1 && clips ? ` in ${clips} of ${all.size} clips` : ''}, ${lasting(frames)} in all`; // prettier-ignore
  };
  const none = (all: ReadonlyMap<string, readonly Span[]>) => [...all.values()].every((one) => !one.length);
  const show = (ids: readonly string[]) => {
    found.clear();
    on = ids.length ? { ids, chosen: chosen() } : undefined;
    changed();
  };
  const cut = () => {
    const spans = spansIn(open());
    if (!spans) return tell('It is still being listened to.');
    if (none(spans)) return tell('There is no silence in it to cut.');
    const words = many(spans);
    const before = editor.project;
    if (!editor.edit((from) => cutAll(from, spans))) return tell('There is no room for so many pieces. A longer silence to look for finds fewer.'); // prettier-ignore
    show([]);
    done(`${words}, cut.${lengthAfter(before, editor.project)}`);
  };
  const begin = (ids: readonly string[]) => {
    tell('');
    show(ids);
    const spans = spansIn(ids);
    say(spans ? many(spans) : 'Listening');
  };

  return {
    press() {
      if (open().length) return cut();
      const { project } = editor;
      const ids = idsOf(editor.chosen);
      if (!ids.length) return this.all();
      // One and its sound, taken off it, are the same silences.
      const pairs = new Set<string>();
      const its = ids.filter((id) => {
        if (pairs.has(id) || !canBeHeard(project, itemOf(id)!)) return false;
        withPair(project, id).forEach((one) => pairs.add(one));
        return true;
      });
      if (!its.length) return tell('Choose something with sound in it to find its silences.');
      begin(its);
    },
    all() {
      const ids = spokenIn(editor.project).map(({ id }) => id);
      if (!ids.length) return tell('Nobody says anything in the video yet, so there is no silence to find.');
      editor.choose(undefined);
      begin(ids);
    },
    marks: (item) => (open().includes(item.id) ? (spansOf(item) ?? []) : []),
    get on() {
      return open().join() || undefined;
    },
    rows(ids, add, row) {
      if (!open().length) {
        const heard = ids.filter((id) => canBeHeard(editor.project, itemOf(id)!)).length;
        if (heard)
          add(button(heard > 1 ? 'Find the silences in all of them' : 'Find the silences', () => this.press()));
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
      cutting.classList.add('strong');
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
          button('Leave them', () => show([])),
        ),
      );
      add(part);
      row({ element: count, show: (words: string) => (count.textContent = words) }, () => {
        const spans = spansIn(open());
        cutting.disabled = !spans || none(spans);
        return spans ? (none(spans) ? 'There are none like this.' : many(spans)) : 'Listening…';
      });
      part.prepend(title, count);
    },
  };
}
