/**
 * The plan on the timeline: a row of names under the times, a faint line down all layers where each part begins, and an empty
 * place among the pictures for each that is still to come, which says what goes in it. A place takes no time: what is to come
 * before the video stands before its first frame. With nothing there at all the parts stand beside each other, all as wide.
 */
import type { Project } from '../core/project';
import { KINDS, planOf, type Section } from '../core/plan';
import { mainOf } from '../core/shots';
import type { Chosen } from './choosing';
import { isOpen } from './folds';
import { spoken } from './scale';

/** The name of what is remembered of somebody who wants none of this on the timeline. */
export const HIDDEN = 'no plan';

export interface PlanRow {
  readonly on: boolean;
  /** How wide what is to come before the video is, and what is after it, and all of it where there is nothing yet. */
  room(project: Project, wide: number, narrow: boolean): { readonly before: number; readonly after: number; readonly all: number }; // prettier-ignore
  /** What is in the row, and what lies over all rows. */
  show(project: Project, chosen: Chosen | undefined, scale: number): { readonly row: readonly HTMLElement[]; readonly over: readonly HTMLElement[] }; // prettier-ignore
  /** Puts the places over the layer they are of, once that is where it is to be. */
  lie(): void;
}

const APART = 4;
/** Narrower than these there is no room for a name, or for how long it is beside that, in pixels. */
const NAMED = 34;
const TIMED = 104;

const isThere = ({ spans }: Section) => spans.length > 0;
const beginning = ({ shots }: Section) => shots.map(({ says, sees }) => says.trim() || sees.trim()).find(Boolean);

export function createPlanRow(rows: HTMLElement): PlanRow {
  const [head, lane] = [document.createElement('div'), document.createElement('div')];
  [head.className, head.textContent] = ['head plan', 'Plan'];
  lane.className = 'plan';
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
    if (one.className !== kind) one.className = kind;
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

  /** What there is of it, by where it is: before the video, in it or after it. */
  const sorted = (project: Project) => {
    const all = planOf(project);
    const some = all.some(isThere);
    const last = all.findLastIndex((one) => isThere(one) && one.kind !== 'credits');
    // The hook is the one thing that is before everything. What is missing in the middle has its shots in the script.
    const before = some ? all.filter((one) => one.kind === 'hook' && !isThere(one)) : [];
    const after = some ? all.filter((one, i) => !isThere(one) && i > last && one.kind !== 'hook') : [];
    return { all, some, before, after };
  };
  const wideOf = (narrow: boolean) => (narrow ? 104 : 136);
  let [each, whole] = [wideOf(false), 0];

  return {
    get on() {
      return !isOpen(HIDDEN);
    },
    room(project, wide, narrow) {
      if (!this.on) return { before: 0, after: 0, all: 0 };
      each = wideOf(narrow);
      const { all, some, before, after } = sorted(project);
      whole = some ? 0 : Math.max(wide - APART, all.length * each);
      return { before: before.length * each, after: after.length * each + APART, all: whole + APART };
    },
    show(project, chosen, scale) {
      used = new Set();
      places = [];
      if (!this.on) return { row: [], over: [] };
      main = mainOf(project)?.id;
      const { all, some, before, after } = sorted(project);
      const credited = all.some((one) => one.kind === 'credits' && isThere(one));
      const names: HTMLElement[] = [];
      const over: HTMLElement[] = [];
      /** One of the row, and of what lies over it, both of which are pressed for the same. */
      const put = (key: string, kind: string, section: Section, left: number, width: number) => {
        const one = element(key, 'button', kind);
        [one.dataset.kind, one.dataset.id] = ['part', section.id];
        one.style.setProperty('--at', `${left}px`);
        one.style.width = `${Math.max(0, width)}px`;
        one.setAttribute('aria-pressed', String(chosen?.kind === 'part' && chosen.id === section.id));
        return one;
      };
      const rule = (key: string, left: number) => {
        const one = element(`rule ${key}`, 'div', 'rule');
        one.style.setProperty('--at', `${left}px`);
        over.push(one);
      };
      /** One that is not in the video yet: its name, and under that a place for it. */
      const empty = (section: Section, left: number, width: number) => {
        const { id, kind, name, shots, seconds } = section;
        const words = beginning(section);
        const about = shots.length && seconds ? `about ${Math.round(seconds)} s` : '';
        const best = kind === 'title' || kind === 'credits' ? '' : KINDS[kind].best.replace(' seconds', ' s');
        const one = put(`name ${id}`, 'section away', section, left, width - APART);
        say(one, name, width > TIMED ? about || best : '');
        one.setAttribute('aria-label', `${name}, ${shots.length ? 'written, and not in the video yet' : 'not there yet'}, best ${KINDS[kind].best}`); // prettier-ignore
        names.push(one);
        const place = put(`place ${id}`, 'place', section, left, width - APART);
        // No time can be made for it between the last chapter and credits that are there already, so its words say where it goes.
        const inside = kind === 'close' && credited;
        say(place, words ?? (inside ? 'A question, before the credits' : KINDS[kind].hint), '');
        // The name over it is there for the keyboard, and for whoever hears it.
        place.tabIndex = -1;
        place.setAttribute('aria-hidden', 'true');
        places.push(place);
        over.push(place);
      };

      if (!some) {
        const width = whole / all.length;
        all.forEach((section, i) => {
          empty(section, i * width, width);
          if (i) rule(section.id, i * width - APART / 2);
        });
      } else {
        before.forEach((section, i) => empty(section, (i - before.length) * each, each));
        let end = 0;
        const spans = all.flatMap((section) => section.spans.map((span, k) => ({ section, span, k })));
        spans.sort((a, b) => a.span.from - b.span.from);
        for (const { section, span, k } of spans) {
          const { id, name, seconds, long } = section;
          const [left, width] = [span.from * scale, (span.to - span.from) * scale];
          const one = put(`name ${id}${k ? ` ${k}` : ''}`, 'section', section, left, width - 2);
          const lasts = `${Math.round(seconds)} s${long ? ', long' : ''}`;
          say(one, width > NAMED ? name : '', width > TIMED ? lasts : '');
          one.title = `${name}, ${lasts}`;
          one.setAttribute('aria-label', `${name}, from ${spoken(span.from)}, lasts ${Math.round(seconds)} seconds${long ? `, which is long: it is best ${KINDS[section.kind].best}` : ''}`); // prettier-ignore
          names.push(one);
          if (span.from) rule(`${id} ${k}`, left - 1);
          end = Math.max(end, span.to);
        }
        after.forEach((section, i) => empty(section, end * scale + APART + i * each, each));
      }
      // In the order they come, for the keyboard, and only where that is another, so that none loses it.
      names.forEach((one, i) => lane.children[i] !== one && lane.insertBefore(one, lane.children[i] ?? null));
      while (lane.children.length > names.length) lane.lastElementChild!.remove();
      for (const key of kept.keys()) if (!used.has(key)) kept.delete(key);
      return { row: [head, lane], over };
    },
    lie() {
      const its = main && rows.querySelector<HTMLElement>(`.lane[data-layer="${main}"]`);
      if (!its || !places.length) return;
      const [top, height] = [its.offsetTop, its.offsetHeight];
      for (const one of places) Object.assign(one.style, { top: `${top}px`, height: `${height}px` });
    },
  };
}
