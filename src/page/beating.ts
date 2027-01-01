/**
 * Has music listened to for where it changes and for its beats, once it is on a sound layer. What was found goes in the project as no step of its own, or
 * undoing would take it back and have it listened to again. The rows that say what came of it are here too.
 */
import { beatsFrom, half, later, putHeard, rateOf, twice, unheard } from '../core/onbeat';
import { findItem } from '../core/edits';
import { fewer, more, turnsFrom, turnsOn } from '../core/onturn';
import { PARTS, RATE, type Beats, type Project, type Turns } from '../core/project';
import type { Editor } from './editor';
import { button, group, heading, switchRow } from './rows';
import type { Sound } from './sound';

export interface Beating {
  /** Has those listened to that were not yet. To be called whenever the project, or what there is of its files, may have changed. */
  show(): void;
  /** Waits until all have been. */
  ready(): Promise<void>;
  /** What was found in an item and its file, and `away` from it what to do where somebody counts otherwise. `showing` is given what shows it as it then is. */
  rows(
    item: string,
    media: string,
    add: (...all: HTMLElement[]) => void,
    away: (name: string, rows: () => void) => void,
    showing: (show: (project: Project) => void) => void,
  ): void;
}

export function createBeating(
  editor: Editor,
  {
    beats,
    has,
    say,
    steady,
    fit,
  }: {
    beats: Sound['beats'];
    has: (media: string) => boolean;
    say: (words: string) => void;
    /** Whether the beats are on the timeline too, which is for whoever sits here, and not in the project. */
    steady: { is(): boolean; set(is: boolean): void };
    /** Asks how the cuts are to go to the changes. */
    fit: () => void;
  },
): Beating {
  const found = new Map<string, { readonly beats: Beats; readonly turns: Turns }>();
  /** Those that cannot be read, for as long as the page is open. */
  const deaf = new Set<string>();
  let listening: Promise<void> | undefined;
  const left = () => unheard(editor.project).filter(({ id }) => has(id) && !deaf.has(id));

  /** One at a time, as the sound of the video is made by the same worker. */
  const listen = async () => {
    for (let next = left().find(({ id }) => !found.has(id)); next; next = left().find(({ id }) => !found.has(id))) {
      const { id, lasts } = next;
      const its = await beats(id, lasts / PARTS / RATE);
      if (its) found.set(id, { beats: beatsFrom(its.beats, lasts), turns: turnsFrom(its.turns, lasts) });
      else deaf.add(id);
      show();
    }
    listening = undefined;
  };
  const show = () => {
    // It would put back what is being dragged.
    if (editor.drags) return;
    const all = left();
    if (all.some(({ id }) => found.has(id))) return editor.amend((from) => putHeard(from, found));
    if (all.length) listening ??= listen();
  };

  return {
    show,
    async ready() {
      show();
      while (listening) await listening;
    },
    rows(item, media, add, away, showing) {
      const title = heading('Changes in the music', ' ');
      const note = title.querySelector('p')!;
      note.setAttribute('role', 'status');
      const does = (words: string, change: (project: Project, id: string) => Project, done: string, not: string) =>
        button(words, () => say(editor.edit((from) => change(from, media)) ? done : not));
      const many = group(
        does('Fewer marks', fewer, 'Fewer changes are marked', 'None are marked.'),
        does('More marks', more, 'More changes are marked', 'No more changes were heard.'),
      );
      const beat = switchRow('Show the steady beat too', (is) => steady.set(is));
      const fits = button('Fit cuts to the music', fit);
      add(title, fits, many, beat.element);
      const counted = [
        group(
          does('Half as many', half, 'Half as many beats', 'There are too few beats for that.'),
          does('Twice as many', twice, 'Twice as many beats', 'They would be too near to each other.'),
        ),
        does('Start bars a beat later', later, 'Bars begin one beat later', 'There are no beats here.'),
      ];
      const there = document.createElement('p');
      away('Beats', () => add(there, ...counted));
      showing((project) => {
        const its = project.media.find(({ id }) => id === media);
        const not = deaf.has(media) || !has(media) ? 'This sound could not be read.' : 'Listening to the music…';
        const here = findItem(project, item)?.item;
        const marked = here && turnsOn(project, here).length;
        const words = !its?.turns
          ? not
          : marked
            ? `${marked === 1 ? 'One change is' : `${marked} changes are`} marked. Cuts and edges snap to ${marked === 1 ? 'it' : 'them'}.`
            : its.turns.marked
              ? 'None of its changes are in this part of it.'
              : 'No clear change was heard, so none is marked.';
        if (note.textContent !== words) note.textContent = words;
        fits.hidden = !marked;
        many.hidden = !its?.turns?.at.length;
        const rate = its?.beats && rateOf(its.beats);
        beat.element.hidden = !rate;
        beat.show(steady.is());
        there.textContent = rate ? `${Math.round(rate)} a minute` : its?.beats ? 'No clear beat was found.' : not;
        for (const one of counted) one.hidden = !rate;
      });
    },
  };
}
