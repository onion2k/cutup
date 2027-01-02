/**
 * What there is to say of what is chosen: an item, how one becomes the next, a layer, or nothing. The settings of a
 * transition come from its shader by themselves. It is made again only when something else is chosen, so that whoever types
 * or drags in it is left to it.
 */
import { cardOf } from '../core/cards';
import { CUE_IDS, CUES, isCue, NO_CUE, setCue, usualCue } from '../core/cues';
import { setUngraded, takesGrade } from '../core/grading';
import { usualIn } from '../core/pack';
import { setAddress, setMount, whyNoMount } from '../core/mounting';
import { MOUNTS } from '../core/mounts';
import { findItem, move, moveLayer, remove, removeLayer, setJoin, setLayerName, setLength, setSpeed } from '../core/edits'; // prettier-ignore
import { inOrder, setShot } from '../core/shots';
import { canBeHeard, hasSound, setFades, setUnder, USUAL_UNDER } from '../core/tools';
import {
  endOf,
  LIMITS,
  LONGEST,
  LONGEST_ADDRESS,
  LONGEST_FADE,
  LONGEST_LAYER_NAME,
  LONGEST_TRANSITION,
  overlapAt,
  RATE,
  SPEEDS,
  type Fit,
  type Item,
  type Look,
  type MountKind,
  type Project,
  type Shot,
} from '../core/project';
import { REVEAL } from '../core/panes';
import { comingOf, effectAt, movementOf } from '../core/motion';
import { fitOf, placeIn } from '../core/shapes';
import { settingsAt, valueAt } from '../core/varying';
import { EFFECTS } from '../draw/effects';
import { TRANSITIONS, transitionBy } from '../draw/transitions';
import type { Setting } from '../draw/shader';
import { idsOf, isOn, itemName, joinBy, layerBeside, layerName, listed } from './choosing';
import { cardRows } from './carding';
import type { Choice } from './choosers';
import type { Clipboard } from './clipboard';
import type { Beating } from './beating';
import type { Hushing } from './hushing';
import type { Planning } from './planning';
import type { Pointing } from './pointing';
import type { Marking } from './marking';
import type { Layouts } from './layouts';
import type { Formats } from './formats';
import type { Zooming } from './zooming';
import type { Shaping } from './shaping';
import type { Tools } from './tools';
import { dressed } from './dresser';
import type { Drag, Editor } from './editor';
import { fold } from './folds';
import type { Guiding } from './guiding';
import { withSetting } from './picker';
import { button, choiceRow, group, heading, numberRow, selectRow, switchRow, textRow, type Row } from './rows';
import { settingRows } from './settings';

export interface Inspector {
  show(): void;
  /** The line is somewhere else, where what moves is worth something else. */
  at(): void;
}
type Refresh = (project: Project) => void;

/** How a picture can lie in the frame. A video can also fill each shape as far as that cuts nothing off. */
const waysToLie = (video: boolean) =>
  [['whole', 'Show all of it'], ...(video ? [['fill', 'Fit every format'] as const] : []), ['cover', 'Fill the frame']] as const; // prettier-ignore

