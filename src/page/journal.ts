/**
 * The journal on the page: a view of the window of projects, with what was posted, what is due to be looked at, a page to
 * each video, and the file that all of it is copied to. What is typed of a video that is in it is kept as each box is left.
 */
import {
  addLook,
  addPost,
  COUNTS,
  DAY,
  dueIn,
  join,
  markOf,
  LONGEST_LINK,
  LONGEST_NAME_HERE,
  LONGEST_NOTE,
  LONGEST_TOPIC,
  looksOf,
  MOST_POSTS,
  MOST_VIDEOS,
  newEntry,
  placeName,
  PLACES,
  postsOf,
  readCount,
  readJournal,
  readLink,
  removeLook,
  removePost,
  savedFrom,
  setEntry,
  setLook,
  setPost,
  tableOf,
  takeOut,
  topicAs,
  topicsOf,
  videosOf,
  weekOf,
  writeJournal,
  type Counts,
  type Entry,
  type Journal as All,
  type Look,
  type Post,
} from '../core/journal';
import { LONGEST_POST } from '../core/project';
import { writeCopy, type Wrote } from './journalcopy';
import { openJournalStore, type Copy, type Handle, type JournalStore } from './journalstore';
import { button, group } from './rows';

/** What somebody has to post, and where. */
export interface Written {
  readonly place: string;
  readonly says: string;
}
export interface Journal {
  /** Shows what there is now, unless something is being written in it. */
  show(): Promise<void>;
  /** Has the video that is open added, or goes to it where it is there already, with the words of the post where they are given. */
  posted(words?: Written): Promise<void>;
}

/** How many videos are listed at a time, and how many topics are there to be pressed. */
const [PAGE, TOPICS] = [60, 12];
const CANNOT = 'That could not be kept. There may be no room.';
const TYPES = [{ description: 'Cutup journal', accept: { 'application/json': ['.json' as const] } }];
type Pickers = {
  showSaveFilePicker?: (how: object) => Promise<Handle>;
  showOpenFilePicker?: (how: object) => Promise<Handle[]>;
};

const two = (n: number) => String(n).padStart(2, '0');
/** A moment as the box for one has it, by the clock where it is read. */
const typed = (at: number): string => {
  const day = new Date(at);
  return `${String(day.getFullYear()).padStart(4, '0')}-${two(day.getMonth() + 1)}-${two(day.getDate())}T${two(day.getHours())}:${two(day.getMinutes())}`;
};
const dayOf = (at: number) => {
  const its = new Date(at);
  const year = its.getFullYear() === new Date().getFullYear() ? {} : ({ year: 'numeric' } as const);
  return its.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...year });
};
const timeOf = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const momentOf = (at: number) => `${dayOf(at)}, ${timeOf(at)}`;
const afterOf = (post: Post, at: number) => {
  const days = Math.round((at - post.at) / DAY);
  return days < 1 ? 'on the day' : days === 1 ? 'after a day' : days === 7 ? 'after a week' : `after ${days.toLocaleString()} days`; // prettier-ignore
};
const said = (look: Counts) =>
  COUNTS.flatMap((one) => {
    const count = look[one];
    return count === undefined ? [] : [`${count.toLocaleString()} ${count === 1 ? one.slice(0, -1) : one}`];
  }).join(', ');

type Child = Node | string | false | undefined;
function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  its: object = {},
  ...inside: Child[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  Object.assign(made, its);
  made.append(...inside.filter((one) => one !== false && one !== undefined));
  return made;
}
const named = (words: string, box: HTMLElement, more = '') => make('label', { className: more }, words, box);
/** What it says is only heard by whoever cannot see what it is beside. */
const called = (one: HTMLButtonElement, words: string) => {
  one.setAttribute('aria-label', words);
  return one;
};
/** Something that cannot be had back, which is asked again in its place. */
function twice(does: string, what: string, act: () => void, words = `${does} ${what}`): HTMLElement {
  const box = group();
  const first = called(
    button(words, () => {
      const keep = button('Keep', () => {
        box.replaceChildren(first);
        first.focus();
      });
      box.replaceChildren(called(button(`${does} for good`, act), `${does} for good, ${what}`), keep);
      keep.focus();
    }),
    `${does} ${what}`,
  );
  box.append(first);
  return box;
}

