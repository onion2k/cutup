/**
 * Layouts on the page: a small picture of each to press in the details of a clip, what is heard of several, and the sides of
 * the part that one lies in as numbers, for whoever does not drag them on the picture. Whether what is dragged there is the
 * part or the clip within it is said here too, and is nothing of the project.
 */
import { change, findItem } from '../core/edits';
import { canLayOut, hasRim, isLayout, LAYOUT_NAMES, LAYOUTS, layoutOf, layOut, membersOf, setSide, sidesOf, whyNot, type LayoutId, type Side } from '../core/panes'; // prettier-ignore
import { FRAMES, type Pane, type Project } from '../core/project';
import { canBeHeard } from '../core/tools';
import type { Editor } from './editor';
import { button, group, numberRow, type Row } from './rows';

export interface Layouts {
  /** Whether the clip is moved in its part, and not the part itself. */
  inside(id: string): boolean;
  rows(
    id: string,
    add: (...all: HTMLElement[]) => void,
    away: (name: string, rows: () => void) => void,
    row: <T>(row: Row<T>, value: (project: Project) => T) => void,
    shows: (show: (project: Project) => void) => void,
  ): void;
}

const SIDES = { left: 'Left side', right: 'Right side', top: 'Top side', bottom: 'Bottom side' } as const;
export function createLayouts(
  editor: Editor,
  { pick, again, say, tell }: { pick: (place: string) => void; again: () => void; say: (words: string) => void; tell: (words: string) => void }, // prettier-ignore
): Layouts {
  let inside: string | undefined;
  /** A small picture of one: its parts as they lie in the shape on show. */
  const draw = (held: HTMLElement, id: LayoutId | 'none', { frame }: Project) => {
    const { width, height } = FRAMES[frame];
    const long = 34 / Math.max(width, height);
    [held.style.width, held.style.height] = [`${width * long}px`, `${height * long}px`];
    const parts: readonly Pane[] = id === 'none' ? [{ x: 0, y: 0, wide: 1, high: 1 }] : id === 'reveal' ? [{ x: 0, y: 0, wide: 1, high: 1 }, { x: 0.5, y: 0, wide: 0.5, high: 1 }] : LAYOUTS[id].places[frame]; // prettier-ignore
    held.replaceChildren(
      ...parts.map((pane, i) => {
        const part = document.createElement('i');
        const { x, y, wide, high } = pane;
        [part.style.left, part.style.top, part.style.width, part.style.height] = [x, y, wide, high].map((one) => `${one * 100}%`) as [string, string, string, string]; // prettier-ignore
        if (i && (id === 'reveal' || hasRim(pane))) part.className = 'over';
        return part;
      }),
    );
  };
  return {
    inside: (id) => inside === id,
    rows(id, add, away, row, shows) {
      if (!canLayOut(findItem(editor.project, id)!.item)) return;
      if (inside !== id) inside = undefined;
      const set = (to: LayoutId | 'none') => {
        const why = whyNot(editor.project, id, to);
        if (why) return tell(why);
        inside = undefined;
        // One that is empty may go, and then it is the clip it was beside that is worked on.
        const [first] = membersOf(editor.project, id);
        const choose = (next: Project) => {
          const its = findItem(next, id) ? id : first!.id;
          return findItem(next, its) ? ({ kind: 'item', id: its } as const) : undefined;
        };
        if (editor.edit((from) => layOut(from, id, to), { choose }))
          say(to === 'none' ? 'One clip fills the picture' : LAYOUT_NAMES[to]);
      };
      const held = document.createElement('fieldset');
      held.className = 'layouts';
      const legend = document.createElement('legend');
      legend.textContent = 'Layout';
      const which = document.createElement('span');
      legend.append(' ', which);
      held.append(legend);
      const all = (['none', ...Object.keys(LAYOUT_NAMES)] as (LayoutId | 'none')[]).map((to) => {
        const one = button('', () => set(to));
        const name = to === 'none' ? 'One clip' : LAYOUT_NAMES[to];
        one.title = name;
        one.setAttribute('aria-label', name);
        const picture = document.createElement('span');
        one.append(picture);
        held.append(one);
        return { to, one, picture };
      });
      // The pictures say little by themselves, so the name of each is there as it is come to, and that of its own otherwise.
      const names = () => {
        const [near] = all.filter(({ one }) => one.matches(':hover, :focus-visible'));
        which.textContent =
          (near ?? all.find(({ one }) => one.getAttribute('aria-pressed') === 'true'))?.one.title ?? '';
      };
      for (const event of ['pointerover', 'pointerleave', 'focusin', 'focusout']) held.addEventListener(event, names);
      const empties = (project: Project) => membersOf(project, id).filter(({ what, id: its }) => what.kind === 'empty' && its !== id); // prettier-ignore
      const fills = button('', () => pick(empties(editor.project)[0]!.id));
      fills.className = 'strong';
      const within = button('Move the clip inside its part', () => {
        inside = inside === id ? undefined : id;
        again();
        show(editor.project);
      });
      const silent = document.createElement('p');
      const hears = button('Hear this one instead', () => {
        const ids = membersOf(editor.project, id).map((one) => one.id);
        editor.edit((from) => ids.reduce((so, its) => change(so, its, { volume: its === id ? 1 : 0 }), from));
        say('The others are silent now');
      });
      const heard = group(silent, hears);
      add(held, fills, within, heard);
      let drawn = '';
      const show = (project: Project) => {
        const now = layoutOf(project, id);
        for (const { to, one, picture } of all) {
          one.setAttribute('aria-pressed', String(to === now));
          if (drawn !== project.frame) draw(picture, to, project);
        }
        names();
        drawn = project.frame;
        const [more] = empties(project);
        fills.hidden = !more;
        fills.textContent = `Add the ${isLayout(now) && now === 'reveal' ? 'clip that is shown after' : 'next clip'}`;
        const { item } = findItem(project, id)!;
        const pane = item.panes?.[project.frame];
        // One whose part is all of the frame is moved as any other is.
        within.hidden = !pane || (pane.wide === 1 && pane.high === 1) || item.what.kind === 'empty';
        if (inside === id) within.setAttribute('aria-pressed', 'true');
        // As a button that is one of several to choose from has no line round it.
        else within.removeAttribute('aria-pressed');
        const isSilent = item.volume === 0 && canBeHeard(project, { ...item, volume: 1 });
        heard.hidden = now === 'none' || !isSilent;
        silent.textContent = 'This clip is silent in the layout.';
      };
      shows(show);
      away('Its part of the picture', () => {
        const rows = (Object.keys(SIDES) as Side[]).map((side) => {
          const pane = (from: Project) => findItem(from, id)?.item.panes?.[from.frame];
          const one = numberRow(SIDES[side], { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, settle: () => editor.settle(), set: (to) => editor.edit((from) => setSide(from, id, side, to), { doing: `${id} ${side}` }) }); // prettier-ignore
          row(one, (from) => sidesOf(pane(from) ?? { x: 0, y: 0, wide: 1, high: 1 })[side]);
          return one.element;
        });
        const set = rows[0]!.parentElement!;
        shows((from) => (set.hidden = !findItem(from, id)!.item.panes));
      });
    },
  };
}
