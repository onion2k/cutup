/**
 * What the details have for an item that moves, and for an effect that changes: what is ready-made, one press each, and for
 * whoever wants more the points of their own, with the way from one to the next. All that is set meanwhile is set for the
 * moment the line is at, which the row says, as nothing else on the page would.
 */
import { findItem } from '../core/edits';
import { addPoint, comingOf, FAR, marksOf, movementOf, movePoints, removePoint, setComing, setEase, setMovement, type Coming, type Movement, type Track } from '../core/motion'; // prettier-ignore
import { LONGEST, RATE, type Item, type Project } from '../core/project';
import { EFFECTS } from '../draw/effects';
import type { Point } from '../core/varying';
import type { Editor } from './editor';
import { button, choiceRow, group, numberRow, type Row } from './rows';
import { spoken } from './scale';

const MOVEMENTS: readonly (readonly [Movement, string])[] = [['still', 'None'], ['in', 'Slow zoom in'], ['out', 'Slow zoom out'], ['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['down', 'Down'], ['own', 'My own points']]; // prettier-ignore
const COMINGS: readonly (readonly [Coming, string])[] = [['steady', 'Stays the same'], ['on', 'Comes on'], ['off', 'Goes off'], ['both', 'Comes and goes'], ['own', 'My own points']]; // prettier-ignore
const EASES: readonly (readonly [Point['ease'], string])[] = [['soft', 'Gently'], ['straight', 'Evenly'], ['hold', 'All at once']]; // prettier-ignore

export interface Pointing {
  /** The rows of one item, for where it is or for one of its effects. */
  rows(
    id: string,
    track: Track,
    add: (...all: HTMLElement[]) => void,
    row: <T>(row: Row<T>, value: (project: Project) => T) => void,
    /** Is told of each that is to be shown as the project is. */
    shows: (show: (project: Project) => void) => void,
  ): void;
}

export function createPointing(
  editor: Editor,
  { frame, go, say, tell }: { frame: () => number; go: (frame: number) => void; say: (words: string) => void; tell: (words: string) => void }, // prettier-ignore
): Pointing {
  return {
    rows(id, track, add, row, shows) {
      /** The row of what is ready-made, which has the keyboard when the points go. */
      let first: HTMLElement;
      // There can be points of several things at once, and each says whose it is.
      const effect = track === 'place' ? undefined : findItem(editor.project, id)!.item.effects[track]!.id;
      const whose = effect === undefined ? 'movement' : (EFFECTS.get(effect)?.name ?? effect);
      const now = (project: Project): Item => findItem(project, id)!.item;
      const marks = (project: Project) => marksOf(now(project), track, project.frame);
      const into = (project: Project) => frame() - now(project).at;
      const over = (project: Project) => into(project) >= 0 && into(project) < now(project).lasts;
      const make = (change: (from: Project) => Project, done: string) => {
        if (editor.edit(change)) say(done);
      };
      if (track === 'place') {
        const set = (kind: Movement) =>
          make((from) => setMovement(from, id, kind, frame()), kind === 'own' ? 'It goes from point to point' : 'It moves so all through'); // prettier-ignore
        const kind = (from: Project) => movementOf(now(from), from.frame).kind;
        const all = choiceRow('Movement', MOVEMENTS, set);
        first = all.element;
        // It is read out with its choices, and is seen over them already, where they are folded away.
        first.querySelector('legend')!.className = 'unseen';
        row(all, kind);
        const far = numberRow('How far', { ...FAR, most: 0.6, step: 0.01, unit: '%', shown: 100, settle: () => editor.settle(), set: (to) => editor.edit((from) => setMovement(from, id, kind(from), frame(), to), { doing: `${id} far` }) }); // prettier-ignore
        row(far, (from) => movementOf(now(from), from.frame).by);
        shows((from) => (far.element.hidden = kind(from) === 'still' || kind(from) === 'own'));
      } else {
        const set = (kind: Coming) =>
          make((from) => setComing(from, id, track, kind, frame()), 'So all through the item');
        const all = choiceRow('Over time', COMINGS, set);
        first = all.element;
        row(all, (from) => {
          const item = now(from);
          return comingOf(item.effects[track]!).kind;
        });
      }

      const held = document.createElement('div');
      held.className = 'points';
      held.setAttribute('role', 'group');
      held.setAttribute('aria-label', `Points of ${whose}`);
      const note = document.createElement('p');
      const beside = (way: -1 | 1) => (project: Project) => {
        const all = marks(project).map(({ at }) => at);
        return way < 0 ? all.filter((at) => at < into(project)).at(-1) : all.find((at) => at > into(project));
      };
      const [before, after] = [beside(-1), beside(1)];
      const step = (words: string, label: string, to: typeof before) => {
        const one = button(words, () => {
          const at = to(editor.project);
          if (at === undefined) return;
          go(now(editor.project).at + at);
          say(`At the point at ${spoken(frame())}`);
        });
        one.setAttribute('aria-label', label);
        return one;
      };
      const [back, on] = [
        step('Previous', `Previous point of ${whose}`, before),
        step('Next', `Next point of ${whose}`, after),
      ];
      const mine = (project: Project) => marks(project).find(({ at }) => at === into(project));
      const put = button('', () => {
        const there = mine(editor.project);
        if (there) make((from) => removePoint(from, id, track, there.at), 'The point is taken out');
        else if (editor.edit((from) => addPoint(from, id, track, frame()))) say(`A point at ${spoken(frame())}`);
        else tell('There is no room for another point.');
      });
      const ease = choiceRow('To the next point', EASES, (to) => {
        const there = mine(editor.project);
        if (there) make((from) => setEase(from, id, track, there.at, to), 'So up to the next point');
      });
      let moving = false;
      const when = numberRow('Point is at', {
        ...{ least: 0, most: LONGEST / RATE, step: 1 / RATE, unit: 's', slider: false },
        words: 'Moves the point, and the line with it',
        settle: () => editor.settle(),
        set(to) {
          const [{ at, lasts }, there] = [now(editor.project), mine(editor.project)];
          if (!there) return;
          const next = Math.max(0, Math.min(lasts - 1, Math.round(to * RATE) - at));
          // Between the two there is no point where the line is, and this row is not to go from under whoever is in it.
          moving = true;
          const done = editor.edit((from) => movePoints(from, id, there.at, next), { doing: `${id} point` });
          moving = false;
          if (done) go(at + next);
          else if (next !== there.at) tell('There is a point there already.');
        },
      });
      held.append(note, group(back, put, on), when.element, ease.element);
      add(held);
      shows((project) => {
        if (moving) return;
        const all = marks(project);
        const own = track === 'place' ? movementOf(now(project), project.frame).kind === 'own' : comingOf(now(project).effects[track]!).kind === 'own'; // prettier-ignore
        const had = !own && held.contains(document.activeElement);
        held.hidden = !own;
        if (had) first.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
        if (!own) return;
        const [there, inside] = [mine(project), over(project)];
        const count = all.length === 1 ? '1 point' : `${all.length} points`;
        // What to do next, as one point alone does nothing that can be seen.
        note.textContent = !inside
          ? 'Go to a moment of this item to set how it is then.'
          : !all.length
            ? 'No point in this part of it. Add one to set how it is here.'
            : all.length < 2
              ? `${count}. Go to another moment and change something, and it goes from the one to the other.`
              : `${count}. What you change now is for this moment.`;
        // Still there for the keyboard that has just pressed it.
        back.setAttribute('aria-disabled', String(before(project) === undefined));
        on.setAttribute('aria-disabled', String(after(project) === undefined));
        put.textContent = there ? 'Remove the point' : 'Add a point';
        put.disabled = !inside;
        ease.element.hidden = !there || after(project) === undefined;
        ease.show(there?.ease);
        when.element.hidden = !there;
        when.show(frame() / RATE);
      });
    },
  };
}
