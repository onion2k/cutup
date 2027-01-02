/**
 * The script: a box for what is said in each shot and one for what is seen, in the order they come. It is typed as any text
 * is, where Enter begins the next shot and Backspace at the start of one joins it to the last. The captions are woven in, each
 * under the sentence that it says, by `core/weaving.ts`. There are three timelines: what is on the screen, the script, and the
 * captions at the right. Either can be seen alone. All of this is fetched once its panel is opened.
 */
import type { Captioned } from '../core/captions';
import { findItem, idOf } from '../core/edits';
import { BRIEF } from '../core/shots';
import { woven, type Sight, type Woven } from '../core/weaving';
import { LONGEST, LONGEST_SAID, MOST_SHOTS, RATE, type Project, type Shot } from '../core/project';
import { addPart, KINDS, planOf, titledAfter, type Section } from '../core/plan';
import * as core from '../core/script';
import { itemName } from './choosing';
import type { Editor } from './editor';
import { isOpen } from './folds';
import { HIDDEN } from './planrow';
import { createFilming } from './filming';
import { createFitter } from './fitter';
import { gently } from './lively';
import { createPrompter } from './prompter';
import { ownUndo, write } from './rows';
import { brief, spoken } from './scale';
import { createVoicing, type Around } from './voicing';

/** How long nothing is typed before what comes next is another step back, in milliseconds. */
const REST = 1000;

/** What each thing on the screen is, for whoever does not see its sign. */
const SEEN = {
  video: 'A clip',
  image: 'A picture',
  card: 'A card',
  background: 'The background',
  empty: 'An empty place',
} as const;

/** What is on show: what is said, the captions, or both. */
type View = 'script' | 'captions' | 'both';
const VIEWS = ['script', 'captions', 'both'] as const;
/** In how many steps the ring round what is on the screen fills, as it is some 75 pixels round. */
const RING = 60;
/** What this browser remembers of it. */
const [VIEW, STAYS] = ['cutup script view', 'cutup script stays'] as const;

export interface Scripting {
  show(): void;
  /** Begins a script, with the hook where the plan has one, as that is what is said first. */
  start(): void;
  /** Has this be on show, whatever else is. */
  see(what: 'script' | 'captions'): void;
  /** Whether it goes along with what is played. */
  readonly follows: boolean;
  /** Told with each frame that is shown, and whether it plays. */
  at(frame: number, playing: boolean): void;
  /** Has a shot be in sight, as something of it was chosen, or nothing. */
  choose(shot: string | undefined): void;
}
type OfShot = Extract<Woven, { readonly shot: Shot }>;
interface Row {
  readonly element: HTMLElement;
  /** Goes on typing in what is said, at a place in all of it. */
  type(at: number): void;
  /** Whether what is said in it is being typed in. */
  readonly typed: boolean;
  /** `section` is the part of the plan that begins with it, where one does. */
  show(its: OfShot, i: number, section: Section | undefined): void;
  /** Marks what is said at a frame, and gives it. */
  at(frame: number | undefined): HTMLElement | undefined;
}
/** A part of what is said, in a box of its own. What is between it and the next is `gap`. */
interface Line {
  readonly element: HTMLElement;
  readonly when: HTMLButtonElement;
  readonly box: HTMLTextAreaElement;
  /** What comes on the screen while it is said. */
  readonly seen: HTMLElement;
  gap: string;
  at: number | undefined;
}

/** Puts these in it in this order, and nothing else of them. Whatever has the keyboard goes on having it. */
const place = (parent: HTMLElement, all: readonly HTMLElement[]) => {
  const had = document.activeElement;
  const typed = had instanceof HTMLTextAreaElement ? ([had.selectionStart, had.selectionEnd] as const) : undefined;
  for (const one of [...parent.children]) if (!all.includes(one as HTMLElement)) one.remove();
  all.forEach((one, i) => {
    if (parent.children[i] !== one) parent.insertBefore(one, parent.children[i] ?? null);
  });
  if (!typed || document.activeElement === had || !all.some((one) => one.contains(had))) return;
  (had as HTMLTextAreaElement).focus({ preventScroll: true });
  (had as HTMLTextAreaElement).setSelectionRange(...typed);
};

const icon = (name: string) => {
  const [held, use] = ['svg', 'use'].map((tag) => document.createElementNS('http://www.w3.org/2000/svg', tag));
  use!.setAttribute('href', `#i-${name}`);
  held!.append(use!);
  return held!;
};

