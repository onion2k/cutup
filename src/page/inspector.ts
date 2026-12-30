/**
 * What there is to say of what is chosen: an item, how one becomes the next, a layer, or nothing. The settings of a
 * transition come from its shader by themselves. It is made again only when something else is chosen, so that whoever types
 * or drags in it is left to it.
 */
import { cardOf } from '../core/cards';
import { usualIn } from '../core/pack';
import { change, findItem, move, moveLayer, remove, removeLayer, setJoin, setLength, setSpeed } from '../core/edits'; // prettier-ignore
import { canBeHeard, setFades, setUnder, USUAL_UNDER } from '../core/tools';
import {
  endOf,
  LIMITS,
  LONGEST,
  LONGEST_FADE,
  LONGEST_TRANSITION,
  overlapAt,
  RATE,
  SPEEDS,
  type Effect,
  type Item,
  type Look,
  type Project,
} from '../core/project';
import { valueAt } from '../core/varying';
import { EFFECTS } from '../draw/effects';
import { TRANSITIONS, transitionBy } from '../draw/transitions';
import { valuesOf, type Setting } from '../draw/shader';
import { idsOf, itemName, joinBy, layerBeside, layerName, listed } from './choosing';
import { cardRows } from './carding';
import type { Clipboard } from './clipboard';
import type { Hushing } from './hushing';
import type { Tools } from './tools';
import { dressed } from './dresser';
import type { Drag, Editor } from './editor';
import { withSetting } from './picker';
import { button, choiceRow, colourRow, group, heading, numberRow, switchRow, type Row } from './rows';

export interface Inspector {
  show(): void;
}
type Refresh = (project: Project) => void;

/** How the library says some words, and how they are said here. */
const WORDS: Record<string, string> = { center: 'Centre', color: 'Colour', chroma: 'Colour split', card: 'Card', wave: 'Wave size', often: 'Changes a second', share: 'Slipping', coloured: 'In colour', Seed: 'Pattern', seed: 'Pattern', smoothness: 'Softness' }; // prettier-ignore
const wordFor = (name: string) => WORDS[name] ?? name[0]!.toUpperCase() + name.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase(); // prettier-ignore

/** Which ways there are, as a shader has them: up is up. */
const WAYS = { left: ['Left', -1, 0], right: ['Right', 1, 0], up: ['Up', 0, 1], down: ['Down', 0, -1], upleft: ['Up left', -1, 1], upright: ['Up right', 1, 1], downleft: ['Down left', -1, -1], downright: ['Down right', 1, -1] } as const; // prettier-ignore
type Way = keyof typeof WAYS;
const ways = Object.keys(WAYS) as Way[];
const wayOf = ([x, y]: readonly number[]): Way | undefined =>
  ways.find((way) => {
    const [, a, b] = WAYS[way];
    return Math.abs(Math.atan2(y! * a - x! * b, x! * a + y! * b)) < 0.05;
  });

const KEYS = [
  ['Space', 'Play or pause'],
  ['Arrows', 'Go between items'],
  ['Shift and a press', 'Choose one more, or one less'],
  ['Ctrl or Cmd, Shift and arrows', 'Choose what is beside it too'],
  ['Ctrl or Cmd, and A', 'Choose all'],
  ['Shift and arrows', 'Move an item'],
  ['S', 'Split at the line'],
  ['[ and ]', 'Begin or end at the line'],
  ['P', 'Punch in at the line, and with Shift out again'],
  ['A', 'Take the sound off a video'],
  ['U', 'Have a sound layer go quieter under speech'],
  ['Q', 'Find the silences, and again to cut them'],
  ['Ctrl or Cmd, and D', 'Duplicate'],
  ['And C, or V', 'Copy, or paste at the line'],
  ['And Shift and V', 'Paste only the look'],
  ['Delete', 'Delete'],
  ['Shift and Delete', 'Delete and close the gap'],
] as const;

