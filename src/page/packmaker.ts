/**
 * The page a pack is made on, over the rest: how it looks, its cards, what it offers, its files, and one made from words. It
 * has a way back of its own. Nothing is kept until Keep is pressed, and no project is changed by it even then: whoever has
 * the pack on is offered to update. It is fetched only once a pack is to be made.
 */
import { ALWAYS, cardOf } from '../core/cards';
import { briefFor, readAnswer, type AllKnown, type Known } from '../core/brief';
import { did, historyOf, redone, settled, undone, type History } from '../core/history';
import { COLOURS, FONTS, nextId, type Packed } from '../core/pack';
import { FOLLOWS } from '../core/following';
import { allGrades, gradeBy, gradeNamed, isGradeId } from '../core/grading';
import * as packing from '../core/packing';
import type { Kind } from '../core/packing';
import { LONGEST_TRANSITION, PARTS, RATE, USUAL_TRANSITION, type Across, type Media } from '../core/project';
import { ACROSS, USUAL_ACROSS } from '../core/sitting';
import { EFFECTS } from '../draw/effects';
import type { Shader } from '../draw/shader';
import { TRANSITIONS } from '../draw/transitions';
import { createPanel, type Bench, type Panel, type Rows } from './bench';
import { createCardMaker, FACES, NAMES } from './cardmaker';
import { SIDES } from './placing';
import { Unreadable } from './files';
import { createGrid, createPreviews, type Previews } from './previews';
import { button, colourRow, group, heading, numberRow, selectRow, switchRow, textRow } from './rows';
import { lasting } from './scale';
import { settingRows } from './settings';

export interface PackMaker {
  /** Opens a pack to be worked on, with its files at hand. */
  open(pack: Packed, files: ReadonlyMap<string, File>, fresh: boolean): void;
  /** Whether there is something that has not been kept. */
  readonly risky: boolean;
}
/** The parts of the page, in the order somebody would go through them. */
const PLACES = { look: 'Look', cards: 'Cards', transitions: 'Transitions', effects: 'Effects', files: 'Files', words: 'From a description' } as const; // prettier-ignore
type Place = keyof typeof PLACES;
const ALL: Readonly<Record<Kind, ReadonlyMap<string, Shader>>> = { transitions: TRANSITIONS, effects: EFFECTS };
/** So far into a video is an effect shown, as some do nothing at its very beginning. */
const STANDS = 1.3;

const known = (all: ReadonlyMap<string, Shader>): Known[] =>
  [...all.values()].map(({ id, name, settings }) => ({
    ...{ id, name },
    // One that has several numbers goes by a name for each.
    settings: settings.map(({ keys, least, most, kind, usual }) => `${keys.join(' and ')} (${kind === 'switch' ? '0 or 1' : `${least} to ${most}`}, usually ${usual.join(' and ')})`).join(', '), // prettier-ignore
  }));

