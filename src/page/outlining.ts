/**
 * The plan of the videos of a series, on the page of settings: each of its parts, with what it is called, what goes in it and how
 * long it is to be. It is changed in the open project, as all else is, and put in the pack that is on by one button, from which
 * every other video with that pack has it.
 */
import { addPlanned, changePlanned, dropPlanned, KINDS_IN_ORDER, lengthOfPlan, LONGEST_HINT, LONGEST_PART, MOST_CHAPTERS, outlineOf, setPlan, shiftPlanned, STANDARD } from '../core/outline'; // prettier-ignore
import type { Planned, PlannedKind } from '../core/pack';
import { KINDS } from '../core/plan';
import { LONGEST_NAME, RATE, type Project } from '../core/project';
import type { Editor } from './editor';
import { button, group } from './rows';
import { spoken } from './scale';

const nameOf = (plan: readonly Planned[], i: number) => {
  const { kind } = plan[i]!;
  return kind === 'chapter' ? `Chapter ${plan.slice(0, i + 1).filter((one) => one.kind === kind).length}` : KINDS[kind].name;
}; // prettier-ignore

/** One part, as boxes that are made once for each place in the plan and say whatever is there now. */
interface Line {
  readonly element: HTMLElement;
  show(plan: readonly Planned[]): void;
}

export function createOutlining(editor: Editor, say: (words: string) => void): (project: Project) => void {
  const section = document.getElementById('settings-plan')!;
  const list = document.createElement('ol');
  list.className = 'outline';
  list.setAttribute('aria-label', 'Parts of the plan');
  const [sum, more] = [document.createElement('p'), group()];
  sum.setAttribute('role', 'status');
  const change = (by: (plan: readonly Planned[]) => readonly Planned[], doing?: string) =>
    editor.edit((from) => {
      const plan = outlineOf(from);
      const next = by(plan);
      return next === plan ? from : setPlan(from, next);
    }, doing ? { doing } : {}); // prettier-ignore
  const settle = () => editor.settle();
  const press = (i: number, what: string) => list.children[i]?.querySelector<HTMLElement>(`[data-does="${what}"]`);

  /** The first way to add to it that there is. */
  const first = () => more.querySelector<HTMLElement>('button:not([hidden])');

  const make = (i: number): Line => {
    const element = document.createElement('li');
    const box = (key: 'name' | 'says', most: number) => {
      const one = document.createElement('input');
      [one.type, one.maxLength, one.className] = ['text', most, key];
      one.addEventListener('input', () => change((plan) => changePlanned(plan, i, { [key]: one.value }), `plan ${i} ${key}`)); // prettier-ignore
      one.addEventListener('change', settle);
      return one;
    };
    const [name, says, seconds] = [box('name', LONGEST_NAME), box('says', LONGEST_HINT), document.createElement('input')]; // prettier-ignore
    Object.assign(seconds, { type: 'number', min: '1', max: String(LONGEST_PART), step: '1' });
    // Only once it is all typed, or a 20 would be a 2 on its way.
    seconds.addEventListener('change', () => {
      if (seconds.value) change((plan) => changePlanned(plan, i, { seconds: Number(seconds.value) }));
      seconds.value = String(outlineOf(editor.project)[i]?.seconds ?? '');
    });
    const unit = Object.assign(document.createElement('span'), { className: 'soft', textContent: 's' });
    const does = (words: string, what: string, by: () => void) => {
      const one = button(words, by);
      one.dataset.does = what;
      return one;
    };
    const move = (by: -1 | 1, what: string) => () => {
      if (change((plan) => shiftPlanned(plan, i, by)))
        (press(i + by, what)?.matches(':disabled') ? press(i + by, by < 0 ? 'later' : 'earlier') : press(i + by, what))?.focus(); // prettier-ignore
    };
    const [up, down] = [does('Earlier', 'earlier', move(-1, 'earlier')), does('Later', 'later', move(1, 'later'))];
    const out = does('Take out', 'out', () => {
      const called = nameOf(outlineOf(editor.project), i);
      change((plan) => dropPlanned(plan, i));
      say(`${called} is out of the plan. Undo brings it back.`);
      (press(Math.min(i, list.children.length - 1), 'out') ?? first())?.focus();
    });
    const time = document.createElement('span');
    time.className = 'time';
    time.append(seconds, unit);
    const moves = group(up, down, out);
    element.append(name, time, says, moves);
    return {
      element,
      show(plan) {
        const [one, called] = [plan[i]!, nameOf(plan, i)];
        for (const [field, text] of [
          [name, one.name ?? ''],
          [says, one.says ?? ''],
          [seconds, String(one.seconds)],
        ] as const)
          // prettier-ignore
          if (field.value !== text) field.value = text;
        [name.placeholder, says.placeholder] = [called, KINDS[one.kind].hint];
        name.setAttribute('aria-label', `Name of ${called}`);
        says.setAttribute('aria-label', `What goes in ${called}`);
        seconds.setAttribute('aria-label', `Seconds of ${called}`);
        const chapter = one.kind === 'chapter';
        [up.hidden, down.hidden] = [!chapter, !chapter];
        [up.disabled, down.disabled] = [plan[i - 1]?.kind !== 'chapter', plan[i + 1]?.kind !== 'chapter'];
        for (const [by, words] of [[up, 'earlier'], [down, 'later']] as const) by.setAttribute('aria-label', `Move ${called} ${words}`); // prettier-ignore
        out.setAttribute('aria-label', `Take ${called} out of the plan`);
      },
    };
  };
  const adds = KINDS_IN_ORDER.map((kind: PlannedKind) => {
    const words = kind === 'chapter' ? 'Add a chapter' : kind === 'credits' ? 'Add the credits' : `Add a ${kind}`;
    const one = button(words, () => {
      change((plan) => addPlanned(plan, kind));
      const at = outlineOf(editor.project).findLastIndex((its) => its.kind === kind);
      list.children[at]?.querySelector('input')?.focus();
    });
    return [kind, one] as const;
  });
  // Nothing said of it in the pack goes by what is usual, and goes on doing so if that is ever another.
  const usual = button('Back to the usual plan', () => {
    editor.edit((from) => setPlan(from, undefined));
    first()?.focus();
  });
  more.append(...adds.map(([, one]) => one), usual);
  section.append(list, sum, more);

  let lines: Line[] = [];
  return (project) => {
    const plan = outlineOf(project);
    while (lines.length > plan.length) lines.pop()!.element.remove();
    while (lines.length < plan.length) {
      const line = make(lines.length);
      lines = [...lines, line];
      list.append(line.element);
    }
    for (const line of lines) line.show(plan);
    const length = lengthOfPlan(plan);
    sum.textContent = length ? `About ${spoken(length * RATE)} in all.` : 'There is nothing in it.';
    for (const [kind, one] of adds) {
      const many = plan.filter((its) => its.kind === kind).length;
      one.hidden = kind !== 'chapter' && many > 0;
      one.disabled = many >= MOST_CHAPTERS;
    }
    usual.hidden = JSON.stringify(plan) === JSON.stringify(STANDARD);
  };
}
