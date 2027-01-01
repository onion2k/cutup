/**
 * Has music listened to for its beats, once it is on a sound layer. What was found goes in the project as no step of its own, or
 * undoing would take it back and have it listened to again. The rows that say what came of it are here too.
 */
import { beatsFrom, half, later, putBeats, rateOf, twice, unheard } from '../core/onbeat';
import { PARTS, RATE, type Beats, type Project } from '../core/project';
import type { Editor } from './editor';
import { button, group, heading } from './rows';
import type { Sound } from './sound';

export interface Beating {
  /** Has those listened to that were not yet. To be called whenever the project, or what there is of its files, may have changed. */
  show(): void;
  /** Waits until all have been. */
  ready(): Promise<void>;
  /** What was found in a file, and `away` from it what to do where somebody counts otherwise. `showing` is given what shows it as it then is. */
  rows(
    media: string,
    add: (...all: HTMLElement[]) => void,
    away: (name: string, rows: () => void) => void,
    showing: (show: (project: Project) => void) => void,
  ): void;
}

export function createBeating(
  editor: Editor,
  { beats, has, say }: { beats: Sound['beats']; has: (media: string) => boolean; say: (words: string) => void },
): Beating {
  const found = new Map<string, Beats>();
  /** Those that cannot be read, for as long as the page is open. */
  const deaf = new Set<string>();
  let listening: Promise<void> | undefined;
  const left = () => unheard(editor.project).filter(({ id }) => has(id) && !deaf.has(id));

  /** One at a time, as the sound of the video is made by the same worker. */
  const listen = async () => {
    for (let next = left().find(({ id }) => !found.has(id)); next; next = left().find(({ id }) => !found.has(id))) {
      const { id, lasts } = next;
      const its = await beats(id, lasts / PARTS / RATE);
      if (its) found.set(id, beatsFrom(its === 'none' ? undefined : its, lasts));
      else deaf.add(id);
      show();
    }
    listening = undefined;
  };
  const show = () => {
    // It would put back what is being dragged.
    if (editor.drags) return;
    const all = left();
    if (all.some(({ id }) => found.has(id))) return editor.amend((from) => putBeats(from, found));
    if (all.length) listening ??= listen();
  };

  return {
    show,
    async ready() {
      show();
      while (listening) await listening;
    },
    rows(media, add, away, showing) {
      const title = heading('Beats', ' ');
      const note = title.querySelector('p')!;
      note.setAttribute('role', 'status');
      const does = (words: string, change: (project: Project, id: string) => Project, done: string, not: string) =>
        button(words, () => say(editor.edit((from) => change(from, media)) ? done : not));
      const more = [
        group(
          does('Half as many', half, 'Half as many beats', 'There are too few beats for that.'),
          does('Twice as many', twice, 'Twice as many beats', 'They would be too near to each other.'),
        ),
        does('Start bars a beat later', later, 'Bars begin one beat later', 'There are no beats here.'),
      ];
      add(title);
      const there = document.createElement('p');
      away('Beats', () => add(there, ...more));
      showing((project) => {
        const its = project.media.find(({ id }) => id === media)?.beats;
        const rate = its && rateOf(its);
        const words = rate
          ? `${Math.round(rate)} a minute. Cuts and edges snap to them.`
          : its
            ? 'No clear beat was found, so none are marked.'
            : deaf.has(media) || !has(media)
              ? 'This sound could not be read.'
              : 'Listening for the beat…';
        if (note.textContent !== words) note.textContent = words;
        there.textContent = rate ? `${Math.round(rate)} a minute` : words;
        for (const one of more) one.hidden = !rate;
      });
    },
  };
}
