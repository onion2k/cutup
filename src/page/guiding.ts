/**
 * What leads somebody who has never been here to a finished video: the first choice, in the place of a picture that is not there
 * yet, the steps in the details while nothing is chosen, and on a phone, where those are out of sight, the next of them by itself.
 * All it knows is what `stepsOf` says, and a press only does what the button for that would.
 */
import { evenable } from '../core/grading';
import { spokenIn } from '../core/silences';
import { lengthOf, type Project } from '../core/project';
import { isMusic, missing } from '../core/tools';
import { nextStep, stepsOf, type Step } from '../core/steps';
import { drawnOf } from './checking';
import { button, group, heading } from './rows';
import type { Worth } from './worth';

export interface Guiding {
  show(): void;
  /** The steps, as they are put in the details. It is told of each change by what comes with them. */
  panel(): { readonly element: HTMLElement; readonly show: (project: Project) => void };
}
export interface Does {
  /** Does what a step is for, or takes whoever pressed it to where it is done. */
  readonly step: (id: Step['id']) => void;
  readonly silences: () => void;
  readonly cards: () => void;
  readonly music: () => void;
  readonly sounds: () => void;
  readonly even: () => void;
  readonly prompter: () => void;
  /** Opens the project that shows how all of this is used. */
  readonly tour: () => void;
  /** Opens the list of other videos, where there are any to start from. */
  readonly earlier: () => (() => void) | undefined;
  /** Has what only a picture of it tells looked at too. */
  readonly look: () => Promise<unknown>;
}

const NAMES: Readonly<Record<Step['id'], string>> = {
  pack: 'Choose a look',
  script: 'Write a script',
  clips: 'Add your clips',
  voice: 'Generate the voiceover',
  captions: 'Add captions',
  save: 'Export your video',
  post: 'Write the post',
};
/** Where each is done, which is where a press leads, whether it is done yet or not. */
const PLACES: Readonly<Record<Step['id'], string>> = {
  pack: 'Opens the looks there are',
  script: 'Opens the script',
  clips: 'Opens your files',
  voice: 'Opens the script, where the voices are',
  captions: 'Opens the captions',
  save: 'Opens what there is to choose before it is exported',
  post: 'Opens the words to post with it, which are set out from your script',
};
/** How long nothing is to have changed before the checks are done again, in milliseconds. */
const CALM = 250;
const write = (to: HTMLElement, words: string) => {
  if (to.textContent !== words) to.textContent = words;
};