/** Boxes for the numbers of one moment. */
function numbers(look: Counts = {}) {
  const boxes = COUNTS.map((one) => {
    const box = make('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', value: look[one]?.toLocaleString('en') ?? '' }); // prettier-ignore
    return [one, box] as const;
  });
  return {
    elements: boxes.map(([one, box]) => named(`${one[0]!.toUpperCase()}${one.slice(1)}`, box, 'count')),
    first: boxes[0]![1],
    /** What is typed there, or nothing where some of it is no number, which is marked. */
    read(): Counts | undefined {
      const counts: Partial<Record<(typeof COUNTS)[number], number>> = {};
      let wrong: HTMLInputElement | undefined;
      for (const [one, box] of boxes) {
        const count = readCount(box.value);
        if (typeof count === 'number') counts[one] = count;
        if (count === 'wrong') wrong ??= box;
        if (count === 'wrong') box.setAttribute('aria-invalid', 'true');
        else box.removeAttribute('aria-invalid');
      }
      return wrong ? undefined : counts;
    },
    clear: () => boxes.forEach(([, box]) => (box.value = '')),
  };
}
const NO_NUMBER = 'That is not a whole number. Write it as 1240, 1,240 or 1.2K.';
const NO_NUMBERS = 'Type at least one of the numbers.';

/** Buttons of which one is on, or none. */
function chips(name: string, all: readonly (readonly [id: string, name: string])[], on: string, pick: (id: string) => void) {
  const made = all.map(([id, name]) => {
    const one = button(name, () => {
      show(id);
      pick(id);
    });
    return [id, one] as const;
  });
  const element = group(...made.map(([, one]) => one));
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', name);
  const show = (on: string) => made.forEach(([id, one]) => one.setAttribute('aria-pressed', String(id === on)));
  show(on);
  return { element, show };
} // prettier-ignore

/** The project that is open, unless there is nothing in it. It has no name where it would only be an untitled one. */
interface Suggested {
  readonly project: string;
  readonly name: string;
  /** What somebody wrote to be posted with it, by place. What only comes of its script may not be what was posted. */
  readonly says: Readonly<Record<string, string>>;
}

