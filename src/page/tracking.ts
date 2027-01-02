/**
 * The rows that say which layers are in the file that is exported, and with what of them. It is kept for as long as the page
 * is open and goes back to all of them with a reload, so that nobody exports one without its sound because of last week.
 */
import type { Project } from '../core/project';
import { ALL_IN, hasCues, isLeft, partsOf, tracksIn, type Left } from '../core/tracks';
import { layerName } from './choosing';
import { fold } from './folds';
import { button, selectRow } from './rows';

export interface Tracking {
  readonly element: HTMLElement;
  /** What is left out as it is now chosen. */
  readonly left: Left;
  show(project: Project): void;
}
const CUES = 'Sounds on transitions and titles';
const BOTH = [
  ['all', 'Picture and sound'],
  ['picture', 'Picture only, sound muted'],
  ['sound', 'Sound only, picture hidden'],
  ['none', 'Neither'],
] as const;
const PICTURE = [
  ['all', 'Shown'],
  ['none', 'Hidden'],
] as const;
const SOUND = [
  ['all', 'Heard'],
  ['none', 'Muted'],
] as const;

/** What is left out, by what each layer is called, as a sentence, or nothing. */
export function leftWords(project: Project, left: Left): string {
  const all = tracksIn(project).flatMap(({ id, seen, heard }) => {
    const [name, hidden, muted] = [layerName(project, id), seen && left.unseen.includes(id), heard && left.unheard.includes(id)]; // prettier-ignore
    return [...(hidden ? [`${name} hidden`] : []), ...(muted ? [`${name} muted`] : [])];
  });
  if (left.uncued && hasCues(project)) all.push(`${CUES.toLowerCase()} muted`);
  return all.length ? `Exported with ${all.join(', ')}.` : '';
}

/** `muted` are the layers that are not heard on the page, and `changed` is told whenever something else is chosen. */
export function createTracking(muted: () => readonly string[], changed: () => void): Tracking {
  let left = ALL_IN;
  const element = fold('Tracks', 'tracks');
  element.id = 'tracks';
  const summary = element.querySelector('summary')!;
  const [rows, said, words, too] = ['div', 'div', 'p', 'p'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
  said.className = 'muted-too';
  words.id = 'muted-said';
  too.id = 'tracks-said';
  too.setAttribute('role', 'status');
  let quiet: readonly string[] = [];
  const put = (next: Left) => {
    left = next;
    changed();
  };
  const both = button('Mute in the video too', () => {
    put({ ...left, unheard: [...left.unheard, ...quiet] });
    // The button that was pressed is gone.
    if (element.open) rows.querySelector('select')?.focus();
    else summary.focus();
  });
  said.append(words, both);
  rows.className = 'tracks';
  element.append(rows);
  const held = document.createElement('div');
  held.append(element, said, too);
  const made = new Map<string, ReturnType<typeof selectRow>>();
  const choose = (id: string, value: string) => {
    const its = (all: readonly string[], is: boolean) => [...all.filter((one) => one !== id), ...(is ? [id] : [])];
    put({
      ...left,
      unseen: its(left.unseen, value === 'sound' || value === 'none'),
      unheard: its(left.unheard, value === 'picture' || value === 'none'),
    });
  };
  let listed = '';
  return {
    element: held,
    get left() {
      return left;
    },
    show(project) {
      const tracks = tracksIn(project);
      const cues = hasCues(project);
      const names = tracks.map(({ id, seen, heard }) => [id, layerName(project, id), seen, heard] as const);
      // Made again only where there are others, or whoever chooses by the keyboard would lose their place.
      if (listed !== (listed = JSON.stringify([names, cues]))) {
        made.clear();
        for (const [id, name] of names)
          made.set(
            id,
            selectRow(name, (value) => choose(id, value)),
          );
        if (cues)
          made.set(
            '',
            selectRow(CUES, (value) => put({ ...left, uncued: value === 'none' })),
          );
        rows.replaceChildren(...[...made.values()].map((row) => row.element));
      }
      let out = 0;
      for (const { id, seen, heard } of tracks) {
        const [hidden, muted] = [seen && left.unseen.includes(id), heard && left.unheard.includes(id)];
        if (hidden || muted) out++;
        const now = (hidden || !seen) && (muted || !heard) ? 'none' : hidden ? 'sound' : muted ? 'picture' : 'all';
        made.get(id)!.show({ now, all: seen && heard ? BOTH : seen ? PICTURE : SOUND });
      }
      if (cues && left.uncued) out++;
      made.get('')?.show({ now: left.uncued ? 'none' : 'all', all: SOUND });
      summary.textContent = out ? `Tracks: ${out} hidden or muted` : 'Tracks: all in the video';
      quiet = muted().filter((id) => !left.unheard.includes(id));
      said.hidden = !quiet.length;
      words.textContent = quiet.length ? `Muted here while you edit, but heard in the video: ${quiet.map((id) => layerName(project, id)).join(', ')}.` : ''; // prettier-ignore
      const [was, is] = [isLeft(partsOf(project, ALL_IN)), isLeft(partsOf(project, left))];
      const [unseen, unheard] = [was.picture && !is.picture, was.sound && !is.sound];
      const all = unseen && unheard ? 'No picture and no sound is left in it.' : unseen ? 'No picture is left in it, only sound.' : unheard ? 'No sound is left in it.' : ''; // prettier-ignore
      if (too.textContent !== all) too.textContent = all;
    },
  };
}
