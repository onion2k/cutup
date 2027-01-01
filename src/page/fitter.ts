/**
 * What is offered to whoever wrote a script without a thought to the plan: which of its shots would be the hook, the chapters
 * and the close. It can be taken as it is, changed first, or left, and is asked once. Nothing is done before that.
 */
import { begun, fitOf, fitted, isOffered, type Fit } from '../core/fitting';
import { letBe } from '../core/letting';
import { outlineOf } from '../core/outline';
import type { Project } from '../core/project';
import { runs } from '../core/script';
import type { Editor } from './editor';
import { button, group, selectRow, type Row } from './rows';

const NONE = 'none';
const numbers = (from: number, to: number) =>
  to === from ? 'None' : to - from === 1 ? `Shot ${to}` : `Shots ${from + 1} ${to - from === 2 ? 'and' : 'to'} ${to}`;

export interface Fitter {
  /** `calm` is whether what is under it may move, as nobody types there, or a whole script just came. Gives whether it has just come. */
  show(project: Project, wanted: boolean, calm: boolean): boolean;
}

export function createFitter(
  editor: Editor,
  { box, asks, say }: { readonly box: HTMLElement; /** Has it offered again. */ readonly asks: HTMLButtonElement; readonly say: (words: string) => void }, // prettier-ignore
): Fitter {
  const [title, about, list] = [document.createElement('h3'), document.createElement('p'), document.createElement('ol')]; // prettier-ignore
  title.textContent = 'Your shots, in the parts of the plan';
  about.className = 'soft';
  about.textContent = 'A suggestion, by how long they take to say. No shot is moved, and the plan stays as it is.'; // prettier-ignore
  /** That it was asked for, which goes before it having been left. */
  let asked = false;
  let adjusts = false;
  /** What somebody made of it, and the script that was made for. */
  let own: { readonly fit: Fit; readonly of: string } | undefined;
  let rows: readonly { readonly words: HTMLElement; readonly pick: Row<{ now: string; all: readonly (readonly [string, string])[] }> }[] = []; // prettier-ignore
  const idsOf = ({ script = [] }: Project) => script.map(({ id }) => id).join();
  const fitNow = (project: Project) => (own?.of === idsOf(project) ? own.fit : fitOf(project));

  const close = () => {
    [asked, adjusts, own] = [false, false, undefined];
  };
  const use = button('Use this', () => {
    const fit = fitNow(editor.project);
    close();
    // What was offered is so already, and is not asked again either.
    if (fit) editor.edit((from) => fitted(from, fit));
    say('Your shots are in the parts of the plan now. Undo puts them back.');
    draw(editor.project, false);
  });
  use.classList.add('strong');
  const adjust = button('Adjust', () => {
    adjusts = !adjusts;
    draw(editor.project, true);
  });
  const ignore = button('Ignore', () => {
    close();
    editor.edit((from) => letBe(from, 'plan'));
    say('Your shots stay as they are.');
    draw(editor.project, false);
  });
  asks.addEventListener('click', () => {
    asked = true;
    draw(editor.project, true);
    box.scrollIntoView({ block: 'nearest' });
    use.focus();
  });
  box.append(title, about, list, group(use, adjust, ignore));

  const draw = (project: Project, on: boolean) => {
    const fit = on ? fitNow(project) : undefined;
    box.hidden = !fit;
    asks.hidden = !!fit || !fitOf(project);
    if (!fit) return;
    const script = project.script!;
    const planned = outlineOf(project);
    if (rows.length !== fit.length) {
      rows = fit.map((_, i) => {
        const words = document.createElement('p');
        const pick = selectRow('', (to) => {
          const is = fitNow(editor.project);
          if (is) own = { fit: begun(is, i, to === NONE ? undefined : Number(to)), of: idsOf(editor.project) };
          draw(editor.project, true);
        });
        // The name is right over it for whoever sees it.
        pick.element.querySelector('span')!.className = 'unseen';
        return { words, pick };
      });
      list.replaceChildren(...rows.map(({ words, pick }) => { const row = document.createElement('li'); row.append(words, pick.element); return row; })); // prettier-ignore
    }
    adjust.setAttribute('aria-expanded', String(adjusts));
    box.classList.toggle('adjusts', adjusts);
    const chapters = planned.filter(({ kind }) => kind === 'chapter');
    fit.forEach(({ kind, name, from, to }, i) => {
      const { words, pick } = rows[i]!;
      const nth = fit.slice(0, i).filter((one) => one.kind === 'chapter').length;
      const seconds = (kind === 'chapter' ? chapters[nth] : planned.find((one) => one.kind === kind))?.seconds;
      const lasts =
        to > from ? `${Math.round(runs(script.slice(from, to)))} s${seconds ? ` of ${seconds} s` : ''}` : '';
      const all = [name, numbers(from, to), lasts].map((one, k) => Object.assign(document.createElement('span'), { textContent: one, className: k === 2 ? 'soft' : '' })); // prettier-ignore
      words.replaceChildren(...all);
      pick.element.hidden = !adjusts;
      pick.element.querySelector('span')!.textContent = `${name} begins with`;
      const shots = script.map(({ says, sees }, k) => [String(k), `${k + 1}. ${(says || sees).replace(/\s+/g, ' ').trim().slice(0, 40) || 'Nothing yet'}`] as const); // prettier-ignore
      // All begins with the first shot, whatever that is in.
      pick.show({ now: to > from ? String(from) : NONE, all: [[NONE, 'No shot'], ...(i ? shots : shots.slice(0, 1))] }); // prettier-ignore
    });
  };
  return {
    show(project, wanted, calm) {
      const was = !box.hidden;
      if (!fitOf(project)) asked = false;
      const on = asked || (wanted && isOffered(project) && (was || calm));
      draw(project, on);
      return !was && !box.hidden;
    },
  };
}