export function createPackMaker({
  look,
  keep,
  say,
}: {
  /** What there is to know of a file, or `Unreadable`. */
  readonly look: (file: File) => Promise<Omit<Media, 'id'>>;
  /** Keeps it, with its files. */
  readonly keep: (pack: Packed, files: ReadonlyMap<string, File>) => Promise<void>;
  readonly say: (words: string) => void;
}): PackMaker {
  const dialog = document.createElement('dialog');
  dialog.id = 'making';
  dialog.setAttribute('aria-labelledby', 'making-title');
  document.body.append(dialog);

  let history: History<Packed> = historyOf(packing.newPack('none', ''));
  /** What it was when it was opened, or nothing where it has never been kept. */
  let first: Packed | undefined;
  let files = new Map<string, File>();
  let place: Place = 'look';
  let busy = false;
  const risky = () => dialog.open && history.now !== first;

  const go = (next: History<Packed>) => {
    const before = history.now;
    history = next;
    if (history.now !== before) show();
  };
  const bench: Bench = {
    get pack() {
      return history.now;
    },
    edit(change, doing) {
      const before = history.now;
      go(did(history, change(before), doing));
      return history.now !== before;
    },
    settle: () => (history = settled(history)),
    fileOf: (id) => files.get(id),
    say(words) {
      said.textContent = words;
      say(words);
    },
  };

  // Along the top: what it is called, the way back, and the way out.
  const [top, title, said] = [document.createElement('div'), document.createElement('h2'), document.createElement('p')];
  [top.className, title.id, said.className] = ['top', 'making-title', 'status'];
  said.setAttribute('role', 'status');
  const [undo, redo] = [button('Undo', () => back(undone)), button('Redo', () => back(redone))];
  const back = (by: typeof undone) => {
    makers.cancel();
    go(by(history));
    // A picture or a font that is there again, or is another by the same id, is had again.
    for (const { id } of bench.pack.media) void makers.take(id);
  };
  const done = button('Keep', () => void finish());
  done.className = 'strong';
  const leave = button('Close', () => close());
  const usual = [undo, redo, done, leave];
  const ways = group(...usual);
  top.append(title, ways);
  const finish = async () => {
    if (busy) return;
    if (!risky()) return dialog.close();
    busy = true;
    said.textContent = 'Keeping…';
    try {
      const { pack } = bench;
      const its = new Map([...files].filter(([id]) => pack.media.some((one) => one.id === id)));
      await keep(packing.madeAgain(pack), its);
      first = pack;
      dialog.close();
    } catch (error) {
      console.warn(error);
      bench.say('It could not be kept. There may be no room.');
    }
    busy = false;
  };
  const close = () => {
    if (!risky()) {
      dialog.close();
      return;
    }
    const stay = button('Go on with it', () => {
      ways.replaceChildren(...usual);
      leave.focus();
    });
    ways.replaceChildren(
      button('Let go of the changes', () => dialog.close()),
      stay,
    );
    stay.focus();
    bench.say('It has changes that are not kept.');
  };

  const places = document.createElement('div');
  [places.className, places.role] = ['choices places', 'group'];
  places.setAttribute('aria-label', 'Parts of the pack');
  const tabs = (Object.keys(PLACES) as Place[]).map((to) => {
    const one = button(PLACES[to], () => {
      [place, said.textContent] = [to, ''];
      show();
    });
    places.append(one);
    const held = document.createElement('div');
    held.className = to;
    return { to, one, held };
  });
  const heldBy = (of: Place) => tabs.find(({ to }) => to === of)!.held;
  dialog.append(top, said, places, ...tabs.map(({ held }) => held));

  const settle = () => bench.settle();
  const hex = (all: readonly number[]) => `#${all.slice(0, 3).map((one) => Math.round(one * 255).toString(16).padStart(2, '0')).join('')}`; // prettier-ignore
  const parts = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16) / 255);
  // The cards beside what they look like, as whoever picks a colour wants to see it on something.
  const [set, seen] = [document.createElement('div'), document.createElement('div')];
  [set.className, seen.className] = ['set', 'seen'];
  heldBy('look').append(set, seen);
  const paint = () => {
    const styles = Object.keys(packing.cardsOf(bench.pack));
    while (seen.children.length > styles.length) seen.lastElementChild!.remove();
    while (seen.children.length < styles.length) seen.append(document.createElement('canvas'));
    styles.forEach((style, i) => {
      const canvas = seen.children[i] as HTMLCanvasElement;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `The card ${cardOf({ style }, bench.pack).name}`);
      makers.paint(canvas, style);
    });
  };
  const looks = createPanel(set, bench, () => 0, ({ add, row, each }) => {
    row(textRow('Name of the pack', { settle, set: (name) => bench.edit((pack) => packing.setName(pack, name), 'name') }), (pack) => pack.from.name); // prettier-ignore
    add(heading('Colours'));
    for (const name of COLOURS)
      row(colourRow(NAMES[name], (to) => bench.edit((pack) => packing.setColour(pack, name, hex(to)), `colour ${name}`), settle), (pack) => parts(pack.colours[name])); // prettier-ignore
    const note = document.createElement('p');
    note.setAttribute('role', 'status');
    add(note);
    each(paint);
    each(({ colours: { paper, ink } }) => (note.textContent = packing.contrast(paper, ink) < 4.5 ? 'Words in this ink are hard to read on this paper.' : '')); // prettier-ignore
    add(heading('Pictures and clips', 'One look over all that was filmed. Cards keep their own colours.'));
    const grade = (id: string) => bench.edit((pack) => packing.setGrade(pack, isGradeId(id) ? gradeBy(id, pack.grade?.strength || 1) : id ? pack.grade : undefined)); // prettier-ignore
    row(selectRow('Look of the video', grade), ({ grade }) => ({ now: grade ? (gradeNamed(grade) ?? 'own') : '', all: [['', 'None'] as const, ...allGrades, ...(grade && !gradeNamed(grade) ? [['own', 'Your own'] as const] : [])] })); // prettier-ignore
    row(numberRow('How strong', { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, settle, set: (to) => bench.edit((pack) => (pack.grade ? packing.setGrade(pack, { ...pack.grade, strength: to }) : pack), 'grade') }), ({ grade }) => grade?.strength ?? 1); // prettier-ignore
    add(heading('Fonts', 'Add font files under Files, and choose them here.'));
    for (const font of FONTS)
      row(selectRow(FACES[font], (media) => bench.edit((pack) => packing.setFont(pack, font, media))), (pack) => ({ now: pack.fonts[font] ?? '', all: [['', 'This device’s own'], ...pack.media.filter(({ kind }) => kind === 'font').map(({ id, name }): [string, string] => [id, name])] as [string, string][] })); // prettier-ignore
    add(heading('Captions', 'For videos that say nothing of it themselves.'));
    row(selectRow('Follow the voice', (id) => bench.edit((pack) => packing.setFollows(pack, id))), ({ follows = '' }) => ({ now: follows, all: [['', 'None'], ...Object.entries(FOLLOWS).map(([id, { name }]): [string, string] => [id, name])] as [string, string][] })); // prettier-ignore
    row(selectRow('Lines of captions', (id) => bench.edit((pack) => packing.setAcross(pack, id as Across))), ({ across = USUAL_ACROSS }) => ({ now: across, all: ACROSS.map((id) => [id, SIDES[id]] as const) })); // prettier-ignore
    add(heading('On every card', 'What is typed here is there in each new video.'));
    for (const [name, words] of Object.entries(ALWAYS))
      row(textRow(words, { settle, set: (text) => bench.edit((pack) => packing.setAlways(pack, name, text), `always ${name}`) }), (pack) => pack.always[name] ?? ''); // prettier-ignore
  }); // prettier-ignore

  const makers = createCardMaker(heldBy('cards'), bench, () => dialog.open && place === 'look' && paint());

  /** How long one takes to become the next, whichever are on offer. */
  const lengths = ({ add, row }: Rows) => {
    add(heading('How long they take', 'For what is put in a video from now on. 0 is a cut, and left empty it is as usual.')); // prettier-ignore
    for (const [key, name] of [['shots', 'From one shot to the next'], ['cards', 'To and from a card']] as const) {
      const set = (to?: number) => bench.edit((pack) => packing.setJoins(pack, { [key]: to }), `joins ${key}`);
      const its = numberRow(name, { least: 0, most: LONGEST_TRANSITION / RATE, step: 1 / RATE, unit: 's', slider: false, settle, set: (to) => set(Math.round(to * RATE)), clear: () => set() }); // prettier-ignore
      its.element.querySelector('input')!.placeholder = 'usual';
      row(its, ({ joins }) => (joins?.[key] === undefined ? undefined : joins[key] / RATE));
    }
  }; // prettier-ignore

  /** What it offers of one kind: all there are in a grid, and those that are in it in their order. */
  const offers = (kind: Kind, previews: () => Previews): Panel => {
    const held = heldBy(kind);
    const one = kind === 'transitions' ? 'transition' : 'effect';
    const [every, under, box, list] = ['div', 'p', 'div', 'div'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
    [box.className, list.className, every.className] = ['grid', 'offers', 'part'];
    held.append(every, under, box, list);
    under.textContent = `Press one to have it in the pack, and again to leave it out.`;
    const shaders = [...ALL[kind].values()].sort((a, b) => a.name.localeCompare(b.name));
    const lookOf = (id: string) => bench.pack[kind]?.find((other) => other.id === id) ?? { id, settings: {} };
    const grid = createGrid({
      ...{ box, shaders, plays: () => false },
      previews: { draw: (wanted) => previews().draw(wanted), sample: (...all) => previews().sample(...all), add: (...all) => previews().add(...all) }, // prettier-ignore
      press(id) {
        const on = bench.pack[kind]!.some((other) => other.id === id);
        const { name } = ALL[kind].get(id)!;
        if (!bench.edit((pack) => packing.offer(pack, kind, id, !on))) return bench.say(`There is no room for another ${one}`); // prettier-ignore
        bench.say(on ? `${name} was left out` : `${name} is in the pack`);
        if (!on) grid.run(id);
      },
      draw(id, moves) {
        const look = lookOf(id);
        if (kind === 'transitions') previews().draw({ kind: 'transition', look, progress: moves ? Math.max(0, Math.min(1, moves.part * 1.3 - 0.15)) : 0.5 }); // prettier-ignore
        else previews().draw({ kind: 'effect', look, strength: moves && !moves.times ? Math.min(1, moves.part * 1.6) : 1, seconds: STANDS + (moves ? (moves.times + moves.part) * 1.4 : 0) }); // prettier-ignore
      },
    });
    const all = createPanel(every, bench, () => 0, (rows) => {
      const { add, row } = rows;
      if (kind === 'transitions') {
        lengths(rows);
        add(heading('Which there are to pick from'));
      }
      row(switchRow(`Every ${one} there is, and any to come`, (is) => {
        bench.edit((pack) => packing.offerAll(pack, kind, is, kind === 'transitions' ? [USUAL_TRANSITION] : []));
      }), (pack) => !pack[kind]);
    }); // prettier-ignore
    let open = '';
    const mine = createPanel(list, bench, () => [bench.pack[kind]?.map(({ id }) => id), open], ({ add, row }) => {
      const its = bench.pack[kind] ?? [];
      if (its.length) add(heading('In the pack', kind === 'transitions' ? 'The first is how one shot becomes the next before anyone says.' : 'As each is set here, so it is put on.')); // prettier-ignore
      its.forEach(({ id }, i) => {
        const shader = ALL[kind].get(id);
        const name = shader?.name ?? id;
        const line = document.createElement('p');
        [line.className, line.textContent] = ['name', shader ? `${i + 1}. ${name}` : `${i + 1}. ${name}, which is not known here`]; // prettier-ignore
        const named = (words: string, label: string, by: () => void, able = true) => {
          const press = button(words, by);
          press.setAttribute('aria-label', label);
          press.disabled = !able;
          return press;
        };
        const move = (by: -1 | 1) => () => bench.edit((pack) => packing.shift(pack, kind, id, by));
        const set = named('Settings', `Settings of ${name}`, () => {
          open = open === id ? '' : id;
          show();
        });
        set.setAttribute('aria-expanded', String(open === id));
        add(line, group(
          named('Earlier', `${name} earlier`, move(-1), i > 0),
          named('Later', `${name} later`, move(1), i < its.length - 1),
          ...(shader?.settings.length ? [set] : []),
          named('Leave out', `Leave out ${name}`, () => bench.edit((pack) => packing.offer(pack, kind, id, false))),
        )); // prettier-ignore
        if (open !== id || !shader) return;
        for (const setting of shader.settings)
          settingRows(setting, (to) => bench.edit((pack) => packing.setSettings(pack, kind, id, to), `${id} ${Object.keys(to).join()}`), settle, (one, value) => row(one, () => value(lookOf(id).settings))); // prettier-ignore
      });
    }); // prettier-ignore
    let shown = '';
    return {
      show() {
        const its = bench.pack[kind];
        all.show();
        mine.show();
        box.hidden = under.hidden = !its;
        if (!its) return;
        grid.show(true, new Set(its.map(({ id }) => id)));
        if (shown === (shown = JSON.stringify(its))) return;
        if (kind === 'transitions') for (const as of ['from', 'to'] as const) previews().sample(as, undefined);
        else previews().sample('on', undefined);
        grid.draw();
      },
    };
  };
  let made: Previews | undefined;
  const previews = () => (made ??= createPreviews());
  const shows = { transitions: offers('transitions', previews), effects: offers('effects', previews) };

  /** Adds files one after another, each named where it is no good. */
  const bring = async (all: readonly File[]) => {
    const wrong: string[] = [];
    for (const file of all) {
      try {
        const media = await look(file);
        if (!dialog.open) return;
        const id = nextId(bench.pack);
        files.set(id, file);
        if (!bench.edit((pack) => packing.addFile(pack, media))) throw new Unreadable(`There is no room for ${file.name}.`); // prettier-ignore
        await makers.take(id);
      } catch (error) {
        wrong.push(error instanceof Unreadable ? error.message : `${file.name} could not be opened.`);
      }
    }
    bench.say(wrong.join(' ') || (all.length === 1 ? `${all[0]!.name} was added` : `${all.length} files were added`));
  };
  const input = document.createElement('input');
  Object.assign(input, { type: 'file', multiple: true });
  input.addEventListener('change', () => {
    void bring([...(input.files ?? [])]);
    input.value = '';
  });
  // Dropped here they are for the pack, and not for the video that is behind it.
  dialog.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void bring([...(event.dataTransfer?.files ?? [])]);
  });
  const listed = createPanel(heldBy('files'), bench, () => bench.pack.media.map(({ id }) => id), ({ add, row }) => {
    const label = document.createElement('label');
    label.className = 'button';
    label.append('Add files', input);
    add(heading('Fonts, pictures and clips', 'Fonts and pictures are for the cards. A picture, a video or a sound can be put in any video made with the pack.'), group(label)); // prettier-ignore
    for (const { id, kind, name, lasts } of bench.pack.media) {
      const about = document.createElement('p');
      const what = { font: 'Font', image: 'Picture', video: 'Video', sound: 'Sound' }[kind];
      about.textContent = kind === 'video' || kind === 'sound' ? `${what}, ${lasting(lasts / PARTS)}` : what;
      row(textRow(`Name of ${name}`, { settle, set: (to) => to.trim() && bench.edit((pack) => packing.renameFile(pack, id, to), `file ${id}`) }), (pack) => pack.media.find((one) => one.id === id)?.name ?? ''); // prettier-ignore
      const out = button('Take out', () => {
        bench.edit((pack) => packing.dropFile(pack, id));
        bench.say(`${name} was taken out`);
      });
      out.setAttribute('aria-label', `Take out ${name}`);
      add(about, group(out));
    }
  }); // prettier-ignore

  // Words to be made into a pack by whatever writes. Nothing is sent from here: it is copied out, and the answer pasted in.
  const all: AllKnown = { transitions: known(TRANSITIONS), effects: known(EFFECTS) };
  let [wish, answer] = ['', ''];
  const wrong = document.createElement('ul');
  const words = createPanel(heldBy('words'), bench, () => 0, ({ add }) => {
    const [wished, text, answered] = [textRow('What it is to look like', { lines: 3, settle, set: (to) => (wish = to) }), document.createElement('textarea'), document.createElement('label')]; // prettier-ignore
    wished.show(wish);
    [text.readOnly, text.hidden, text.rows] = [true, true, 6];
    text.setAttribute('aria-label', 'The request');
    const [name, box] = [document.createElement('span'), document.createElement('textarea')];
    [answered.className, name.textContent, box.rows, box.value] = ['row typed', 'The answer', 6, answer];
    box.addEventListener('input', () => (answer = box.value));
    answered.append(name, box);
    add(
      heading('1. Say what you want', 'Such as: calm and bookish, dark green on cream, with large quotes over the video.'), // prettier-ignore
      wished.element,
      group(button('Copy the request', () => {
        text.value = briefFor(bench.pack, wish, all);
        void navigator.clipboard.writeText(text.value).then(
          () => bench.say('The request is copied. Paste it to Claude, or to another assistant.'),
          () => {
            // It may not have been let, and is then there to be copied by hand.
            text.hidden = false;
            text.focus();
            text.select();
            bench.say('Copy the request from the box.');
          },
        );
      })),
      text,
      heading('2. Paste the answer', 'Paste the request to Claude or another assistant, and bring back all that it says. Nothing is sent from here.'), // prettier-ignore
      answered,
      group(button('Use the answer', () => {
        const got = readAnswer(answer, bench.pack, all);
        wrong.replaceChildren();
        if ('refused' in got) return bench.say(got.refused);
        const done = bench.edit((pack) => (JSON.stringify(got.pack) === JSON.stringify(pack) ? pack : got.pack));
        for (const one of got.problems) wrong.append(Object.assign(document.createElement('li'), { textContent: one }));
        // It is seen at once where there is nothing to read of what was wrong.
        if (done && !got.problems.length) place = 'look';
        show();
        const left = got.problems.length ? ' What could not be read of it was left out.' : '';
        bench.say(done ? `The pack is as the answer says.${left}` : `Nothing in it was new.${left}`); // prettier-ignore
      })),
      wrong,
    );
  }); // prettier-ignore

  const panels: Readonly<Record<Place, Panel>> = { look: looks, cards: makers, ...shows, files: listed, words };
  const show = () => {
    title.textContent = bench.pack.from.name.trim() || 'A pack with no name';
    [undo.disabled, redo.disabled] = [!history.past.length, !history.future.length];
    for (const { to, one, held } of tabs) {
      one.setAttribute('aria-pressed', String(to === place));
      held.hidden = to !== place;
    }
    panels[place].show();
  };
  dialog.addEventListener('cancel', (event) => {
    // The same key lets go of what is being dragged.
    event.preventDefault();
    if (!makers.cancel()) close();
  });
  dialog.addEventListener('close', () => {
    makers.renew();
    files = new Map();
  });
  dialog.addEventListener('keydown', (event) => {
    const { key, ctrlKey, metaKey, shiftKey, target } = event;
    // What is being typed has a way back of its own.
    if ((target as HTMLElement).matches('input[type="number"], input[type="text"], textarea')) return;
    if (!(ctrlKey || metaKey) || !/^[zy]$/i.test(key)) return;
    event.preventDefault();
    back(shiftKey || key.toLowerCase() === 'y' ? redone : undone);
  });
  new ResizeObserver(() => dialog.open && place === 'cards' && makers.show()).observe(dialog);

  return {
    get risky() {
      return risky();
    },
    open(pack, its, fresh) {
      [history, files, place] = [historyOf(pack), new Map(its), 'look'];
      first = fresh ? undefined : pack;
      [wish, answer, said.textContent] = ['', '', ''];
      wrong.replaceChildren();
      ways.replaceChildren(...usual);
      dialog.showModal();
      show();
      for (const { id } of pack.media) void makers.take(id);
    },
  };
}