export function createInspector(
  editor: Editor,
  {
    open,
    say,
    small,
    more,
    clipboard,
    shelve,
    tools,
    hushing,
    beating,
    shaping,
    guiding,
    planning,
    pointing,
    formats,
    zooming,
    marking,
    layouts,
    muting,
    frame,
    pick,
  }: {
    open: (choice: Choice) => void;
    say: (words: string) => void;
    /** Whether the words of a card are smaller than they are meant to be read at. */
    small: (id: string) => boolean;
    /** What the pack has for cards. */
    more: Parameters<typeof cardRows>[6];
    clipboard: Clipboard;
    /** Keeps what of its file an item shows in the library. */
    shelve: (item: string) => void;
    tools: Tools;
    hushing: Hushing;
    beating: Beating;
    shaping: Shaping;
    guiding: Pick<Guiding, 'panel'>;
    /** Asks for the file that goes in an empty place. */
    pick: (place: string) => void;
    planning: Planning;
    pointing: Pointing;
    formats: Formats;
    zooming: Zooming;
    marking: Marking;
    layouts: Layouts;
    muting: { has(layer: string): boolean; toggle(layer: string): void };
    frame: () => number;
  },
): Inspector {
  // prettier-ignore
  const box = document.getElementById('details-panel')!;
  /** What is wanted a few times only is on the page of settings, away from the timeline. */
  const [apart, fields, called] = ['settings-clip', 'settings-fields', 'settings-clip-title'].map((id) => document.getElementById(id)!) as [HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
  const settle = () => editor.settle();
  let made = '';
  /** How many effects what it was last made for had. */
  let worn: { readonly id: string | undefined; readonly many: number } = { id: undefined, many: 0 };
  let refresh: Refresh[] = [];

  /** Where rows are put as it is made. */
  let room: HTMLElement = box;
  const add = (...all: HTMLElement[]) => room.append(...all);
  /** Puts what `rows` makes where it can be folded away: what is there for the few times that it is wanted. */
  const folded = (name: string, key: string, rows: () => void) => {
    const [held, was] = [fold(name, key), room];
    add(held);
    room = held;
    rows();
    room = was;
    return held;
  };
  /** Puts what `rows` makes together, under a name of its own where what is in it does not say what it is. */
  const together = (name: string, rows: () => void) => {
    const [held, was] = [document.createElement('div'), room];
    held.className = 'part';
    if (name) {
      const title = document.createElement('h3');
      title.textContent = name;
      held.append(title);
    }
    room = held;
    rows();
    room = was;
    if (held.childElementCount > (name ? 1 : 0)) add(held);
  };
  /** Puts what `rows` makes on the page of settings, under this name. */
  const away = (name: string, rows: () => void, of = name) => {
    const [held, title, was] = [document.createElement('div'), document.createElement('h4'), room];
    held.className = 'set';
    held.setAttribute('role', 'group');
    held.setAttribute('aria-label', name);
    // What it is found by, as two effects can be of one name.
    held.dataset.of = of;
    title.textContent = name;
    held.append(title);
    fields.append(held);
    room = held;
    rows();
    room = was;
  };
  /** Goes to that page, and to what is under this name there. */
  const further = (words: string, to = 'clip') => {
    const one = button(words, () => undefined);
    one.dataset.settings = to;
    return one;
  };
  /** Opens what there is to choose from, and is where the keyboard comes back to. */
  const opens = (choice: Choice, words: string, first = () => {}) => {
    const one = button(words, () => {
      first();
      open(choice);
    });
    one.dataset.opens = choice;
    return one;
  };
  /** A row, and how it finds what it is to show. */
  const row = <T>({ element, show }: Row<T>, value: (project: Project) => T) => {
    // prettier-ignore
    add(element);
    refresh.push((project) => show(value(project)));
  };

  /** Which of its frames is shown, or the nearest it has. */
  const intoOf = ({ at, lasts }: Item) => Math.max(0, Math.min(lasts - 1, frame() - at));

  const showItem = (project: Project, { id, what }: Item) => {
    const now = (from: Project) => findItem(from, id)!.item;
    const sound = findItem(project, id)!.layer.kind === 'sound';
    const title = what.kind === 'title' ? what : undefined;
    add(heading(title ? cardOf(title, project.pack).name : itemName(project, now(project)), layerName(project, findItem(project, id)!.layer.id))); // prettier-ignore
    if (title) {
      const note = document.createElement('p');
      note.textContent = 'Some of its words are too small to be read easily. Fewer would be larger.';
      note.setAttribute('role', 'status');
      add(note);
      refresh.push(() => (note.hidden = !small(id)));
      cardRows(editor, id, title, row, add, away, more);
      add(further('Name and fonts on every card', 'look'));
      add(heading('In the video'));
    }
    const seconds = { step: 1 / RATE, unit: 's', slider: false, shown: 1, settle };
    const part = (name: string, key: 'x' | 'y' | 'size' | 'turn' | 'opacity' | 'volume', least: number, most: number, more: { step: number; unit: string; shown: number }) => // prettier-ignore
      row(numberRow(name, { least, most, ...more, settle, set: (to) => editor.edit((from) => shaping.place(from, id, { [key]: to }), { doing: `${id} ${key}` }) }), (from) => valueAt(key === 'opacity' || key === 'volume' ? now(from)[key] : placeIn(now(from), from.frame).place[key], key === 'volume' ? 0 : intoOf(now(from)))); // prettier-ignore
    const parts = { step: 0.01, unit: '%', shown: 100 };
    const heard = canBeHeard(project, now(project));
    const setsLength = () =>
      row(numberRow('Length', { ...seconds, least: seconds.step, most: LONGEST / RATE, set: (to) => editor.edit((from) => setLength(from, id, Math.round(to * RATE)), { doing: `${id} length` }) }), (from) => now(from).lasts / RATE); // prettier-ignore
    // What is not over by itself is there for as long as somebody says.
    const empty = what.kind === 'empty' && what.of;
    if (empty) {
      const one = button(empty === 'image' ? 'Add a picture' : 'Add a clip', () => pick(id));
      one.className = 'strong';
      add(one);
    }
    const still = what.kind === 'image' || !!title || !!empty;
    if (still) setsLength();
    if (!sound) {
      // It goes on filling the frame in every other shape, so it is said of the item and not worked out as a size. A card always does.
      const lay = (fit: 'whole' | Fit) => {
        editor.edit((from) => shaping.lay(from, id, fit));
      };
      if (!title) row(choiceRow('In the frame', waysToLie(what.kind === 'video' || empty === 'video'), lay), (from) => fitOf(what, placeIn(now(from), from.frame).fit)); // prettier-ignore
    }
    if (!sound) layouts.rows(id, add, away, row, (show) => refresh.push(show));
    if (!sound && !title) showMount(id);
    if (!sound)
      together(title || empty ? '' : 'In each format', () => {
        formats.rows(id, add, (show) => refresh.push(show));
        const by = shaping.rows(id, now);
        add(...by.all);
        refresh.push(by.show);
      });
    // What is for showing something in it is beside the picture, and is not to be looked for under all the rest.
    if (!sound && !title && !empty)
      together('Show what matters', () => {
        zooming.rows(id, add, (show) => refresh.push(show));
        marking.rows(id, add, (show) => refresh.push(show));
      });
    const before = findItem(project, id)!.items[findItem(project, id)!.i - 1];
    if (!sound)
      together('Transition and effects', () => {
        showCue(id);
        if (before) {
          const cut = endOf(before) <= now(project).at;
          add(opens('transitions', cut ? 'Add a transition before it' : 'Change the transition before it', () => {
            if (cut) editor.edit((from) => joinBy(from, id, usualIn(from)), { choose: () => ({ kind: 'join', id }) });
            editor.choose({ kind: 'join', id });
          })); // prettier-ignore
        }
        now(project).effects.forEach((_, at) => showEffect(project, id, at));
        add(opens('effects', 'Add an effect'));
      });
    const showHeard = () => {
      part('Volume', 'volume', ...LIMITS.volume, parts);
      if (sound) showUnder(findItem(project, id)!.layer.id);
      hushing.rows([id], add, row);
      const file = 'media' in what && project.media.find((one) => one.id === what.media);
      if (sound && file && !file.voice && !file.cue) beating.rows(id, file.id, add, away, (show) => refresh.push(show));
    };
    if (heard && sound) showHeard();
    else if (heard) together('', showHeard);
    if (!sound) {
      const moving = folded('Movement', 'move', () => {
        pointing.rows(id, 'place', add, row, (show) => refresh.push(show));
        if (!title && !empty) add(group(button('Punch in', () => tools.punch('in')), button('Punch out', () => tools.punch('out')))); // prettier-ignore
      });
      // What moves already is not hidden away, nor what a key has just made move.
      let still = true;
      refresh.push((from) => {
        if (still && movementOf(now(from), from.frame).kind !== 'still') moving.open = true;
        still = movementOf(now(from), from.frame).kind === 'still';
      });
    }
    away('Time and speed', () => {
      row(numberRow('Start', { ...seconds, least: 0, most: LONGEST / RATE, set: (to) => editor.edit((from) => move(from, id, Math.round(to * RATE)), { doing: `${id} start` }) }), (from) => now(from).at / RATE); // prettier-ignore
      if (!still) setsLength();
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
      if (project.script) {
        const named = ({ says, sees }: Shot, i: number) => `${i + 1}. ${(says || sees).replace(/\s+/g, ' ').trim().slice(0, 40)}`; // prettier-ignore
        const set = (shot: string) => {
          editor.edit((from) => setShot(from, id, shot || undefined));
          if (shot && !inOrder(editor.project))
            say('It stays where it is until you press Arrange from script, under the script.');
        };
        row(selectRow('Shot', set), ({ script = [], ...from }) => ({ now: script.find((one) => one.id === now(from).shot)?.id ?? '', all: [['', 'None'], ...script.map((one, i) => [one.id, named(one, i)] as [string, string])] as [string, string][] })); // prettier-ignore
      }
    });
    if (heard)
      away('Fades and sound', () => {
        for (const [name, key] of [['Fade in', 'in'], ['Fade out', 'out']] as const)
          row(numberRow(name, { least: 0, most: LONGEST_FADE / RATE, step: 1 / RATE, unit: 's', settle, set: (to) => editor.edit((from) => setFades(from, id, { [key]: Math.round(to * RATE) }), { doing: `${id} fade ${key}` }) }), (from) => (now(from).fades?.[key] ?? 0) / RATE); // prettier-ignore
        if (!sound) add(button('Take the sound off', () => tools.soundApart()));
      });
    if (!sound)
      away('Place and size', () => {
        part('Opacity', 'opacity', ...LIMITS.opacity, parts);
        part('Size', 'size', 0.05, 3, parts);
        part('Across', 'x', -0.5, 1.5, parts);
        part('Down', 'y', -0.5, 1.5, parts);
        part('Turn', 'turn', -180, 180, { step: 1, unit: '°', shown: 1 });
      });
    if (takesGrade(now(project)))
      away('Colours of the video', () =>
        row(switchRow('Keep its own colours', (is) => editor.edit((from) => setUngraded(from, id, is)), 'The look of the whole video and evening out are not for this one'), (from) => !!now(from).ungraded)); // prettier-ignore
    const rest = further('More settings');
    const tells = document.createElement('p');
    tells.id = 'further-says';
    tells.textContent = 'speed' in what ? (sound ? 'Speed, start and fades' : 'Speed, size, fades and colours') : sound ? 'Start and fades' : 'Start, size and how solid it is'; // prettier-ignore
    rest.setAttribute('aria-describedby', tells.id);
    add(rest, tells);
    const look = button('Paste the look', () => clipboard.pasteLook());
    look.title = 'Where it is, how solid and how loud it is, and its effects, as what was copied has them';
    refresh.push(() => (look.disabled = !clipboard.full));
    add(look);
    if ('media' in what) {
      const keeps = button('Keep in the library', () => shelve(id));
      keeps.title = still ? 'For any other video' : 'This part of its file, for any other video';
      add(keeps);
    }
    add(group(button('Delete', () => editor.edit((from) => remove(from, [id]))), button('Delete and close the gap', () => editor.edit((from) => remove(from, [id], true))))); // prettier-ignore
  };

  /** What is round a clip, and the address in that where it is a browser. */
  const showMount = (id: string) => {
    const mount = (from: Project) => findItem(from, id)!.item.mount;
    const ways = [['none', 'No frame'], ...(Object.entries(MOUNTS) as [MountKind, string][])] as const;
    const chosen = choiceRow<MountKind | 'none'>('Frame round it', ways, (kind) => {
      const why = whyNoMount(editor.project, id);
      if (why) say(why);
      else editor.edit((from) => setMount(from, id, kind));
    });
    chosen.element.classList.add('framing');
    row(chosen, (from) => mount(from)?.kind ?? 'none');
    const address = textRow('Address', { settle, set: (says) => editor.edit((from) => setAddress(from, id, says), { doing: `${id} address` }) }); // prettier-ignore
    const box = address.element.querySelector('input')!;
    [box.maxLength, box.placeholder] = [LONGEST_ADDRESS, 'example.com'];
    row(address, (from) => (document.activeElement === box ? box.value : (mount(from)?.says ?? '')));
    refresh.push((from) => (address.element.hidden = mount(from)?.kind !== 'browser'));
  };

  /** What is heard as one comes, which there is to choose only where such sounds are on. */
  const showCue = (id: string) => {
    const called = (of: string) => (of === NO_CUE ? 'no sound' : isCue(of) ? CUES[of] : of);
    const set = (of: string) => {
      editor.edit((from) => setCue(from, id, of || undefined));
    };
    const its = selectRow('Sound as it comes', set);
    row(its, (from) => {
      const { item, items, i } = findItem(from, id)!;
      const all: (readonly [string, string])[] = [['', `As usual, ${called(usualCue(items, i))}`], [NO_CUE, 'None'], ...CUE_IDS.map((of) => [of, CUES[of]] as const)]; // prettier-ignore
      return { now: item.cue ?? '', all: item.cue && item.cue !== NO_CUE && !isCue(item.cue) ? [...all, [item.cue, item.cue] as const] : all }; // prettier-ignore
    });
    refresh.push((from) => (its.element.hidden = !from.cues));
  };

  /** Several at once have only what can be done with all of them. */
  const showSeveral = (project: Project, ids: readonly string[]) => {
    add(heading(`${ids.length} items`, 'Dragging one of them moves them all.'));
    const look = button('Paste the look on all of them', () => clipboard.pasteLook());
    refresh.push(() => (look.disabled = !clipboard.full));
    hushing.rows(ids, add, row);
    // Of those that have a picture of their own. A card fills the frame as it is.
    const seen = (from: Project) => ids.map((id) => findItem(from, id)!.item).filter(({ what }) => what.kind === 'video' || what.kind === 'image'); // prettier-ignore
    if (seen(project).length) {
      const lay = (fit: 'whole' | Fit) =>
        void editor.edit((from) => seen(from).reduce((so, { id }) => shaping.lay(so, id, fit), from)); // prettier-ignore
      row(choiceRow('In the frame', waysToLie(seen(project).every(({ what }) => what.kind === 'video')), lay), (from) => {
        const all = new Set(seen(from).map((one) => fitOf(one.what, placeIn(one, from.frame).fit)));
        return all.size === 1 ? [...all][0] : undefined;
      }); // prettier-ignore
    }
    add(look, group(button('Delete', () => editor.edit((from) => remove(from, ids))), button('Delete and close the gaps', () => editor.edit((from) => remove(from, ids, true))))); // prettier-ignore
  };

  /** One of the effects of an item, in the order they are put on: how strong it is, and all it has to choose. */
  const showEffect = (project: Project, id: string, at: number) => {
    const now = (from: Project) => findItem(from, id)!.item;
    const all = (from: Project) => now(from).effects;
    const its = all(project)[at]!;
    const shader = EFFECTS.get(its.id);
    const name = shader?.name ?? its.id;
    const part = document.createElement('div');
    part.className = 'part effect';
    part.setAttribute('role', 'group');
    part.setAttribute('aria-label', name);
    const title = document.createElement('h3');
    title.textContent = name;
    part.append(title);
    const was = room;
    add(part);
    room = part;
    const usual = Object.fromEntries((shader?.settings ?? []).flatMap(({ keys, usual }) => keys.map((key, i) => [key, usual[i]!] as const))); // prettier-ignore
    const write = (to: Parameters<typeof effectAt>[3], doing: string, steady = false) =>
      editor.edit((from) => effectAt(from, id, at, to, usual, frame(), steady), { doing: `${id} ${at} ${doing}` }); // prettier-ignore
    if (shader) {
      row(numberRow('Strength', { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, settle, set: (to) => write({ strength: to }, 'strength') }), (from) => {
        // Where it comes or goes ready-made, it is how strong it gets.
        const { kind, most } = comingOf(all(from)[at]!);
        return kind === 'own' ? valueAt(all(from)[at]!.strength, intoOf(now(from))) : most;
      }); // prettier-ignore
      pointing.rows(id, at, add, row, (show) => refresh.push(show));
      const settings = (from: Project) => settingsAt(all(from)[at]!.settings, intoOf(now(from)));
      if (shader.settings.length) {
        // How far it is shown is what this one is there for, and is set beside its points.
        const [near, rest] = its.id === REVEAL ? [shader.settings.slice(0, 1), shader.settings.slice(1)] : [[], shader.settings]; // prettier-ignore
        for (const setting of near) showSetting(setting, settings, (changes) => write({ settings: changes }, Object.keys(changes).join())); // prettier-ignore
        away(
          name,
          () => {
            for (const setting of rest)
            showSetting(setting, settings, (changes) => write({ settings: changes }, Object.keys(changes).join(), setting.kind === 'switch' || setting.kind === 'direction')); // prettier-ignore
          },
          String(at),
        );
        const to = further('Settings', `clip ${at}`);
        to.setAttribute('aria-label', `Settings of ${name}`);
        add(to);
      }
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
    room = was;
  };

  /** What can be chosen of a shader, by what it says of itself. */
  const showSetting = (
    setting: Setting,
    settings: (from: Project) => Look['settings'],
    write: (changes: Record<string, number>) => void,
  ) => settingRows(setting, write, settle, (one, value) => row(one, (from) => value(settings(from))));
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
    if (!sound) showCue(id);
    if (!sound && known)
      if (shader.settings.length) {
        away(shader.name, () => {
          for (const setting of shader.settings)
            showSetting(setting, (from) => findItem(from, id)!.item.transition?.settings ?? {}, (changes) => withSetting(editor, id, changes)); // prettier-ignore
        });
        add(further('Settings'));
      }
    add(
      group(
        ...(sound ? [] : [opens('transitions', 'Pick another')]),
        button('Remove', () => {
          editor.edit((from) => setJoin(from, id, 0), { choose: () => ({ kind: 'item', id }) });
          say('A cut, with no transition');
        }),
      ),
    );
  };
  /** Whether a layer is heard while one edits, which is nothing of the video. */
  const showMute = (id: string) =>
    row(switchRow('Mute while you edit', () => muting.toggle(id), 'The video you export still has its sound'), () => muting.has(id)); // prettier-ignore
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
    const element = heading(layerName(project, id), count === 1 ? '1 item' : `${count} items`);
    add(element);
    const called = textRow('Name', { settle, set: (name) => editor.edit((from) => setLayerName(from, id, name), { doing: `${id} name` }) }); // prettier-ignore
    const box = called.element.querySelector('input')!;
    box.maxLength = LONGEST_LAYER_NAME;
    row(called, (from) => (document.activeElement === box ? box.value : (from.layers.find((one) => one.id === id)?.name ?? ''))); // prettier-ignore
    refresh.push((from) => {
      box.placeholder = layerName(setLayerName(from, id, ''), id);
      element.querySelector('h2')!.textContent = layerName(from, id);
    });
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
    if (layer.kind === 'sound' || hasSound(project, layer)) showMute(id);
    if (layer.kind === 'sound') showUnder(id);
    add(group(go('Move up', -1), go('Move down', 1)), away);
  };
  const showNothing = () => {
    if (hushing.on) hushing.rows([], add, row);
    const steps = guiding.panel();
    add(steps.element);
    refresh.push(steps.show);
  };

  let shownAt = -1;
  return {
    at() {
      if (frame() === shownAt) return;
      shownAt = frame();
      for (const one of refresh) one(editor.project);
    },
    show() {
      shownAt = frame();
      const { project, chosen } = editor;
      const found = isOn(chosen) ? findItem(project, chosen.id) : undefined;
      // All that it is made of but not what its rows show for themselves.
      const beside = found?.items[found.i - 1];
      const count = project.layers.map(({ id, items }) => (id === chosen?.id ? items.length : '')).join(' ');
      const key = JSON.stringify([chosen, hushing.on, found && [found.item.what.kind, found.item.transition?.id, found.item.effects.map(({ id }) => id), found.layer.id, layerName(project, found.layer.id), beside?.id, !!beside && endOf(beside) > found.item.at], project.layers.length, !!project.script, count, found?.item.what.kind === 'title' && cardOf(found.item.what, project.pack), chosen?.kind === 'part' && planning.key(project, chosen.id)]); // prettier-ignore
      if (key !== made) {
        made = key;
        const [was, many] = [worn, found?.item.effects.length ?? 0];
        worn = { id: chosen?.id, many };
        refresh = [];
        const held = box.contains(document.activeElement);
        const there = fields.contains(document.activeElement);
        box.replaceChildren();
        fields.replaceChildren();
        if (!chosen) showNothing();
        else if (chosen.kind === 'part') planning.rows(chosen.id, add, row, (by) => refresh.push(by));
        else if (chosen.kind === 'layer') showLayer(project, chosen.id);
        else if (chosen.kind === 'join') showJoin(project, chosen.id);
        else if (chosen.also) showSeveral(project, idsOf(chosen));
        else showItem(project, found!.item);
        apart.hidden = !fields.childElementCount;
        called.textContent = box.querySelector('h2')?.textContent ?? '';
        if (there) (apart.hidden ? document.getElementById('settings-title')! : called).focus({ preventScroll: true });
        // One that was just put on is not to be out of sight, with all there is to set above it.
        if (was.id === chosen?.id && many > was.many) [...box.querySelectorAll('.part.effect')].at(-1)?.scrollIntoView({ block: 'nearest' }); // prettier-ignore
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
