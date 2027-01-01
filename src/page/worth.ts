/**
 * What the checks say, as a list with what there is to do about each: in the details while nothing is chosen, for it to be
 * seen as the video is made, and once more as it is saved. What is wrong comes before what may be, and advice comes last and by
 * that name, as nobody is to take a video for broken that has no hook. What is as it should be is there too, folded away.
 */
import { checksOf, fineOf, opensWith, stillSaid, trimmed, type Check, type Kind } from '../core/checks';
import { letBe, lookAgain } from '../core/letting';
import { setPart, spare } from '../core/plan';
import { lengthOf, RATE, type Project } from '../core/project';
import type { Editor } from './editor';
import { fold, isOpen } from './folds';
import { HIDDEN } from './planrow';
import { button, group } from './rows';

export type Lead = NonNullable<Check['to']>;
export interface Worth {
  /** How many files are not here, which changes without the project. */
  lost(project: Project): number;
  /** One more list of them. `leaves` is told before anything that is to be seen outside of it, and `changed` once one was let be or put right. */
  list(its?: { readonly leaves?: () => void; readonly changed?: (was: Project) => void }): WorthList;
}
export interface WorthList {
  readonly element: HTMLElement;
  /** `drawn` is what only a picture of it tells, where that is known. */
  show(project: Project, drawn?: readonly Check[]): void;
}

/** What each kind is called. */
const KINDS: Readonly<Record<Kind, string>> = { error: 'Errors', warning: 'Warnings', suggestion: 'Suggestions' };
/** What the button says that leads to where it is put right. */
const LEADS: Readonly<Record<Lead, string>> = {
  script: 'Go to the script',
  hook: 'Add a hook',
  captions: 'Add captions',
  files: 'Add it again',
};
/** How long is played before and after what is said, in frames. */
const AROUND = 2 * RATE;

export function createWorth(
  editor: Editor,
  does: {
    readonly go: (frame: number) => void;
    readonly watch: (from: number, to: number) => void;
    readonly lead: (to: Lead) => void;
    readonly has: (media: string) => boolean;
    readonly say: (words: string) => void;
    readonly tell: (words: string) => void;
  },
): Worth {
  /** Those of what there is to say, where whoever wants no plan is not asked to have one filled. */
  const found = (project: Project, drawn: readonly Check[]) =>
    [...checksOf(project, does.has), ...stillSaid(project, drawn)].filter(({ id }) => id !== 'plan' || !isOpen(HIDDEN)); // prettier-ignore

  return {
    lost: ({ media }) => media.filter(({ id }) => !does.has(id)).length,
    list({ leaves = () => {}, changed = () => {} } = {}) {
      const element = document.createElement('div');
      element.className = 'worth';
      element.tabIndex = -1;
      const edit = (change: (from: Project) => Project, words: string, why = '') => {
        const was = editor.project;
        if (!editor.edit(change)) return does.tell(why);
        does.say(words);
        changed(was);
      };
      const buttons = ({ id, words, much, at, ends, to }: Check, project: Project): HTMLElement[] => {
        // Each has the same few words on it as others, so what it is of is said to whoever only hears it.
        const press = (name: string, by: () => void) => {
          const one = button(name, by);
          one.setAttribute('aria-label', `${name}: ${words}`);
          return one;
        };
        const away = (name: string, by: () => void) =>
          press(name, () => {
            leaves();
            by();
          });
        const first = opensWith(project);
        if (id === 'hook')
          return [
            ...(first ? [press('Use shot 1', () => edit((from) => setPart(from, first, 'hook'), 'Shot 1 is the hook now'))] : []), // prettier-ignore
            away(first ? 'Choose another' : LEADS.hook, () => does.lead('hook')),
            press('Skip', () => edit((from) => spare(from, 'hook', true), 'Nothing asks for a hook any more. Undo brings it back.')), // prettier-ignore
          ];
        return [
          ...(at !== undefined && ends !== undefined ? [away('Play it', () => does.watch(Math.max(0, at - AROUND), Math.min(lengthOf(project) - 1, ends + AROUND)))] : []), // prettier-ignore
          ...(at !== undefined ? [away('Show me', () => does.go(at))] : []),
          ...(id === 'hush' ? [press('Trim', () => edit(trimmed, 'The silence was cut out. Undo brings it back.', 'It could not be cut out here. Make the clip shorter on the timeline.'))] : []), // prettier-ignore
          ...(to ? [away(id === 'plan' ? 'See how' : LEADS[to], () => does.lead(to))] : []),
          ...(id === 'missing' ? [] : [press('Ignore', () => edit((from) => letBe(from, id, much), 'It is said no more. Undo brings it back.'))]), // prettier-ignore
        ];
      };
      const line = (check: Check, project: Project) => {
        const [row, words] = [document.createElement('li'), document.createElement('p')];
        words.textContent = check.words;
        row.append(words, group(...buttons(check, project)));
        return row;
      };
      const fine = fold('', 'fine');
      const good = document.createElement('ul');
      fine.append(good);

      let shown = '';
      return {
        element,
        show(project, drawn = []) {
          const all = found(project, drawn);
          const right = fineOf(project, does.has);
          const left = (project.letBe ?? []).filter(({ check }) => check !== 'plan').length;
          // What a button does goes by the project as it is then, but for how much there is and what is the first shot.
          const key = JSON.stringify([all, right, left, opensWith(project), lengthOf(project)]);
          if (key === shown) return;
          shown = key;
          const held = element.contains(document.activeElement);
          fine.querySelector('summary')!.textContent = `${right.length} ${right.length === 1 ? 'thing is' : 'things are'} all right`; // prettier-ignore
          good.replaceChildren(...right.map((words) => Object.assign(document.createElement('li'), { textContent: words }))); // prettier-ignore
          const parts = (['error', 'warning', 'suggestion'] as const).flatMap((kind) => {
            const its = all.filter((one) => one.kind === kind);
            if (!its.length) return [];
            const [part, title, list] = [document.createElement('section'), document.createElement('h3'), document.createElement('ul')]; // prettier-ignore
            [title.textContent, part.className] = [KINDS[kind], kind];
            part.setAttribute('aria-label', KINDS[kind]);
            list.append(...its.map((one) => line(one, project)));
            part.append(title, list);
            return [part];
          });
          const again = button(`Show ${left} that you ignored`, () => edit(lookAgain, 'All of them are said again'));
          element.replaceChildren(...parts, ...(right.length ? [fine] : []), ...(left ? [again] : []));
          // What was pressed may be gone, and whoever goes by the keyboard goes on from here.
          if (held) (element.querySelector<HTMLElement>('li button') ?? element).focus();
        },
      };
    },
  };
}