/** How long a part is to be, in seconds. Nothing for one that is not in the plan. */
const plannedFor = ({ due }: Section) => due && Math.round((due.to - due.from) / RATE);
/** The heading of a part: its name, how long it is, and what the plan says goes in it. */
const sayPart = (button: HTMLElement, { name, hint, due }: Section, lasts: string) => {
  const key = JSON.stringify([name, lasts, hint, !!due]);
  if (button.dataset.says === key) return;
  button.dataset.says = key;
  const all = [name, lasts, ...(due ? [hint] : [])].map((one) => Object.assign(document.createElement('span'), { textContent: one })); // prettier-ignore
  all[1]!.className = 'soft';
  if (all[2]) all[2].className = 'soft hint';
  button.replaceChildren(...all);
};

export function createScripting(
  editor: Editor,
  say: (words: string) => void,
  around: Around & {
    /** Goes to a part of the plan. */
    readonly part: (id: string) => void;
    /** All captions, and the row of each. */
    readonly captions: () => { readonly all: readonly Captioned[]; readonly rows: readonly HTMLElement[] };
    /** Told which shot is worked on. */
    readonly on: (shot: string) => void;
  },
): Scripting {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [list, about, said] = [find('shots'), find('script-about'), find('script-said')];
  const [adds, reads] = [find<HTMLButtonElement>('add-shot'), find<HTMLButtonElement>('read')];
  const prompter = createPrompter();
  const voicing = createVoicing(editor, around, say, (words) => {
    said.textContent = words;
    find('settings-said').textContent = words;
  });
  const filming = createFilming(editor, around, say, (words) => (said.textContent = words));
  const fitter = createFitter(editor, { box: find('fitting'), asks: find<HTMLButtonElement>('fit-again'), say });
  const rows = new Map<string, Row>();
  const script = () => editor.project.script ?? [];
  const full = `A script can have ${MOST_SHOTS} shots at most.`;

  /** Makes a change, and says why where it could not be made. */
  const edit = (change: Parameters<Editor['edit']>[0], why = '', doing?: string) => {
    const done = editor.edit(change, doing ? { doing } : {});
    said.textContent = done ? '' : why;
    return done;
  };
  const settle = () => {
    clearTimeout(resting);
    editor.settle();
  };
  let resting: ReturnType<typeof setTimeout> | undefined;
  /** The project as the typing began, in a shot that is still to say something else than in the video before. */
  let began: Project | undefined;
  /** Goes on typing in what is said in a shot, at a place in it. */
  const goTo = (i: number, at = 0) => rows.get(script()[i]?.id ?? '')?.type(at);
  const begin = (after?: string) => {
    if (edit((from) => core.addShot(from, {}, after), full)) rows.get(idOf(editor.project))?.type(0);
  };

  /** The one that all there is to do with it is on show for. The others have only their words and their clips, for all to be in sight. */
  let on = '';
  let [held, wanted] = [false, ''];
  const showOn = () => {
    around.on(on);
    rows.forEach(({ element }, id) => {
      const is = id === on;
      element.classList.toggle('on', is);
      const more = element.querySelector<HTMLElement>('.opens')!;
      more.textContent = is ? 'Less' : 'More';
      more.setAttribute('aria-expanded', String(is));
    });
  };
  const openUp = (id: string) => {
    // The press may have been the one that took it out.
    if (!rows.has(id)) return;
    wanted = id;
    // Not under a pointer that is still down, or what it pressed would be gone from under it.
    if (held || on === id) return;
    on = id;
    showOn();
  };
  list.addEventListener('pointerdown', () => (held = true));
  for (const up of ['pointerup', 'pointercancel'])
    window.addEventListener(up, () => {
      if (!held) return;
      setTimeout(() => {
        held = false;
        if (wanted) openUp(wanted);
      });
    });

  const make = (id: string): Row => {
    const element = document.createElement('li');
    const [top, title, lasts, there, space] = ['div', 'h3', 'span', 'span', 'span'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
    const [handle, away, opens] = ['button', 'button', 'button'].map((tag) => document.createElement(tag)) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement]; // prettier-ignore
    [there.className, opens.type, opens.className] = ['there', 'button', 'opens'];
    opens.addEventListener('click', (event) => {
      if (on !== id) return;
      // The press is on the shot as well, which would only open it again.
      event.stopPropagation();
      [on, wanted] = ['', ''];
      showOn();
    });
    [top.className, lasts.className, space.className] = ['top', 'soft', 'space'];
    [handle.type, handle.className, handle.title] = [
      'button',
      'icon handle',
      'Drag it, or press the up and down arrows',
    ];
    [away.type, away.className, away.title] = ['button', 'icon', 'Delete this shot'];
    handle.append(icon('grip'));
    away.append(icon('delete'));
    const typing = (box: HTMLTextAreaElement, key: 'says' | 'sees', value: () => string) => {
      [box.maxLength, box.rows] = [LONGEST_SAID, 1];
      box.addEventListener('input', () => {
        edit((from) => core.changeShot(from, id, { [key]: value() }), '', `${id} ${key}`);
        clearTimeout(resting);
        resting = setTimeout(settle, REST);
      });
      // A title that waits for the script is not written letter by letter, but once somebody has done with typing.
      box.addEventListener('focus', () => {
        const { project } = editor;
        began = project.script?.some((one) => one.id === id && one.like) ? project : undefined;
      });
      box.addEventListener('blur', () => {
        const was = began;
        if (key === 'says' && was) editor.edit((from) => titledAfter(was, from), { doing: `${id} ${key}` });
        settle();
      });
    };
    const sees = { label: document.createElement('label'), box: document.createElement('textarea') };
    const seen = document.createElement('span');
    [sees.label.className, sees.box.placeholder, seen.textContent] = ['sees', 'What is seen, if you like', 'Visuals'];
    typing(sees.box, 'sees', () => sees.box.value);
    sees.label.append(seen, sees.box);

    // What is said, in as many boxes as there are parts of it with captions between them.
    const weave = document.createElement('div');
    weave.className = 'weave';
    const lines: Line[] = [];
    const said = () => lines.map(({ box, gap }) => (box.value ? box.value + gap : '')).join('');
    /** Where the words of one begin in all that is said. */
    const startOf = (k: number) => lines.slice(0, k).reduce((sum, { box, gap }) => sum + (box.value ? box.value.length + gap.length : 0), 0); // prettier-ignore
    const typeAt = (at: number) => {
      const k = Math.max(0, lines.findLastIndex((_, i) => startOf(i) <= at)); // prettier-ignore
      const box = lines[k]?.box;
      const to = Math.min(at - startOf(k), box?.value.length ?? 0);
      box?.focus();
      box?.setSelectionRange(to, to);
    };
    const isTyped = () => lines.some(({ box }) => box === document.activeElement);
    // One that is typed in stays the box it was, or it would be cut in two under whoever types. That is made good after.
    weave.addEventListener('focusout', ({ relatedTarget }) => {
      if (lines.length && lines.some(({ box }) => box === relatedTarget)) return;
      setTimeout(() => {
        if (!element.isConnected || isTyped()) return;
        shown = undefined;
        show();
      });
    });
    const [voice, film] = [voicing.row(id), filming.row(id, element)];
    const part = document.createElement('button');
    [part.type, part.className] = ['button', 'its-part'];
    part.addEventListener('click', () => begins && around.part(begins));
    top.append(handle, title, part, lasts, there, space, opens, away);
    element.className = 'shot';
    const card = document.createElement('div');
    card.className = 'card';
    const rest = document.createElement('div');
    rest.className = 'rest';
    rest.append(sees.label, voice.element, film.element);
    card.append(top, weave, rest);
    element.append(card);
    element.addEventListener('focusin', () => openUp(id));
    element.addEventListener('click', () => openUp(id));
    const where = () => script().findIndex((one) => one.id === id);

    const makeLine = (): Line => {
      const [held, when, box] = [document.createElement('div'), document.createElement('button'), document.createElement('textarea')]; // prettier-ignore
      [held.className, when.type, when.className] = ['en says', 'button', 'when'];
      held.append(box, when);
      const line: Line = { element: held, when, box, seen: document.createElement('div'), gap: '', at: undefined };
      line.seen.className = 'seen-now';
      const k = () => lines.indexOf(line);
      const goes = () => line.at !== undefined && around.go(line.at);
      when.addEventListener('click', goes);
      // A press on one goes to where it is said, but not one to put the caret elsewhere in it.
      let fresh = false;
      box.addEventListener('pointerdown', () => (fresh = document.activeElement !== box));
      box.addEventListener('click', () => {
        if (fresh) goes();
        fresh = false;
      });
      typing(box, 'says', said);
      box.addEventListener('keydown', (event) => {
        // An Enter that ends a word being composed, as in Japanese, is part of the typing.
        if (event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
        const before = startOf(k());
        const [at, to] = [before + box.selectionStart, before + box.selectionEnd];
        const i = where();
        if (event.key === 'Enter') {
          event.preventDefault();
          settle();
          if (edit((from) => core.splitShot(from, id, at, to), full)) goTo(i + 1);
        } else if (event.key === 'Backspace' && !box.selectionEnd && k() > 0) {
          event.preventDefault();
          const last = lines[k() - 1]!.box;
          last.focus();
          last.setSelectionRange(last.value.length, last.value.length);
        } else if (event.key === 'Backspace' && !at && !to && i > 0) {
          event.preventDefault();
          settle();
          const [before, own] = [script()[i - 1]!.says, script()[i]!.says];
          const place = before.length + (before && own ? 1 : 0);
          if (edit((from) => core.joinShot(from, id), 'The two together are longer than a shot can be.')) goTo(i - 1, place); // prettier-ignore
        }
      });
      box.addEventListener('paste', (event) => {
        const text = event.clipboardData?.getData('text/plain') ?? '';
        const before = startOf(k());
        const [from, to, value] = [before + box.selectionStart, before + box.selectionEnd, said()];
        const parts = core.partsOf(text).length;
        // What stays in one shot the browser puts in itself.
        if (!parts || (parts < 2 && value.length - (to - from) + text.length <= LONGEST_SAID)) return;
        event.preventDefault();
        settle();
        const [i, many] = [where(), script().length];
        if (
          !edit((project) => core.pasteShots(project, id, from, to, text), `There is no room for all of that. ${full}`)
        )
          return;
        const more = script().length - many;
        goTo(i + more, script()[i + more]!.says.length - value.slice(to).trimEnd().length);
        say(`It is ${more + 1} shots`);
      });
      return line;
    };
    sees.box.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return;
      event.preventDefault();
      settle();
      if (script()[where() + 1]) goTo(where() + 1);
      else begin(id);
    });

    const move = (to: number) => {
      const was = where();
      if (edit((from) => core.moveShot(from, id, to))) say(`Shot ${was + 1} is now shot ${where() + 1}`);
    };
    handle.addEventListener('keydown', (event) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!by) return;
      event.preventDefault();
      if (script()[where() + by]) move(where() + by);
      element.scrollIntoView({ block: 'nearest' });
    });
    handle.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      event.preventDefault();
      // It is the one that has the keyboard that stays put while the others go round it. See `arrange`.
      handle.focus();
      const drag = editor.drag();
      const over = new AbortController();
      const { signal } = over;
      const was = where();
      element.classList.add('held');
      const stop = (how: 'end' | 'cancel') => {
        over.abort();
        element.classList.remove('held');
        drag[how]();
        if (where() !== was) say(`Shot ${was + 1} is now shot ${where() + 1}`);
      };
      const mine = (by: (event: PointerEvent) => void) => (moved: PointerEvent) => {
        if (moved.pointerId === event.pointerId) by(moved);
      };
      window.addEventListener('pointermove', mine(({ clientY }) => {
        const above = script().filter((one) => {
          const box = one.id !== id && rows.get(one.id)?.element.querySelector('.card')!.getBoundingClientRect();
          return box && box.top + box.height / 2 < clientY;
        });
        drag.to((from) => core.moveShot(from, id, above.length));
        element.scrollIntoView({ block: 'nearest' });
      }), { signal }); // prettier-ignore
      window.addEventListener('pointerup', mine(() => stop('end')), { signal }); // prettier-ignore
      window.addEventListener('pointercancel', mine(() => stop('cancel')), { signal }); // prettier-ignore
      window.addEventListener('keydown', ({ key }) => key === 'Escape' && stop('cancel'), { signal });
    });
    away.addEventListener('click', () => {
      const i = where();
      edit((from) => core.removeShot(from, id));
      say(`Shot ${i + 1} is gone. Undo brings it back.`);
    });

    /** Cuts what is said into its boxes, or leaves those it has where they say just that and one is typed in. */
    const cut = ({ shot, strands }: OfShot, i: number) => {
      if (!lines.length || !isTyped() || said() !== shot.says) {
        while (lines.length > strands.length) lines.pop();
        while (lines.length < strands.length) lines.push(makeLine());
        strands.forEach(({ from, to }, k) => {
          const line = lines[k]!;
          line.gap = shot.says.slice(to, strands[k + 1]?.from ?? to);
          write(line.box, shot.says.slice(from, to));
        });
      }
      const captions = around.captions().rows;
      const starts = lines.map((_, k) => startOf(k));
      const held: HTMLElement[][] = lines.map(({ element }) => [element]);
      const seen: Sight[][] = lines.map(() => []);
      for (const line of lines) line.at = undefined;
      for (const strand of strands) {
        const k = Math.max(0, starts.findLastIndex((from) => from <= strand.from)); // prettier-ignore
        lines[k]!.at ??= strand.at;
        held[k]!.push(...strand.captions.flatMap((one) => captions[one] ?? []));
        seen[k]!.push(...strand.sights);
      }
      lines.forEach((line, k) => {
        const part = k ? `, part ${k + 1}` : '';
        line.box.setAttribute('aria-label', `Narration of shot ${i + 1}${part}`);
        const hint = shot.like ?? 'What you say';
        if (line.box.placeholder !== hint) line.box.placeholder = hint;
        line.box.maxLength = LONGEST_SAID - (shot.says.length - line.box.value.length);
        line.when.hidden = line.at === undefined;
        if (line.at === undefined) return;
        line.when.textContent = brief(line.at);
        line.when.setAttribute('aria-label', `Go to shot ${i + 1}${part}, at ${spoken(line.at)}`);
      });
      // What is seen stands beside all that is said meanwhile, however many lines that is.
      let row = 1;
      held.forEach((one, k) => {
        place(lines[k]!.seen, seen[k]!.map(sightOf));
        // Times are in one column, and the same is not there twice. What comes later than the words is below their time.
        const [line, first] = [lines[k]!, seen[k]![0]];
        const same = !!first && (line.at === undefined || brief(first.at) === brief(line.at));
        line.element.classList.toggle('timed', same);
        line.seen.classList.toggle('after', !!first && !same);
        lines[k]!.seen.style.gridRow = `${row} / span ${one.length}`;
        for (const its of one) its.style.gridRow = String(row++);
      });
      place(weave, held.flatMap((one, k) => [lines[k]!.seen, ...one])); // prettier-ignore
    };
    let shown: OfShot | undefined;
    let begins: string | undefined;
    return {
      element,
      type: typeAt,
      get typed() {
        return isTyped();
      },
      show(its, i, section) {
        const { shot } = its;
        begins = section?.id;
        part.hidden = !section;
        part.title = section?.hint ?? '';
        if (section) {
          const [is, planned] = [Math.round(section.seconds), plannedFor(section)];
          sayPart(part, section, `${is} s${planned ? ` of ${planned} s` : ''}${section.long ? ', long' : ''}`);
        }
        const name = `Shot ${i + 1}`;
        if (title.textContent !== name) {
          title.textContent = name;
          handle.setAttribute('aria-label', `Move shot ${i + 1}`);
          away.setAttribute('aria-label', `Delete shot ${i + 1}`);
          opens.setAttribute('aria-label', `All there is to do with shot ${i + 1}`);
          sees.box.setAttribute('aria-label', `Visuals of shot ${i + 1}`);
          shown = undefined;
        }
        voice.show(shot, i);
        film.show(shot, i);
        const sign = voicing.sign(shot);
        if (there.textContent !== sign) there.replaceChildren(...(sign ? [icon('check'), sign] : []));
        if (its === shown) return;
        const same = shown?.shot === shot;
        shown = its;
        cut(its, i);
        if (same) return;
        write(sees.box, shot.sees);
        element.classList.toggle('seen', !!shot.sees.trim());
        // What was said before took so long, which is how long its place is.
        const seconds = Math.ceil(core.runs([shot.like ? { ...shot, says: shot.like } : shot]));
        lasts.hidden = !part.hidden;
        lasts.textContent = seconds ? `${shot.like ? 'was ' : ''}about ${seconds} s` : '';
      },
      at(frame) {
        const k = frame === undefined ? -1 : Math.max(0, lines.findLastIndex(({ at }) => at !== undefined && at <= frame)); // prettier-ignore
        lines.forEach(({ element }, i) => element.classList.toggle('now', i === k));
        return lines[k]?.element;
      },
    };
  };

  /**
   * Puts the rows in this order without touching the one that has the keyboard, which would lose it, as a drag would lose its
   * finger.
   */
  const arrange = (all: readonly HTMLElement[]) => {
    const i = all.findIndex((one) => one.contains(document.activeElement));
    for (let k = i - 1; k >= 0; k--) if (all[k]!.nextSibling !== all[k + 1]) all[k + 1]!.before(all[k]!);
    for (let k = i + 1; k < all.length; k++) {
      if (!k) list.prepend(all[k]!);
      else if (all[k]!.previousSibling !== all[k - 1]) all[k - 1]!.after(all[k]!);
    }
  };

  /** The parts of the plan that no shot is of yet, by their ids, each where it belongs among the shots. */
  /** What is on the screen, a button for each, by its item or by where it begins. */
  const sights = new Map<string, { readonly sight: Sight; readonly element: HTMLButtonElement }>();
  const sightOf = (sight: Sight): HTMLButtonElement => {
    const key = sight.item ?? `background ${sight.at}`;
    const had = sights.get(key);
    const { item, kind, at, lasts, over, changed, by } = sight;
    const found = item === undefined ? undefined : findItem(editor.project, item)?.item;
    const name = found ? itemName(editor.project, found) : '';
    const does = [`${SEEN[kind]}${name && `, ${name}`}`, `from ${spoken(at)} for ${spoken(lasts)}`, by && 'after a transition', changed && 'with effects'].filter(Boolean).join(', '); // prettier-ignore
    if (had && had.element.title === does && had.sight.by === by && had.sight.lasts === lasts) {
      sights.set(key, { sight, element: had.element });
      return had.element;
    }
    const element = had?.element ?? document.createElement('button');
    [element.type, element.className, element.title] = ['button', `sight${over ? ' over-it' : ''}${by ? ' by' : ''}`, does]; // prettier-ignore
    element.setAttribute('aria-label', does);
    const [sign, when, long] = ['span', 'span', 'span'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
    [sign.className, when.className] = ['sign', 'times'];
    sign.append(icon(kind === 'empty' ? 'background' : kind));
    long.append(...(changed ? [icon('effect')] : []), `${Number((lasts / RATE).toFixed(1))} s`);
    when.append(brief(at), long);
    element.replaceChildren(...(by ? [icon('through')] : []), when, sign);
    if (!had)
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        const { sight } = sights.get(key)!;
        // One that comes by a transition is gone to where it is there by itself.
        around.go(sight.at + (sight.by ? Math.min(BRIEF, sight.lasts - 1) : 0));
        if (sight.item !== undefined) editor.choose({ kind: 'item', id: sight.item });
      });
    sights.set(key, { sight, element });
    return element;
  };

  const empties = new Map<string, HTMLElement>();
  const emptyFor = (section: Section): HTMLElement => {
    const { id, kind, spans, seconds } = section;
    let one = empties.get(id);
    if (!one) {
      one = document.createElement('li');
      one.className = 'planned';
      const press = document.createElement('button');
      [press.type, press.className] = ['button', 'its-part'];
      press.addEventListener('click', () => {
        // The cards come by themselves, and clips of no shot are a chapter with nothing to write.
        if (kind === 'title' || kind === 'credits' || one!.dataset.there) return around.part(id);
        const nth = Number(/^chapter (\d+)$/.exec(id)?.[1] ?? 0);
        if (edit((from) => addPart(from, kind, '', nth), full)) rows.get(idOf(editor.project))?.type(0);
      });
      one.append(press);
      empties.set(id, one);
    }
    if (spans.length) one.dataset.there = 'yes';
    else delete one.dataset.there;
    const planned = plannedFor(section);
    const writes = !spans.length && kind !== 'title' && kind !== 'credits';
    const press = one.querySelector<HTMLElement>('.its-part')!;
    press.title = writes ? `Write the ${KINDS[kind].name.toLowerCase()}` : '';
    sayPart(press, section, spans.length ? `${Math.round(seconds)} s${planned ? ` of ${planned} s` : ''}` : `${planned} s`); // prettier-ignore
    // That of a card that is there has it beside it, which `withLoose` puts in.
    if (!spans.length) for (const its of [...one.children]) if (its !== press) its.remove();
    return one;
  };

  ownUndo(find('script-panel'), editor);
  adds.addEventListener('click', () => begin());
  reads.addEventListener('click', () => prompter.open(script()));

  // What is on show of the two, as it was the last time.
  const panel = find('script-panel');
  const remembered = (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const remember = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Then it is only so until the page is closed.
    }
  };
  let view: View = VIEWS.find((one) => one === remembered(VIEW)) ?? 'both';
  const turns = [...panel.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const showView = () => {
    panel.dataset.on = view;
    for (const one of turns) one.setAttribute('aria-pressed', String(one.dataset.view === view));
  };
  const turn = (to: View) => {
    if (to === view) return;
    view = to;
    remember(VIEW, to);
    showView();
    show();
  };
  for (const one of turns) one.addEventListener('click', () => turn(one.dataset.view as View));
  showView();
  const follow = find('follow');
  let follows = remembered(STAYS) !== 'yes';
  const showFollow = () => follow.setAttribute('aria-pressed', String(follows));
  showFollow();
  follow.addEventListener('click', () => {
    follows = !follows;
    remember(STAYS, follows ? 'no' : 'yes');
    showFollow();
  });

  /** What is in no shot, a row for each. */
  const loose: HTMLElement[] = [];
  let all: readonly Woven[] = [];
  let madeOf: { readonly project: Project; readonly view: View; readonly captions: readonly Captioned[] } | undefined;
  /** All of it, worked out again only where something changed. What is as it was stays the very same, for its row to be left alone. */
  const weaveAll = () => {
    const { project } = editor;
    const captions = view === 'script' ? [] : around.captions().all;
    if (madeOf?.project === project && madeOf.view === view && madeOf.captions === captions) return;
    madeOf = { project, view, captions };
    const was = new Map(all.flatMap((one) => (one.shot ? [[one.shot.id, one] as const] : [])));
    all = woven(project, captions).map((one) => {
      const before = one.shot && was.get(one.shot.id);
      return before && before.shot === one.shot && JSON.stringify(before) === JSON.stringify(one) ? before : one;
    });
  };
  /** Puts in what is of no shot, each before the shot that comes after it. A card of the plan has the row of that. */
  const withLoose = (shots: readonly HTMLElement[], parts: readonly Section[]): HTMLElement[] => {
    const held = [...shots];
    const captions = around.captions().rows;
    let many = 0;
    all.forEach((one, i) => {
      if (one.shot) return;
      const [sight] = one.sights;
      const part = sight?.kind === 'card' && parts.find(({ kind, spans }) => (kind === 'title' || kind === 'credits') && spans.some(({ from }) => from === sight.at)); // prettier-ignore
      let row: HTMLElement;
      if (part) {
        row = emptyFor(part);
        place(row, [sightOf(sight), row.querySelector<HTMLElement>('.its-part')!]);
        const was = held.indexOf(row);
        if (was >= 0) held.splice(was, 1);
      } else {
        row = loose[many] ??= document.createElement('li');
        many++;
        row.className = 'loose';
        for (const k of one.captions) if (captions[k]) captions[k].style.gridRow = '';
        place(row, [...one.sights.flatMap((its) => [sightOf(its), nameOf(its)]), ...one.captions.flatMap((k) => captions[k] ?? [])]); // prettier-ignore
      }
      const next = all.slice(i + 1).find(({ shot }) => shot)?.shot;
      const at = next ? held.indexOf(rows.get(next.id)!.element) : -1;
      held.splice(at < 0 ? held.length : at, 0, row);
    });
    for (const one of loose.splice(many)) one.remove();
    return held;
  };
  /** What something in no shot is called, which is beside it where the words would be. */
  const names = new Map<string, HTMLElement>();
  const nameOf = ({ item, kind }: Sight): HTMLElement => {
    const key = item ?? kind;
    const one = names.get(key) ?? document.createElement('p');
    names.set(key, one);
    const found = item === undefined ? undefined : findItem(editor.project, item)?.item;
    one.textContent = found ? itemName(editor.project, found) : SEEN[kind];
    return one;
  };

  let now: HTMLElement | undefined;
  let last = 0;
  const mark = (frame: number, goes: boolean) => {
    last = frame;
    const its = all.findLast((one): one is OfShot => !!one.shot && one.at !== undefined && one.at <= frame && frame < one.ends!); // prettier-ignore
    let line: HTMLElement | undefined;
    for (const [id, row] of rows) {
      const is = id === its?.shot.id;
      if (is) row.element.setAttribute('aria-current', 'true');
      else row.element.removeAttribute('aria-current');
      line = row.at(is ? frame : undefined) ?? line;
    }
    for (const { sight, element } of sights.values()) {
      const is = sight.at <= frame && frame < sight.at + sight.lasts;
      element.classList.toggle('now', is);
      // How much of it is over, as a ring round its sign, in no more steps than can be seen.
      const over = is ? (Math.round(((frame + 1 - sight.at) / sight.lasts) * RING) / RING).toFixed(3) : '';
      if (element.style.getPropertyValue('--over') !== over) element.style.setProperty('--over', over);
    }
    if (line === now) return;
    now = line;
    if (goes && follows && view !== 'captions' && !list.contains(document.activeElement)) line?.scrollIntoView({ block: 'nearest', behavior: gently() }); // prettier-ignore
  };

  // It waits for whoever types to be done.
  let [pressed, waits] = [false, false];
  const calm = () => !pressed && !list.contains(document.activeElement);
  const rests = () => waits && calm() && show();
  list.addEventListener('focusout', () => requestAnimationFrame(rests));
  // What is pressed to leave it is not to move away from under the pointer before that is let go of.
  window.addEventListener('pointerdown', () => (pressed = true), { capture: true });
  for (const up of ['pointerup', 'pointercancel'])
    window.addEventListener(up, () => setTimeout(() => { pressed = false; rests(); })); // prettier-ignore

  let shown: readonly Shot[] | undefined;
  const show = () => {
    if (!list.parentElement!.checkVisibility()) {
      // How it is read aloud is on another page, which is seen without this.
      if (find('settings').checkVisibility()) voicing.show();
      return;
    }
    weaveAll();
    filming.show();
    const script = editor.project.script ?? [];
    voicing.show();
    // Whoever wants no plan on the timeline wants none here either, but is still told apart what the script itself says.
    const planned = !isOpen(HIDDEN);
    const parts = planned || script.some(({ part, chapter }) => part || chapter !== undefined) ? planOf(editor.project) : []; // prettier-ignore
    /** The rows with the parts that have none among them. */
    const inPlan = (): HTMLElement[] => {
      const missing = planned ? parts.filter(({ shots }) => !shots.length) : [];
      for (const [id, one] of empties)
        if (!missing.some((its) => its.id === id)) {
          one.remove();
          empties.delete(id);
        }
      const held = (shots: readonly Shot[]) => shots.flatMap(({ id }) => rows.get(id)?.element ?? []);
      if (!parts.length) return held(script);
      return parts.flatMap((one) => (one.shots.length ? held(one.shots) : planned ? [emptyFor(one)] : []));
    };
    const partOf = ({ id }: Shot) => parts.find(({ shots }) => shots[0]?.id === id);
    // What is typed is not to jump away from whoever types it, but a whole script that comes at once is there to be looked at.
    const came = script.length - (shown?.length ?? 0) > 1;
    waits = !calm();
    if (fitter.show(editor.project, planned, came || calm()) && came && shown) requestAnimationFrame(() => find('fitting').scrollIntoView({ block: 'nearest' })); // prettier-ignore
    const had = [...rows.values()].findIndex(({ element }) => element.contains(document.activeElement));
    for (const [id, { element }] of rows)
      if (!script.some((one) => one.id === id)) {
        element.remove();
        rows.delete(id);
      }
    const inOrder = all
      .filter((one): one is OfShot => !!one.shot)
      .map((its, i): [string, Row] => {
        const row = rows.get(its.shot.id) ?? make(its.shot.id);
        row.show(its, i, partOf(its.shot));
        return [its.shot.id, row];
      });
    rows.clear();
    for (const [id, row] of inOrder) rows.set(id, row);
    // One that is gone is not worked on any more. The first there is begins open, for it to be seen what can be done.
    if (on && !rows.has(on)) on = script[0]?.id ?? '';
    if (!shown?.length && script.length && !on) on = script[0]!.id;
    showOn();
    arrange(withLoose(inPlan(), planned ? parts : []));
    // Nothing is kept of what is gone.
    const there = new Set(all.flatMap((one) => (one.shot ? one.strands.flatMap(({ sights }) => sights) : one.sights)).map(({ item, at }) => item ?? `background ${at}`)); // prettier-ignore
    for (const key of sights.keys()) if (!there.has(key)) sights.delete(key);
    for (const key of names.keys()) if (!there.has(key)) names.delete(key);
    mark(last, false);
    panel.classList.toggle('none', !script.length && !around.captions().all.length);
    if (script === shown || (shown && !script.length && !shown.length)) return;
    shown = script;
    // Whoever was typing in one that is gone goes on in that which took its place.
    if (had >= 0 && !list.contains(document.activeElement)) {
      const next = inOrder[Math.min(had, script.length - 1)]?.[1];
      if (next) next.type(0);
      else adds.focus();
    }
    const seconds = Math.round(core.runs(script));
    const long = seconds > LONGEST / RATE ? ` A video can be ${LONGEST / RATE / 60} minutes at most.` : '';
    about.textContent = seconds
      ? `About ${spoken(seconds * RATE)} to say. That is a guess, by ${core.WORDS_A_MINUTE} words a minute.${long}`
      : 'Write the narration and what is to be seen, shot by shot. Enter begins the next shot. A script that is pasted in becomes a shot at each empty line.'; // prettier-ignore
    reads.disabled = !script.some(({ says, sees }) => says.trim() || sees.trim());
  };
  let chosen: string | undefined;
  return {
    show,
    start() {
      const hook = planOf(editor.project).some(({ kind }) => kind === 'hook');
      if (!hook) return begin();
      if (edit((from) => addPart(from, 'hook'), full)) rows.get(idOf(editor.project))?.type(0);
    },
    see(what) {
      if (view !== what && view !== 'both') turn('both');
    },
    get follows() {
      return follows;
    },
    at(frame, playing) {
      if (list.checkVisibility()) mark(frame, playing);
      else last = frame;
    },
    choose(shot) {
      if (shot === chosen) return;
      chosen = shot;
      rows.forEach(({ element }, id) => element.classList.toggle('chosen', id === shot));
      if (shot && !list.contains(document.activeElement))
        rows.get(shot)?.element.scrollIntoView({ block: 'nearest', behavior: gently() });
    },
  };
}
