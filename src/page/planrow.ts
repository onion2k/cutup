/**
 * The plan on the timeline: a row of names under the times, each as long as the plan has it and where that is, a faint line down
 * all layers where each begins, and past the end of the video an empty place among the pictures for each that is still to come.
 * It is a guide, and the same for all videos of a pack, so nothing that is done on the timeline moves any of it.
 */
import type { Project } from '../core/project';
import { planOf, type Section } from '../core/plan';
import { lengthOf } from '../core/project';
import { mainOf } from '../core/shots';
import type { Chosen } from './choosing';
import { isOpen, setOpen } from './folds';
import type { Lit } from './lively';
import { canFold, createFront } from './fronts';
import { spoken } from './scale';

/** The name of what is remembered of somebody who wants none of this on the timeline. */
export const HIDDEN = 'no plan';
/** And of somebody who has its row folded to a strip, where the script still goes by it. */
const SHUT = 'shut plan';

export interface PlanRow {
  readonly on: boolean;
  /** Where it ends, in frames. */
  ends(project: Project): number;
  /** What is in the row, what lies over all rows, and from when to when each part of the row is. */
  show(project: Project, chosen: Chosen | undefined, scale: number): { readonly row: readonly HTMLElement[]; readonly over: readonly HTMLElement[]; readonly spans: readonly Lit[] }; // prettier-ignore
  /** Puts the places over the layer they are of, once that is where it is to be. */
  lie(): void;
}

const isShut = () => isOpen(SHUT) && canFold();

const APART = 4;
/** About how wide a letter is, and what is round the words of a button, in pixels, by which a name is said whole or not at all. */
const LETTER = 6;
const ROUND = 18;
/** A name with nothing round it may go this far past its end, up to where the next one's begins. */
const SPARE = 8;
/** Narrower than this an empty place has no room for what goes in it. */
const ROOMY = 52;
/** The least that an empty place can be, with its name on its side. */
const SIDEWAYS = 14;

const beginning = ({ shots }: Section) => shots.map(({ says, sees }) => says.trim() || sees.trim()).find(Boolean);
const isThere = ({ spans }: Section) => spans.length > 0;
/** How the video stands to it, for whoever hears it. */
const stands = (one: Section) => (isThere(one) ? 'there' : one.shots.length ? 'written, and not in the video yet' : 'not there yet'); // prettier-ignore