export async function createJournal(
  panel: HTMLElement,
  {
    download,
    say,
    suggested,
  }: {
    readonly download: (file: Blob, name: string) => void;
    readonly say: (words: string) => void;
    readonly suggested: () => Suggested | undefined;
  },
): Promise<Journal> {
  const pickers = window as unknown as Pickers;
  const writes = pickers.showSaveFilePicker !== undefined && pickers.showOpenFilePicker !== undefined;
  const store: JournalStore = await openJournalStore();
  let all: All = [];
  let copy: Copy | undefined;
  /** Why the file has not all there is, where that is known. */
  let wrote: Wrote | undefined;
  let left = 0;
  let most = PAGE;
  let lasting = false;
  /** What is on show, where it is not the list: something that is being written, which is not to be made again. */
  let page: { readonly leave: () => void; readonly draft?: () => boolean } | undefined;

  const refresh = async (more: All = []) => {
    if (more.length) await store.join(more);
    const read = await store.joinHeld();
    [all, left] = [read.journal, read.left];
    copy = await store.copy();
  };
  const behind = () => all.length > 0 && markOf(all) !== copy?.mark;
  /** One change after another, each kept before the next, and then in the file. */
  let before: Promise<unknown> = Promise.resolve();
  const after = <T>(work: () => Promise<T>): Promise<T | undefined> => {
    const mine = before.then(work).catch((error: unknown) => {
      console.warn(error);
      say(CANNOT);
      return undefined;
    });
    before = mine;
    return mine;
  };
  const writeFile = async (ask: boolean, handle = copy?.handle) => {
    if (!handle) return;
    const done = await writeCopy(store, handle, ask);
    wrote = done.wrote;
    if (done.journal) all = done.journal;
    copy = await store.copy();
  };
  /** Keeps a video as it is now, and gives whether it could be. `ask` is as in `writeCopy`. */
  const keep = (entry: All[number], ask: boolean) => {
    // At once, as whoever closes the window may load the page again before the database has it.
    store.hold(entry);
    return after(async () => {
      await refresh();
      // Or a browser that is short of room may let go of it by itself.
      if (!lasting) void navigator.storage.persist().catch(() => {});
      lasting = true;
      await writeFile(ask);
      return true;
    });
  };
  const now = (id: string) => all.find((one): one is Entry => one.id === id && !('gone' in one));

  // The file.

  /** Nothing where whoever was asked for a file thought better of it. */
  const picked = async (work: () => Promise<Handle | undefined>) => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return undefined;
      throw error;
    }
  };
  const suggestedName = (ending: string) => `Cutup journal ${typed(Date.now()).slice(0, 10)}.${ending}`;
  const begin = () =>
    after(async () => {
      const handle = await picked(() => pickers.showSaveFilePicker!({ suggestedName: suggestedName('json'), types: TYPES })); // prettier-ignore
      if (!handle) return;
      await writeFile(true, handle);
      say(wrote === 'written' ? `The journal is copied to ${handle.name} after every change.` : troubleOf(handle.name));
      list();
    });
  const fetchCopy = () =>
    after(async () => {
      await refresh();
      download(new Blob([writeJournal(all)], { type: 'application/json' }), suggestedName('json'));
      await store.setCopy({ made: Date.now(), mark: markOf(all) });
      await refresh();
      list();
    });
  /** Joins a journal from elsewhere to this one. It is the file to write from then on where there is none yet. */
  const bring = async (file: File, handle?: Handle) => {
    const read = readJournal(await file.text());
    if ('refused' in read)
      return say(read.refused === 'newer' ? `${file.name} was made by a newer version of Cutup.` : `${file.name} is not a journal, or is damaged.`); // prettier-ignore
    await refresh(read.all);
    await writeFile(true, copy?.handle ?? handle);
    copy = await store.copy();
    const lost = read.left ? ` ${read.left} ${read.left === 1 ? 'thing' : 'things'} in it could not be read, and it is left as it is.` : ''; // prettier-ignore
    const count = videosOf(all).length;
    say(`${file.name} was joined to the journal, which has ${count} ${count === 1 ? 'video' : 'videos'} now.${lost}`);
    list();
  };
  const troubleOf = (name: string): string =>
    ({
      written: '',
      'not allowed': `${name} is behind, as the browser has not let Cutup write to it.`,
      gone: `${name} is not where it was. Choose a file again.`,
      'not readable': `${name} cannot be read as a journal, so it was left as it is. Choose another file.`,
      newer: `${name} was written by a newer version of Cutup, so it was left as it is.`,
      failed: `${name} could not be written.`,
    })[wrote ?? 'not allowed'];
  /** Where it is copied to, and what there is to do about that. */
  const copied = (): HTMLElement => {
    const buttons: HTMLElement[] = [];
    const handle = copy?.handle;
    const is = all.length > 0;
    let words = '';
    const anew = wrote === 'gone' || wrote === 'not readable' || wrote === 'newer';
    const fresh = () => button(handle ? 'Choose another file' : 'Keep a copy in a file', () => void begin());
    if (!is) words = '';
    else if (writes && handle && !behind())
      words = `A copy is kept in ${handle.name}. Last written ${momentOf(copy!.made)}.`; // prettier-ignore
    else if (writes && handle) {
      words = troubleOf(handle.name);
      buttons.push(anew ? fresh() : button('Write it now', () => void after(async () => {
        await writeFile(true);
        say(wrote === 'written' ? '' : troubleOf(handle.name));
        list();
      }))); // prettier-ignore
    } else {
      words = !copy
        ? 'The journal is only in this browser, and is gone if its data is cleared.'
        : `The last copy is of ${momentOf(copy.made)}${behind() ? ', and there have been changes since' : ''}.`;
      buttons.push(writes ? fresh() : button('Download a copy', () => void fetchCopy()));
    }
    const input = make('input', { type: 'file', accept: '.json' });
    input.addEventListener('change', () => {
      const [file] = input.files ?? [];
      if (file) void after(() => bring(file));
      input.value = '';
    });
    const opens = 'Open a journal file';
    buttons.push(
      writes
        ? button(opens, () => void after(async () => {
            const handle = await picked(async () => (await pickers.showOpenFilePicker!({ types: TYPES }))[0]);
            if (handle) await bring(await handle.getFile(), handle);
          }))
        : make('label', { className: 'button' }, opens, input),
    ); // prettier-ignore
    if (is) buttons.push(button('Save as a spreadsheet', () => {
      const table = tableOf(all, (at) => typed(at).replace('T', ' '));
      // It begins with what tells Excel that it is in UTF-8.
      download(new Blob(['\ufeff', table], { type: 'text/csv' }), suggestedName('csv'));
    })); // prettier-ignore
    return make('div', { className: 'copied' }, !!words && make('p', {}, words), group(...buttons));
  };

  // The list.

  const list = () => {
    page = undefined;
    const videos = videosOf(all);
    const due = dueIn(all, Date.now());
    const rows = videos.slice(0, most).map((entry) => {
      const posts = postsOf(entry).toReversed();
      const name = button(entry.name || 'Untitled', () => open(entry.id));
      name.className = 'name';
      return make(
        'li',
        {},
        name,
        !!entry.topic && make('span', { className: 'soft' }, entry.topic),
        ...posts.map((post) => {
          const look = weekOf(post) ?? looksOf(post).at(-1);
          const waits = Date.now() - post.at < 6.5 * DAY;
          return make(
            'div',
            { className: 'post' },
            make('span', { className: 'soft' }, `${placeName(post.place)}, ${momentOf(post.at)}`),
            make('span', {}, look ? `${said(look)}, ${afterOf(post, look.at)}` : waits ? `To be looked at on ${dayOf(post.at + 7 * DAY)}` : 'No numbers yet'), // prettier-ignore
          );
        }),
      );
    });
    panel.replaceChildren(
      group(
        Object.assign(
          button('Add a post', () => add()),
          { className: 'strong' },
        ),
      ),
      ...due.map(({ entry, post }) => asks(entry, post)),
      videos.length
        ? make('ul', { className: 'listed' }, ...rows)
        : make('p', {}, 'Nothing is in the journal yet. Add each video as you post it, and its views, reactions and comments a week later.'), // prettier-ignore
      ...(videos.length > most
        ? [
            group(
              button('Show more', () => {
                most += PAGE;
                list();
              }),
            ),
          ]
        : []),
      copied(),
      ...(left ? [make('p', {}, `${left} of what is kept here cannot be read, and is left as it is.`)] : []),
    );
    panel.querySelector('.listed')?.setAttribute('aria-label', 'Posted videos');
  };
  /** One that is a week old, with room for its numbers. */
  const asks = (entry: Entry, post: Post): HTMLElement => {
    const [boxes, look] = [numbers(), crypto.randomUUID()];
    const form = make('form', { className: 'due', noValidate: true });
    const name = entry.name || 'Untitled';
    form.append(
      make('div', {}, make('h3', {}, 'A week old: add its numbers'), make('span', { className: 'soft' }, `${name}, `, post.link ? make('a', { href: post.link, target: '_blank', rel: 'noopener noreferrer' }, placeName(post.place)) : placeName(post.place))), // prettier-ignore
      ...boxes.elements,
      make('button', { type: 'submit', className: 'strong' }, 'Save'),
    );
    form.setAttribute('aria-label', `The numbers of ${name}`);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const counts = boxes.read();
      const one = now(entry.id);
      if (!counts) return say(NO_NUMBER);
      const next = one && addLook(one, post.id, look, Date.now(), counts, Date.now());
      if (!next || next === one) return say(NO_NUMBERS);
      void keep(next, true).then((done) => {
        if (!done) return;
        say(`The numbers of ${name} are in the journal.`);
        list();
        panel.querySelector<HTMLElement>('.due input, button')?.focus();
      });
    });
    return form;
  };

  // A page to one video.

  /** Where, when and by what link, with what the link says filled in. */
  const whereabouts = (
    its: { place: string; link: string; at: number; says?: string },
    changed: () => void,
    written: Suggested['says'] = {},
  ) => {
    let place = its.place;
    const says = make('textarea', { rows: 4, dir: 'auto', maxLength: LONGEST_POST, value: its.says ?? written[place] ?? '' }); // prettier-ignore
    /** Has it be what was written for another place, unless somebody has typed there. */
    let own = false;
    says.addEventListener('input', () => (own = true));
    const moved = () => {
      if (!own && its.says === undefined) says.value = written[place] ?? '';
    };
    const link = make('input', { type: 'text', inputMode: 'url', autocomplete: 'off', maxLength: LONGEST_LINK, value: its.link }); // prettier-ignore
    const when = make('input', { type: 'datetime-local', value: typed(its.at) });
    const hint = make('span', { className: 'soft' });
    hint.setAttribute('role', 'status');
    const known = Object.entries(PLACES);
    const places = chips('Where', Object.hasOwn(PLACES, place) ? known : [...known, [place, place]], place, (id) => {
      place = id;
      moved();
      changed();
    });
    link.addEventListener('input', () => {
      const read = readLink(link.value, Date.now());
      if (read) places.show((place = read.place));
      moved();
      if (read?.at !== undefined) when.value = typed(read.at);
      const wrong = link.value.trim() !== '' && !/^\s*https?:\/\/[^\s/]/i.test(link.value);
      hint.textContent = wrong ? 'That is not a link to a page, so it will not be kept.' : read?.at !== undefined ? `The link says ${placeName(read.place)}, ${momentOf(read.at)}. Change it if that is wrong.` : read ? `The link says ${placeName(read.place)}, but not when.` : ''; // prettier-ignore
    });
    for (const one of [link, when, says]) one.addEventListener('change', changed);
    return {
      elements: [named('Link to the post', link), hint, make('div', { className: 'field' }, 'Where', places.element), named('When', when), named('Words of the post', says)], // prettier-ignore
      /** The moment as it was, to the second, where the box still says it. */
      read: (at: number) => ({ place, link: link.value, says: says.value, at: when.value === typed(at) || !when.value ? at : new Date(when.value).getTime() }), // prettier-ignore
      when,
      link,
    };
  };
  const about = (its: Pick<Entry, 'name' | 'topic'>, changed: () => void) => {
    let topic = its.topic;
    const name = make('input', { type: 'text', autocomplete: 'off', maxLength: LONGEST_NAME_HERE, value: its.name });
    const used = topicsOf(all).slice(0, TOPICS);
    const other = make('input', { type: 'text', autocomplete: 'off', maxLength: LONGEST_TOPIC, placeholder: used.length ? 'Another' : 'Such as how-to' }); // prettier-ignore
    other.setAttribute('aria-label', 'Another topic');
    if (topic && !used.includes(topic)) used.push(topic);
    // Pressed again it is let go of, as a video can be about nothing that has a name.
    const topics = chips('What it is about', used.map((one) => [one, one] as const), topic, (id) => {
      topic = topic === id ? '' : id;
      topics.show(topic);
      other.value = '';
      changed();
    }); // prettier-ignore
    topics.element.append(other);
    other.addEventListener('input', () => topics.show(other.value.trim() ? '' : topic));
    for (const one of [name, other]) one.addEventListener('change', changed);
    return {
      name: named('Video', name),
      topics: make('div', { className: 'field' }, 'What it is about', topics.element),
      read: () => ({ name: name.value, topic: other.value.trim() ? topicAs(all, other.value) : topic }),
      box: name,
    };
  };
  const back = () => {
    const leaves = page;
    page = undefined;
    leaves?.leave();
    say('');
    void after(async () => {
      await refresh();
      if (behind()) await writeFile(true);
    }).then(() => {
      list();
      panel.querySelector('button')?.focus();
    });
  };
  const show = (its: NonNullable<typeof page>, ...inside: Child[]) => {
    page = its;
    say('');
    panel.replaceChildren(group(button('Back to the journal', back)), make('div', { className: 'video' }, ...inside));
    panel.closest('dialog')?.scrollTo(0, 0);
  };

  /** `ours` is whether it is known to be the video that is open, and is so under any name. */
  const add = (ours = false, words?: Written) => {
    if (videosOf(all).length >= MOST_VIDEOS) return say(`The journal is full, at ${MOST_VIDEOS.toLocaleString()} videos.`); // prettier-ignore
    const from = suggested();
    let touched = false;
    const its = about({ name: from?.name ?? '', topic: '' }, () => (touched = true));
    const at = Date.now();
    const place = words?.place ?? postsOf(videosOf(all)[0] ?? newEntry('', {}, 0)).at(-1)?.place ?? 'linkedin';
    const where = whereabouts({ place, link: '', at }, () => (touched = true), { ...from?.says, ...(words ? { [words.place]: words.says } : {}) }); // prettier-ignore
    const boxes = numbers();
    // There is nothing to say of one that was only just posted.
    const so = make('div', { className: 'field' }, 'Its numbers now, if you have them', make('div', { className: 'counts' }, ...boxes.elements)); // prettier-ignore
    const old = () => (so.hidden = !(Date.now() - where.read(at).at >= DAY));
    for (const one of [where.link, where.when]) one.addEventListener('input', old);
    old();
    // The same if it is pressed again since it could not be kept, or it would be there twice once there is room.
    const [id, post, look] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    let done = false;
    const adds = Object.assign(button('Add to the journal', () => {
      if (done) return;
      const counts = so.hidden ? {} : boxes.read();
      if (!counts) return say(NO_NUMBER);
      const now = Date.now();
      const said = its.read();
      const name = said.name.trim() || 'Untitled';
      // Else, under another name, it is some other video, that was not made here.
      const project = from && (ours || said.name.trim() === from.name) ? { project: from.project } : {};
      const video = newEntry(id, { ...said, ...project, name }, now);
      const next = addPost(video, post, where.read(at), now);
      if (next === video) return say('That is no time that can be kept.');
      done = true;
      void keep(addLook(next, post, look, now, counts, now), true).then((kept) => {
        done = kept === true;
        if (!kept) return;
        say(`${next.name} is in the journal.`);
        list();
        panel.querySelector('button')?.focus();
      });
    }), { className: 'strong' }); // prettier-ignore
    show({ leave: () => {}, draft: () => touched }, its.name, ...where.elements, its.topics, so, group(adds));
    panel.querySelector('.video')?.addEventListener('input', () => (touched = true));
    (its.box.value ? where.link : its.box).focus();
  };

  const open = (id: string) => {
    const entry = now(id);
    if (!entry) return list();
    const name = entry.name || 'Untitled';
    /** All that is typed on the page, put in the video as it is now. It gives the very same one where nothing was. */
    const parts: ((from: Entry) => Entry)[] = [];
    /** Numbers typed for today and not added yet, which are added as the page is left, or made again. */
    const today: ((from: Entry) => Entry)[] = [];
    let wrong = false;
    const read = (leaves: boolean) => {
      const from = now(id);
      wrong = false;
      return from && { from, next: [...parts, ...(leaves ? today : [])].reduce((video, part) => part(video), from) };
    };
    const commit = (leaves = false) => {
      const its = read(leaves);
      say(wrong ? NO_NUMBER : '');
      if (!its || its.next === its.from) return;
      // At once, so that the next that is typed is put in this one.
      all = join(all, [its.next]);
      void keep(its.next, leaves);
    };
    /** The same with something else done to it, and the page made again. */
    const does = (by: (video: Entry) => Entry) => {
      commit(true);
      const from = now(id);
      if (!from) return list();
      void keep(by(from), true).then((done) => {
        if (done && page) open(id);
      });
    };
    const its = about(entry, () => commit());
    parts.push((video) => setEntry(video, its.read(), Date.now()));
    const posts = postsOf(entry).map((post) => {
      const where = whereabouts(post, () => commit());
      parts.push((video) => setPost(video, post.id, where.read(post.at), Date.now()));
      const line = (look: Look) => {
        const boxes = numbers(look);
        for (const one of boxes.elements) one.addEventListener('change', () => commit());
        parts.push((video) => {
          const counts = boxes.read();
          if (!counts) wrong = true;
          return counts ? setLook(video, post.id, look.id, counts, Date.now()) : video;
        });
        const what = `${afterOf(post, look.at)}, ${dayOf(look.at)}`;
        const its = make('fieldset', { className: 'counts' }, make('legend', {}, `${what[0]!.toUpperCase()}${what.slice(1)}`), ...boxes.elements, twice('Remove', `the numbers ${afterOf(post, look.at)}`, () => does((video) => removeLook(video, post.id, look.id, Date.now())), 'Remove')); // prettier-ignore
        return its;
      };
      const boxes = numbers();
      const adds = button("Add today's numbers", () => {
        const counts = boxes.read();
        if (!counts) return say(NO_NUMBER);
        if (!Object.keys(counts).length) {
          boxes.first.focus();
          return say(NO_NUMBERS);
        }
        does((video) => video);
      });
      today.push((video) => {
        const counts = boxes.read();
        const next = counts ? addLook(video, post.id, crypto.randomUUID(), Date.now(), counts, Date.now()) : video;
        if (next !== video) boxes.clear();
        return next;
      });
      return make(
        'section',
        {},
        make('h3', {}, post.link ? make('a', { href: post.link, target: '_blank', rel: 'noopener noreferrer' }, `${placeName(post.place)}, ${momentOf(post.at)}`) : `${placeName(post.place)}, ${momentOf(post.at)}`), // prettier-ignore
        ...where.elements,
        ...looksOf(post).map(line),
        make('fieldset', { className: 'counts' }, make('legend', {}, 'Today'), ...boxes.elements, adds),
        postsOf(entry).length > 1 && twice('Remove', `this post, ${placeName(post.place)}`, () => does((video) => removePost(video, post.id, Date.now())), 'Remove this post'), // prettier-ignore
      );
    });
    const note = make('textarea', { rows: 3, maxLength: LONGEST_NOTE, value: entry.note });
    note.addEventListener('change', () => commit());
    parts.push((video) => setEntry(video, { note: note.value }, Date.now()));
    const free = Object.keys(PLACES).find((place) => !postsOf(entry).some((post) => post.place === place)) ?? 'other';
    show(
      { leave: () => commit(true) },
      ...[its.name, its.topics, named('Worth remembering', note)],
      ...posts,
      postsOf(entry).length < MOST_POSTS && group(button('I posted it somewhere else too', () => does((video) => addPost(video, crypto.randomUUID(), { place: free, at: Date.now() }, Date.now())))), // prettier-ignore
      twice('Delete', 'this video from the journal', () => {
        page = undefined;
        void keep(takeOut(now(id) ?? entry, Date.now()), true).then((done) => {
          if (done) say(`${name} is out of the journal.`);
          list();
          panel.querySelector('button')?.focus();
        });
      }),
    );
    panel.querySelector('button')?.focus();
  };

  // What was typed last is kept as the window is closed, or the page goes, with no word from the box it is in.
  panel.closest('dialog')?.addEventListener('close', () => page?.leave());
  window.addEventListener('pagehide', () => page?.leave());

  const reread = async () => {
    const could = await after(async () => {
      await refresh();
      if (behind()) await writeFile(false);
      return true;
    });
    // With no room for what is held there is still all the rest to show.
    if (!could) await after(async () => void ({ journal: all, left } = await store.join([])));
  };
  return {
    async show() {
      if (page) return;
      await reread();
      list();
    },
    async posted(words) {
      // One that is half written is not to be lost for it.
      if (page?.draft?.()) return say('This one is not in the journal yet. Add it, or go back to the journal.');
      const leaves = page;
      page = undefined;
      leaves?.leave();
      await reread();
      const from = suggested();
      const had = from && savedFrom(all, from.project);
      if (!had) {
        list();
        return add(true, words);
      }
      const name = had.name || 'Untitled';
      const its = words?.says && postsOf(had).find(({ place }) => place === words.place);
      // What it says there already may be what was posted, and is left alone.
      const next = !words?.says || (its && its.says) ? had : its ? setPost(had, its.id, { says: words.says }, Date.now()) : addPost(had, crypto.randomUUID(), { ...words, at: Date.now() }, Date.now()); // prettier-ignore
      if (next !== had && !(await keep(next, true))) return;
      open(had.id);
      say(next === had ? `${name} is in the journal already.` : `${name} is in the journal already, and has these words for ${placeName(words!.place)} now.`); // prettier-ignore
    },
  };
}