export function createInspector(
  editor: Editor,
  {
    open,
    say,
    small,
    more,
    clipboard,
    tools,
    hushing,
  }: {
    open: (tab: 'transitions' | 'effects') => void;
    say: (words: string) => void;
    /** Whether the words of a card are smaller than they are meant to be read at. */
    small: (id: string) => boolean;
    /** What the pack has for cards. */
    more: Parameters<typeof cardRows>[5];
    clipboard: Clipboard;
    tools: Tools;
    hushing: Hushing;
  },
): Inspector {
  // prettier-ignore
  const box = document.getElementById('details-panel')!;
  const settle = () => editor.settle();
  let made = '';
  /** How many effects what it was last made for had. */
  let worn: { readonly id: string | undefined; readonly many: number } = { id: undefined, many: 0 };
  let refresh: Refresh[] = [];

  /** Where rows are put as it is made. */
  let room: HTMLElement = box;
  const add = (...all: HTMLElement[]) => room.append(...all);
  /** A row, and how it finds what it is to show. */
  const row = <T>({ element, show }: Row<T>, value: (project: Project) => T) => {
    // prettier-ignore
    add(element);
    refresh.push((project) => show(value(project)));
  };

  const showItem = (project: Project, { id, what }: Item) => {
    const now = (from: Project) => findItem(from, id)!.item;
    const sound = findItem(project, id)!.layer.kind === 'sound';
    const title = what.kind === 'title' ? what : undefined;
    add(heading(title ? cardOf(title).name : itemName(project, now(project)), layerName(project, findItem(project, id)!.layer.id))); // prettier-ignore
    if (title) {
      const note = document.createElement('p');
      note.textContent = 'Some of its words are too small to be read easily. Fewer would be larger.';
      note.setAttribute('role', 'status');
      add(note);
      refresh.push(() => (note.hidden = !small(id)));
      cardRows(editor, id, title, row, add, more);
      add(heading('In the video'));
    }
    const seconds = { step: 1 / RATE, unit: 's', slider: false, shown: 1, settle };
    row(numberRow('Start', { ...seconds, least: 0, most: LONGEST / RATE, set: (to) => editor.edit((from) => move(from, id, Math.round(to * RATE)), { doing: `${id} start` }) }), (from) => now(from).at / RATE); // prettier-ignore
    row(numberRow('Length', { ...seconds, least: seconds.step, most: LONGEST / RATE, set: (to) => editor.edit((from) => setLength(from, id, Math.round(to * RATE)), { doing: `${id} length` }) }), (from) => now(from).lasts / RATE); // prettier-ignore
    const part = (name: string, key: 'x' | 'y' | 'size' | 'turn' | 'opacity' | 'volume', least: number, most: number, more: { step: number; unit: string; shown: number }) => // prettier-ignore
      row(numberRow(name, { least, most, ...more, settle, set: (to) => editor.edit((from) => change(from, id, { [key]: to }), { doing: `${id} ${key}` }) }), (from) => valueAt(key === 'opacity' || key === 'volume' ? now(from)[key] : now(from).place[key], 0)); // prettier-ignore
    if ('speed' in what) {
      // Each from how it was as it was taken hold of, or what is rounded for one would be rounded again for the next.
      let [drag, asked]: [Drag | undefined, number] = [undefined, what.speed];
      const speed = (from: Project) => (now(from).what as typeof what).speed;
      const set = (to: number) => {
        asked = Math.round(to);
        (drag ??= editor.drag()).to((from) => setSpeed(from, id, asked));
      };
      const settle = () => {
        if (drag && speed(editor.project) !== asked)
          say('It cannot go so fast or so slowly here, by how long it would be.');
        drag?.end();
        drag = undefined;
      };
      row(numberRow('Speed', { least: SPEEDS.least, most: SPEEDS.most, step: 1, unit: '%', set, settle }), speed);
    }
    const parts = { step: 0.01, unit: '%', shown: 100 };
    if (!sound) {
      part('Opacity', 'opacity', ...LIMITS.opacity, parts);
      part('Size', 'size', 0.05, 3, parts);
      part('Across', 'x', -0.5, 1.5, parts);
      part('Down', 'y', -0.5, 1.5, parts);
      part('Turn', 'turn', -180, 180, { step: 1, unit: '°', shown: 1 });
      // It goes on filling the frame in every other shape, so it is said of the item and not worked out as a size. A card always does.
      const lay = (fit: 'whole' | 'fill') => {
        editor.edit((from) => change(from, id, { x: 0.5, y: 0.5, turn: 0, size: 1, fit }));
      };
      if (!title) row(choiceRow('In the frame', [['whole', 'Show all of it'], ['fill', 'Fill the frame']] as const, lay), (from) => now(from).fit ?? 'whole'); // prettier-ignore
    }
    if (canBeHeard(project, now(project))) {
      part('Volume', 'volume', ...LIMITS.volume, parts);
      for (const [name, key] of [['Fade in', 'in'], ['Fade out', 'out']] as const)
        row(numberRow(name, { least: 0, most: LONGEST_FADE / RATE, step: 1 / RATE, unit: 's', settle, set: (to) => editor.edit((from) => setFades(from, id, { [key]: Math.round(to * RATE) }), { doing: `${id} fade ${key}` }) }), (from) => (now(from).fades?.[key] ?? 0) / RATE); // prettier-ignore
      hushing.rows(id, add, row);
      if (sound) showUnder(findItem(project, id)!.layer.id);
      if (!sound) add(button('Take the sound off', () => tools.soundApart()));
    }
    if (!sound && !title) add(group(button('Punch in', () => tools.punch('in')), button('Punch out', () => tools.punch('out')))); // prettier-ignore
    if (!sound) {
      now(project).effects.forEach((_, at) => showEffect(project, id, at));
      add(button('Add an effect', () => open('effects')));
    }
    const before = findItem(project, id)!.items[findItem(project, id)!.i - 1];
    if (before && !sound && endOf(before) <= now(project).at)
      add(button('Add a transition before it', () => {
        editor.edit((from) => joinBy(from, id, usualIn(from)), { choose: () => ({ kind: 'join', id }) });
        editor.choose({ kind: 'join', id });
        open('transitions');
      })); // prettier-ignore
    const look = button('Paste the look', () => clipboard.pasteLook());
    look.title = 'Where it is, how solid and how loud it is, and its effects, as what was copied has them';
    refresh.push(() => (look.disabled = !clipboard.full));
    add(look);
    add(group(button('Delete', () => editor.edit((from) => remove(from, [id]))), button('Delete and close the gap', () => editor.edit((from) => remove(from, [id], true))))); // prettier-ignore
  };

  /** Several at once have only what can be done with all of them. */
  const showSeveral = (ids: readonly string[]) => {
    add(heading(`${ids.length} items`, 'Dragging one of them moves them all.'));
    const look = button('Paste the look on all of them', () => clipboard.pasteLook());
    refresh.push(() => (look.disabled = !clipboard.full));
    add(look, group(button('Delete', () => editor.edit((from) => remove(from, ids))), button('Delete and close the gaps', () => editor.edit((from) => remove(from, ids, true))))); // prettier-ignore
  };

  /** One of the effects of an item, in the order they are put on: how strong it is, and all it has to choose. */
  const showEffect = (project: Project, id: string, at: number) => {
    const all = (from: Project) => findItem(from, id)!.item.effects;
    const its = all(project)[at]!;
    const shader = EFFECTS.get(its.id);
    const name = shader?.name ?? its.id;
    const part = document.createElement('div');
    part.className = 'part';
    part.setAttribute('role', 'group');
    part.setAttribute('aria-label', name);
    const title = document.createElement('h3');
    title.textContent = name;
    part.append(title);
    box.append(part);
    room = part;
    const write = (to: Partial<Effect>, doing: string) =>
      editor.edit((from) => dressed(from, id, (effects) => effects.map((one, i) => (i === at ? { ...one, ...to } : one))), { doing: `${id} ${at} ${doing}` }); // prettier-ignore
    if (shader) {
      row(numberRow('Strength', { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, settle, set: (to) => write({ strength: to }, 'strength') }), (from) => valueAt(all(from)[at]!.strength, 0)); // prettier-ignore
      const settings = (from: Project) => all(from)[at]!.settings;
      for (const setting of shader.settings)
        showSetting(setting, settings, (changes) => write({ settings: { ...settings(editor.project), ...changes } }, Object.keys(changes).join())); // prettier-ignore
    } else add(heading('', `${its.id} is not known here, and is left out.`));
    const named = (words: string, label: string, press: () => void) => {
      const one = button(words, press);
      one.setAttribute('aria-label', label);
      return one;
    };
    const swap = (by: -1 | 1) => () => {
      editor.edit((from) => dressed(from, id, (effects) => {
        const next = [...effects];
        [next[at], next[at + by]] = [next[at + by]!, next[at]!];
        return next;
      })); // prettier-ignore
      say(`${name} is number ${at + by + 1} of ${all(editor.project).length}`);
    };
    const count = all(project).length;
    add(
      group(
        ...(at > 0 ? [named('Earlier', `${name} earlier`, swap(-1))] : []),
        ...(at < count - 1 ? [named('Later', `${name} later`, swap(1))] : []),
        named('Remove', `Remove ${name}`, () => {
          editor.edit((from) => dressed(from, id, (effects) => effects.filter((_, i) => i !== at)));
          say(`${name} taken off`);
        }),
      ),
    );
    room = box;
  };

  /** What can be chosen of a shader, by what it says of itself. */
  const showSetting = (
    setting: Setting,
    settings: (from: Project) => Look['settings'],
    write: (changes: Record<string, number>) => void,
  ) => {
    const { name, kind, keys, least, most, step, words } = setting;
    const now = (from: Project) => valuesOf(setting, settings(from));
    const set = (values: readonly number[]) => write(Object.fromEntries(values.map((value, i) => [keys[i]!, value]))); // prettier-ignore
    const word = wordFor(name);
    switch (kind) {
      case 'switch':
        row(switchRow(word, (is) => { set([Number(is)]); settle(); }, words), (from) => !!now(from)[0]); // prettier-ignore
        return;
      case 'direction':
        row(choiceRow(word, ways.map((way) => [way, WAYS[way][0]] as const), (way) => { set([WAYS[way][1], WAYS[way][2]]); settle(); }), (from) => wayOf(now(from))); // prettier-ignore
        return;
      case 'colour':
        row(colourRow(word, set, settle, words), now);
        return;
      case 'spot':
        // Its second number goes up from the bottom, and everything else here down from the top.
        row(numberRow(`${word} across`, { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, words, settle, set: (to) => write({ [keys[0]!]: to }) }), (from) => now(from)[0]!); // prettier-ignore
        row(numberRow(`${word} down`, { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, words, settle, set: (to) => write({ [keys[1]!]: 1 - to }) }), (from) => 1 - now(from)[1]!); // prettier-ignore
        return;
      case 'number':
      case 'whole': {
        const parts = kind === 'number' && least >= -1 && most <= 1;
        // In steps that are fine enough for the least of them, as some go no farther than a twentieth.
        const by = step ?? (parts ? (most <= 0.1 ? 0.001 : 0.01) : kind === 'whole' ? 1 : 0.05);
        row(numberRow(word, { least, most, step: by, ...(parts ? { unit: '%', shown: 100 } : {}), words, settle, set: (to) => set([to]) }), (from) => now(from)[0]!); // prettier-ignore
      }
    }
  };
  const showJoin = (project: Project, id: string) => {
    const { items, i, item, layer } = findItem(project, id)!;
    const before = items[i - 1]!;
    const sound = layer.kind === 'sound';
    const shader = transitionBy(item.transition!.id);
    const known = sound || TRANSITIONS.has(item.transition!.id);
    add(heading(sound ? 'Crossfade' : shader.name, `${itemName(project, before)} into ${itemName(project, item)}`));
    if (!known) add(heading('', `${item.transition!.id} is not known here, so there is a fade in its place.`));
    row(
      numberRow('Length', {
        least: 1 / RATE,
        most: LONGEST_TRANSITION / RATE,
        step: 1 / RATE,
        unit: 's',
        settle,
        set: (to) => editor.edit((from) => setJoin(from, id, Math.round(to * RATE)), { doing: `${id} join` }),
      }),
      (from) => {
        // prettier-ignore
        const found = findItem(from, id)!;
        return overlapAt(found.items, found.i) / RATE;
      },
    );
    if (!sound && known) 
      for (const setting of shader.settings)
        showSetting(setting, (from) => findItem(from, id)!.item.transition?.settings ?? {}, (changes) => withSetting(editor, id, changes)); // prettier-ignore
    add(
      group(
        ...(sound ? [] : [button('Pick another', () => open('transitions'))]),
        button('Remove', () => {
          editor.edit((from) => setJoin(from, id, 0), { choose: () => ({ kind: 'item', id }) });
          say('A cut, with no transition');
        }),
      ),
    );
  };
  /** Whether a sound layer makes way for speech, and how far. */
  const showUnder = (id: string) => {
    const under = (from: Project) => from.layers.find((one) => one.id === id)?.under;
    row(switchRow('Quieter under speech', (is) => editor.edit((from) => setUnder(from, id, is ? USUAL_UNDER : undefined)), 'All of this layer goes down wherever something is heard on another'), (from) => under(from) !== undefined); // prettier-ignore
    const left = numberRow('Goes down to', { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, settle, set: (to) => editor.edit((from) => setUnder(from, id, to), { doing: `${id} under` }) }); // prettier-ignore
    row(left, (from) => under(from) ?? USUAL_UNDER);
    refresh.push((from) => (left.element.hidden = under(from) === undefined));
  };
  const showLayer = (project: Project, id: string) => {
    const layer = project.layers.find((one) => one.id === id)!;
    const count = layer.items.length;
    add(heading(layerName(project, id), count === 1 ? '1 item' : `${count} items`));
    const go = (words: string, by: -1 | 1) => {
      const one = button(words, () => editor.edit((from) => {
        const to = layerBeside(from, id, by);
        return to === undefined ? from : moveLayer(from, id, to);
      })); // prettier-ignore
      refresh.push((from) => (one.disabled = layerBeside(from, id, by) === undefined));
      return one;
    };
    // The one of a kind that is left stays, for there to be somewhere to put things.
    const last = listed(project).filter(({ kind }) => kind === layer.kind).length === 1;
    const away = button('Delete the layer', () => editor.edit((from) => removeLayer(from, id)));
    away.disabled = last;
    if (layer.kind === 'sound') showUnder(id);
    add(group(go('Move up', -1), go('Move down', 1)), away);
  };
  const showNothing = () => {
    const length = document.createElement('dl');
    for (const [key, words] of KEYS) {
      const [dt, dd] = [document.createElement('dt'), document.createElement('dd')];
      [dt.textContent, dd.textContent] = [key, words];
      length.append(dt, dd);
    }
    add(heading('Keys in the timeline'), length, heading('', 'Choose something in the timeline to see its details here.')); // prettier-ignore
  };

  return {
    show() {
      const { project, chosen } = editor;
      const found = chosen && chosen.kind !== 'layer' ? findItem(project, chosen.id) : undefined;
      // All that it is made of but not what its rows show for themselves.
      const beside = found?.items[found.i - 1];
      const count = project.layers.map(({ id, items }) => (id === chosen?.id ? items.length : '')).join(' ');
      const key = JSON.stringify([chosen, hushing.on, found && [found.item.transition?.id, found.item.effects.map(({ id }) => id), found.layer.id, beside?.id, !!beside && endOf(beside) > found.item.at], project.layers.length, count, chosen && layerName(project, chosen.id)]); // prettier-ignore
      if (key !== made) {
        made = key;
        const [was, many] = [worn, found?.item.effects.length ?? 0];
        worn = { id: chosen?.id, many };
        refresh = [];
        const held = box.contains(document.activeElement);
        box.replaceChildren();
        if (!chosen) showNothing();
        else if (chosen.kind === 'layer') showLayer(project, chosen.id);
        else if (chosen.kind === 'join') showJoin(project, chosen.id);
        else if (chosen.also) showSeveral(idsOf(chosen));
        else showItem(project, found!.item);
        // One that was just put on is not to be out of sight, with all there is to set above it.
        if (was.id === chosen?.id && many > was.many) [...box.querySelectorAll('.part')].at(-1)?.scrollIntoView({ block: 'nearest' }); // prettier-ignore
        if (hushing.on) box.querySelector('[aria-label="Silences"]')?.scrollIntoView({ block: 'nearest' });
        // What the keyboard was at is gone, and it is not to be sent back to the top of the page.
        if (held) {
          box.tabIndex = -1;
          box.focus({ preventScroll: true });
        }
      }
      for (const one of refresh) one(project);
    },
  };
}