/** `again` has all of the timeline shown, once its row was folded or unfolded. */
export function createPlanRow(rows: HTMLElement, again: () => void): PlanRow {
  const [head, lane] = [document.createElement('div'), document.createElement('div')];
  [head.className, head.textContent] = ['head plan', 'Plan'];
  lane.className = 'plan';
  const front = createFront(head, () => {
    setOpen(SHUT, !isOpen(SHUT));
    again();
  });
  lane.setAttribute('role', 'group');
  lane.setAttribute('aria-label', 'Plan');
  const kept = new Map<string, HTMLElement>();
  let used = new Set<string>();
  const element = (key: string, tag: 'button' | 'div', kind: string) => {
    used.add(key);
    let one = kept.get(key);
    if (!one) {
      one = document.createElement(tag);
      if (one instanceof HTMLButtonElement) one.type = 'button';
      kept.set(key, one);
    }
    // One that was empty may be there by now.
    if (one.dataset.look !== kind) one.className = one.dataset.look = kind;
    return one;
  };
  /** The words of a button, without its own being made again for nothing. */
  const say = (one: HTMLElement, name: string, soft: string) => {
    const key = `${name}\n${soft}`;
    if (one.dataset.says === key) return;
    one.dataset.says = key;
    const [first, second] = [document.createElement('span'), document.createElement('span')];
    [first.textContent, second.textContent, second.className] = [name, soft, 'soft'];
    one.replaceChildren(first, ...(soft ? [second] : []));
  };
  let main: string | undefined;
  let places: HTMLElement[] = [];

  return {
    get on() {
      return !isOpen(HIDDEN);
    },
    ends(project) {
      return this.on && !isShut() ? Math.max(0, ...planOf(project).map(({ due }) => due?.to ?? 0)) : 0;
    },
    show(project, chosen, scale) {
      used = new Set();
      places = [];
      const all = this.on ? planOf(project).flatMap((one) => (one.due ? [{ ...one, due: one.due }] : [])) : [];
      if (!all.length) return { row: [], over: [], spans: [] };
      const shut = isShut();
      front.show('the plan', shut);
      lane.classList.toggle('shut', shut);
      if (shut) {
        lane.replaceChildren();
        return { row: [front.element, lane], over: [], spans: [] };
      }
      main = mainOf(project)?.id;
      const end = lengthOf(project);
      const over: HTMLElement[] = [];
      /** One of the row, and of what lies over it, both of which are pressed for the same. */
      const put = (key: string, kind: string, { id }: Section, from: number, to: number) => {
        const one = element(key, 'button', kind);
        [one.dataset.kind, one.dataset.id] = ['part', id];
        one.style.setProperty('--at', `${from * scale}px`);
        one.style.width = `${Math.max(0, (to - from) * scale - APART)}px`;
        one.setAttribute('aria-pressed', String(chosen?.kind === 'part' && chosen.id === id));
        return one;
      };
      const names = all.map((section, i) => {
        const { name, hint, best, due } = section;
        const width = (due.to - due.from) * scale;
        // By its place, as one that is filled in goes by another id, and whoever is on it stays there.
        const one = put(`name ${i}`, isThere(section) ? 'section' : 'section away', section, due.from, due.to);
        const long = name.length * LETTER;
        const tight = long + ROUND > width;
        const named = !tight || long <= width + SPARE;
        one.classList.toggle('tight', tight);
        say(one, named ? name : '', long + best.length * LETTER + 2 * ROUND <= width ? best : '');
        one.title = `${name}, ${best}: ${hint}`;
        one.setAttribute(
          'aria-label',
          `${name}, ${stands(section)}, ${due.from ? `planned at ${spoken(due.from)}` : 'planned first'}, ${best}`,
        );
        if (due.from) {
          const rule = element(`rule ${i}`, 'div', 'rule');
          rule.style.setProperty('--at', `${due.from * scale - APART / 2}px`);
          over.push(rule);
        }
        // Where the video is already, its pictures are what there is to see.
        const from = Math.max(due.from, end ? end + APART / scale : 0);
        if (!isThere(section) && (due.to - from) * scale > SIDEWAYS) {
          const place = put(`place ${i}`, 'place', section, from, due.to);
          const slim = (due.to - from) * scale <= ROOMY;
          place.classList.toggle('slim', slim);
          // There is no room for what goes in it, so it has its name, unless that is over it.
          say(place, !slim ? (beginning(section) ?? hint) : named ? '' : name, '');
          place.title = `${name}: ${hint}`;
          // The name over it is there for the keyboard, and for whoever hears it.
          place.tabIndex = -1;
          place.setAttribute('aria-label', `${name}: ${hint}`);
          place.setAttribute('aria-hidden', 'true');
          places.push(place);
          over.push(place);
        }
        return one;
      });
      names.forEach((one, i) => lane.children[i] !== one && lane.insertBefore(one, lane.children[i] ?? null));
      while (lane.children.length > names.length) lane.lastElementChild!.remove();
      for (const key of kept.keys()) if (!used.has(key)) kept.delete(key);
      return { row: [front.element, lane], over, spans: names.map((element, i) => ({ ...all[i]!.due, element })) };
    },
    lie() {
      const its = main && rows.querySelector<HTMLElement>(`.lane[data-layer="${main}"]`);
      if (!its || !places.length) return;
      const [top, height] = [its.offsetTop, its.offsetHeight];
      for (const one of places) Object.assign(one.style, { top: `${top}px`, height: `${height}px` });
    },
  };
}