export function createGuiding(project: () => Project, does: Does, worth: Worth): Guiding {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [start, title, about, choices, more] = [find('start'), find('start-title'), find('start-about'), find('start-choices'), find('start-more')]; // prettier-ignore
  const next = find<HTMLButtonElement>('next');
  next.addEventListener('click', () => does.step(nextStep(project()).id));
  find('tour').addEventListener('click', () => does.tour());

  let shown = '';
  /** Until there is anything to see. */
  const showStart = (now: Project) => {
    const empty = !lengthOf(now);
    start.hidden = !empty;
    if (!empty) return;
    const step = nextStep(now);
    // For whoever has done nothing yet, and not in the middle of a video of their own.
    find('start-tour').hidden = step.id !== 'script';
    const many = (now.script ?? []).length;
    // A look is offered for as long as there is none, and never in the way of the first step.
    const plain = !now.pack?.from;
    const earlier = does.earlier();
    const look = plain ? [button(NAMES.pack, () => does.step('pack'))] : [];
    if (shown === (shown = `${step.id} ${many} ${plain} ${!!earlier}`)) return;
    const strong = (one: HTMLButtonElement) => {
      one.classList.add('strong');
      return one;
    };
    if (step.id === 'script') {
      title.textContent = 'Make a video';
      about.textContent = 'Write what you want to say and film it shot by shot, or begin with clips you have.';
      choices.replaceChildren(strong(button('Write a script', () => does.step('script'))), button('Add clips', () => does.step('clips')), ...(earlier ? [button('Start from an earlier video', earlier)] : []), ...look); // prettier-ignore
      more.textContent = 'You can also drop files anywhere on this page. They stay on your device.';
    } else {
      title.textContent = 'Now add your clips';
      about.textContent = `Choose them all at once. They go on your ${many === 1 ? 'shot' : `${many} shots`} in the order of their names, with a title and credits.`; // prettier-ignore
      choices.replaceChildren(strong(button('Add clips', () => does.step('clips'))), button('Generate the voiceover', () => does.step('voice')), button('Read it from a teleprompter', does.prompter), ...look); // prettier-ignore
      more.textContent =
        'Not filmed yet? The teleprompter shows your words in large type while you film. Or a voice reads them, over the background of your look.';
    }
  };

  return {
    show() {
      const now = project();
      showStart(now);
      // The first choice says it already, as long as nothing was done.
      const [blank, empty] = [!lengthOf(now) && !now.script?.length, !lengthOf(now)];
      find('onward').hidden = blank;
      find('app').classList.toggle('empty', empty);
      // Filled once it is all there is left to do, as are the steps: one thing at a time stands out.
      find('save').classList.toggle('strong', nextStep(now).id === 'save');
      write(next, `Next: ${NAMES[nextStep(now).id].toLowerCase()}`);
    },
    panel() {
      const element = document.createElement('div');
      element.className = 'steps';
      const list = document.createElement('ol');
      element.append(heading('Steps to a video', 'In any order, and only those you want.'), list);
      const silences = button('Cut the silences', does.silences);
      silences.title = 'Finds where nobody speaks in all your clips, and shows it before anything is cut';
      const music = button('Add music', does.music);
      music.title = 'It ends with your video, and goes quieter wherever somebody speaks';
      const sounds = button('Create sounds', does.sounds);
      sounds.title = 'Opens a page where music and effects are made from what you write';
      const even = button('Match colours', does.even);
      even.title = 'Makes the light and the colours of your clips more alike';
      const cards = button('', does.cards);
      cards.title = 'Puts them before and after all there is, as your pack has them';
      const better = document.createElement('div');
      better.className = 'part';
      better.append(heading('Enhance video'), group(cards, silences, music, sounds, even));
      const checks = document.createElement('div');
      checks.className = 'part';
      const found = worth.list();
      const look = button('Look at the picture too', () => {
        look.disabled = true;
        void does.look().finally(() => {
          look.disabled = false;
          show(project());
        });
      });
      look.title = 'Draws each shot, and looks for captions that lie over a picture and for black round one';
      checks.append(heading('Checks', 'What is worth a look before you export it. None of it has to be done.'), found.element, look); // prettier-ignore
      checks.setAttribute('role', 'group');
      checks.setAttribute('aria-label', 'Checks');
      // What can still be done for it comes before what may be wrong with it, which can be long and is said again on Export.
      element.append(better, checks);
      const rows = new Map<string, { readonly row: HTMLElement; readonly state: HTMLElement; readonly press: HTMLButtonElement }>(); // prettier-ignore
      const make = (id: Step['id']) => {
        const [row, state] = [document.createElement('li'), document.createElement('span')];
        const press = button(NAMES[id], () => does.step(id));
        press.title = PLACES[id];
        state.id = `step-${id}`;
        state.className = 'soft';
        press.setAttribute('aria-describedby', state.id);
        row.append(press, state);
        rows.set(id, { row, state, press });
        return rows.get(id)!;
      };
      let timer: ReturnType<typeof setTimeout> | undefined;
      let checked: Project | undefined;
      let drawn: ReturnType<typeof drawnOf>;
      let lost = 0;
      const check = () => {
        checked = project();
        [drawn, lost] = [drawnOf(checked), worth.lost(checked)];
        found.show(checked, drawn);
        look.hidden = !!drawn;
      };
      const show = (now: Project) => {
        const steps = stepsOf(now);
        const after = nextStep(now).id;
        steps.forEach(({ id, done, state: words }, i) => {
          const { row, state, press } = rows.get(id) ?? make(id);
          row.className = done ? 'done' : '';
          press.classList.toggle('strong', id === after);
          write(state, done ? `Done. ${words}` : words);
          if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
        });
        for (const [id, { row }] of rows) if (!steps.some((one) => one.id === id)) row.remove();
        rows.get('save')!.press.disabled = !lengthOf(now);
        silences.hidden = !spokenIn(now).length;
        music.hidden = now.layers.some(({ items }) => items.some((one) => isMusic(now, one)));
        even.hidden = !!now.evened || evenable(now).length < 2;
        const none = missing(now);
        cards.hidden = !none.length;
        write(cards, none.length > 1 ? 'Add title and credits' : `Add ${none[0] === 'title' ? 'a title' : 'credits'}`);
        better.hidden = !lengthOf(now) || (silences.hidden && music.hidden && even.hidden && cards.hidden);
        checks.hidden = !lengthOf(now);
        if (checks.hidden) return;
        // All of the video is gone through for it, which is not to be done with each letter that is typed.
        clearTimeout(timer);
        if (!checked) check();
        else if (now !== checked || drawnOf(now) !== drawn || worth.lost(now) !== lost) timer = setTimeout(check, CALM);
      };
      return { element, show };
    },
  };
}
