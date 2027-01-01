/**
 * The script: a box for what is said in each shot and one for what is seen, in the order they come. It is typed as any text
 * is, where Enter begins the next shot and Backspace at the start of one joins it to the last. All of this is fetched once
 * its panel is opened.
 */
import { idOf } from '../core/edits';
import { LONGEST, LONGEST_SAID, MOST_SHOTS, RATE, type Shot } from '../core/project';
import { addPart, KINDS, planOf, type Section } from '../core/plan';
import * as core from '../core/script';
import type { Editor } from './editor';
import { isOpen } from './folds';
import { HIDDEN } from './planrow';
import { createFilming } from './filming';
import { createFitter } from './fitter';
import { createPrompter } from './prompter';
import { ownUndo, write } from './rows';
import { spoken } from './scale';
import { createVoicing, type Around } from './voicing';

/** How long nothing is typed before what comes next is another step back, in milliseconds. */
const REST = 1000;

export interface Scripting {
  show(): void;
}
interface Row {
  readonly element: HTMLElement;
  readonly says: HTMLTextAreaElement;
  /** `section` is the part of the plan that begins with it, where one does. */
  show(shot: Shot, i: number, section: Section | undefined): void;
}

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
  around: Around & { /** Goes to a part of the plan. */ readonly part: (id: string) => void },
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
  /** Goes on typing in what is said in a shot, at a place in it. */
  const goTo = (i: number, at = 0) => {
    const box = rows.get(script()[i]?.id ?? '')?.says;
    box?.focus();
    box?.setSelectionRange(at, at);
  };
  const begin = (after?: string) => {
    if (edit((from) => core.addShot(from, {}, after), full)) rows.get(idOf(editor.project))?.says.focus();
  };

  /** The one that all there is to do with it is on show for. The others have only their words and their clips, for all to be in sight. */
  let on = '';
  let [held, wanted] = [false, ''];
  const showOn = () => rows.forEach(({ element }, id) => element.classList.toggle('on', id === on));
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
    const [top, title, lasts, space] = ['div', 'h3', 'span', 'span'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
    const [handle, away] = [document.createElement('button'), document.createElement('button')];
    [top.className, lasts.className, space.className] = ['top', 'soft', 'space'];
    [handle.type, handle.className, handle.title] = [
      'button',
      'icon handle',
      'Drag it, or press the up and down arrows',
    ];
    [away.type, away.className, away.title] = ['button', 'icon', 'Delete this shot'];
    handle.append(icon('grip'));
    away.append(icon('delete'));
    top.append(handle, title, lasts, space, away);
    const field = (key: 'says' | 'sees') => {
      const [label, words, box] = [document.createElement('label'), document.createElement('span'), document.createElement('textarea')]; // prettier-ignore
      label.className = key;
      box.placeholder = key === 'says' ? 'What you say' : 'What is seen, if you like';
      words.textContent = key === 'says' ? 'Narration' : 'Visuals';
      [box.maxLength, box.rows] = [LONGEST_SAID, key === 'says' ? 2 : 1];
      box.addEventListener('input', () => {
        edit((from) => core.changeShot(from, id, { [key]: box.value }), '', `${id} ${key}`);
        clearTimeout(resting);
        resting = setTimeout(settle, REST);
      });
      box.addEventListener('blur', settle);
      label.append(words, box);
      return { label, box };
    };
    const [says, sees] = [field('says'), field('sees')];
    const [voice, film] = [voicing.row(id), filming.row(id, element)];
    const part = document.createElement('button');
    [part.type, part.className] = ['button', 'its-part'];
    part.addEventListener('click', () => begins && around.part(begins));
    element.className = 'shot';
    // All that is one shot has one edge round it, and the name of the part that it begins is over that.
    const card = document.createElement('div');
    card.className = 'card';
    card.append(top, says.label, sees.label, voice.element, film.element);
    element.append(part, card);
    element.addEventListener('focusin', () => openUp(id));
    element.addEventListener('click', () => openUp(id));
    const where = () => script().findIndex((one) => one.id === id);

    says.box.addEventListener('keydown', (event) => {
      // An Enter that ends a word being composed, as in Japanese, is part of the typing.
      if (event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      const { selectionStart: at, selectionEnd: to } = says.box;
      const i = where();
      if (event.key === 'Enter') {
        event.preventDefault();
        settle();
        if (edit((from) => core.splitShot(from, id, at, to), full)) goTo(i + 1);
      } else if (event.key === 'Backspace' && !at && !to && i > 0) {
        event.preventDefault();
        settle();
        const [before, own] = [script()[i - 1]!.says, script()[i]!.says];
        const place = before.length + (before && own ? 1 : 0);
        if (edit((from) => core.joinShot(from, id), 'The two together are longer than a shot can be.')) goTo(i - 1, place); // prettier-ignore
      }
    });
    sees.box.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return;
      event.preventDefault();
      settle();
      if (script()[where() + 1]) goTo(where() + 1);
      else begin(id);
    });
    says.box.addEventListener('paste', (event) => {
      const text = event.clipboardData?.getData('text/plain') ?? '';
      const { selectionStart: from, selectionEnd: to, value } = says.box;
      const parts = core.partsOf(text).length;
      // What stays in one shot the browser puts in itself.
      if (!parts || (parts < 2 && value.length - (to - from) + text.length <= LONGEST_SAID)) return;
      event.preventDefault();
      settle();
      const [i, many] = [where(), script().length];
      if (!edit((project) => core.pasteShots(project, id, from, to, text), `There is no room for all of that. ${full}`))
        return;
      const more = script().length - many;
      goTo(i + more, script()[i + more]!.says.length - value.slice(to).trimEnd().length);
      say(`It is ${more + 1} shots`);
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
          const box = one.id !== id && rows.get(one.id)?.element.getBoundingClientRect();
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

    let shown: Shot | undefined;
    let begins: string | undefined;
    return {
      element,
      says: says.box,
      show(shot, i, section) {
        begins = section?.id;
        part.hidden = !section;
        if (section) {
          const [is, planned] = [Math.round(section.seconds), plannedFor(section)];
          sayPart(part, section, `${is} s${planned ? ` of ${planned} s` : ''}${section.long ? ', long' : ''}`);
        }
        const name = `Shot ${i + 1}`;
        if (title.textContent !== name) {
          title.textContent = name;
          handle.setAttribute('aria-label', `Move shot ${i + 1}`);
          away.setAttribute('aria-label', `Delete shot ${i + 1}`);
          says.box.setAttribute('aria-label', `Narration of shot ${i + 1}`);
          sees.box.setAttribute('aria-label', `Visuals of shot ${i + 1}`);
        }
        voice.show(shot, i);
        film.show(shot, i);
        if (shot === shown) return;
        shown = shot;
        write(says.box, shot.says);
        write(sees.box, shot.sees);
        element.classList.toggle('seen', !!shot.sees.trim());
        const seconds = Math.ceil(core.runs([shot]));
        lasts.textContent = seconds ? `about ${spoken(seconds * RATE)}` : '';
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
        if (edit((from) => addPart(from, kind, '', nth), full)) rows.get(idOf(editor.project))?.says.focus();
      });
      one.append(press);
      empties.set(id, one);
    }
    if (spans.length) one.dataset.there = 'yes';
    else delete one.dataset.there;
    const planned = plannedFor(section);
    const writes = !spans.length && kind !== 'title' && kind !== 'credits';
    const press = one.firstElementChild as HTMLElement;
    press.title = writes ? `Write the ${KINDS[kind].name.toLowerCase()}` : '';
    sayPart(press, section, spans.length ? `${Math.round(seconds)} s${planned ? ` of ${planned} s` : ''}` : `${planned} s`); // prettier-ignore
    return one;
  };

  ownUndo(find('script-panel'), editor);
  adds.addEventListener('click', () => begin());
  reads.addEventListener('click', () => prompter.open(script()));

  // It waits for whoever types to be done.
  let [pressed, waits] = [false, false];
  const calm = () => !pressed && !list.contains(document.activeElement);
  list.addEventListener('focusout', () => requestAnimationFrame(() => waits && calm() && scripting.show()));
  // What is pressed to leave it is not to move away from under the pointer before that is let go of.
  window.addEventListener('pointerdown', () => (pressed = true), { capture: true });
  for (const up of ['pointerup', 'pointercancel'])
    window.addEventListener(up, () => setTimeout(() => { pressed = false; if (waits && calm()) scripting.show(); })); // prettier-ignore

  let shown: readonly Shot[] | undefined;
  const scripting: Scripting = {
    show() {
      if (!list.parentElement!.checkVisibility()) {
        // How it is read aloud is on another page, which is seen without this.
        if (find('settings').checkVisibility()) voicing.show();
        return;
      }
      filming.show();
      const all = script();
      voicing.show();
      // Whoever wants no plan on the timeline wants none here either, but is still told apart what the script itself says.
      const planned = !isOpen(HIDDEN);
      const parts = planned || all.some(({ part, chapter }) => part || chapter !== undefined) ? planOf(editor.project) : []; // prettier-ignore
      /** The rows with the parts that have none among them. */
      const inPlan = (): HTMLElement[] => {
        const missing = planned ? parts.filter(({ shots }) => !shots.length) : [];
        for (const [id, one] of empties)
          if (!missing.some((its) => its.id === id)) {
            one.remove();
            empties.delete(id);
          }
        const held = (shots: readonly Shot[]) => shots.flatMap(({ id }) => rows.get(id)?.element ?? []);
        if (!parts.length) return held(all);
        return parts.flatMap((one) => (one.shots.length ? held(one.shots) : planned ? [emptyFor(one)] : []));
      };
      const partOf = ({ id }: Shot) => parts.find(({ shots }) => shots[0]?.id === id);
      // What is typed is not to jump away from whoever types it, but a whole script that comes at once is there to be looked at.
      const came = all.length - (shown?.length ?? 0) > 1;
      waits = !calm();
      if (fitter.show(editor.project, planned, came || calm()) && came && shown) requestAnimationFrame(() => find('fitting').scrollIntoView({ block: 'nearest' })); // prettier-ignore
      if (all === shown || (shown && !all.length && !shown.length)) {
        // What is heard for them may have changed all the same.
        all.forEach((shot, i) => rows.get(shot.id)?.show(shot, i, partOf(shot)));
        arrange(inPlan());
        return;
      }
      const had = [...rows.values()].findIndex(({ element }) => element.contains(document.activeElement));
      shown = all;
      for (const [id, { element }] of rows)
        if (!all.some((one) => one.id === id)) {
          element.remove();
          rows.delete(id);
        }
      const inOrder = all.map((shot, i): [string, Row] => {
        const row = rows.get(shot.id) ?? make(shot.id);
        row.show(shot, i, partOf(shot));
        return [shot.id, row];
      });
      rows.clear();
      for (const [id, row] of inOrder) rows.set(id, row);
      if (!rows.has(on)) on = all[0]?.id ?? '';
      showOn();
      arrange(inPlan());
      // Whoever was typing in one that is gone goes on in that which took its place.
      if (had >= 0 && !list.contains(document.activeElement)) (inOrder[Math.min(had, all.length - 1)]?.[1].says ?? adds).focus(); // prettier-ignore

      const seconds = Math.round(core.runs(all));
      const long = seconds > LONGEST / RATE ? ` A video can be ${LONGEST / RATE / 60} minutes at most.` : '';
      about.textContent = seconds
        ? `About ${spoken(seconds * RATE)} to say. That is a guess, by ${core.WORDS_A_MINUTE} words a minute.${long}`
        : 'Write the narration and what is to be seen, shot by shot. Enter begins the next shot. A script that is pasted in becomes a shot at each empty line.'; // prettier-ignore
      reads.disabled = !all.some(({ says, sees }) => says.trim() || sees.trim());
    },
  };
  return scripting;
}
