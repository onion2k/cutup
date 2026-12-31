/**
 * The captions: all that the video has, in the order they come, each typed in as a shot of the script is, where Enter cuts it
 * in two and Backspace at its start joins it to the last. They are timed by the line in the timeline, so that whoever does it
 * goes by what they hear. All of this is fetched once its panel is opened.
 */
import { comingOf } from '../core/appearing';
import * as core from '../core/captions';
import type { Captioned, Which } from '../core/captions';
import { followBy, followOf, FOLLOWS, NONE, setFollows, settledFrom, type FollowId } from '../core/following';
import { begun, filesToHear } from '../core/fromscript';
import { setCaptionsAppear } from '../core/edits';
import { filesThatSpeak, stretchesOf, written } from '../core/fromspeech';
import { LONGEST_CAPTION, PARTS, RATE, type Project } from '../core/project';
import { comingRows } from './coming';
import type { Editor } from './editor';
import { fold } from './folds';
import { createHearing } from './hearing';
import { button, group, ownUndo, selectRow, write } from './rows';
import { clock, spoken } from './scale';
import { timesOf, toTime } from './timing';

/** How long nothing is typed before what comes next is another step back, in milliseconds. */
const REST = 1000;
/** How long a file is listened to before its captions are begun without knowing where somebody speaks. */
const PATIENCE = 20_000;

export interface Captioning {
  /** Whether what is said is being written down. */
  readonly listening: boolean;
  show(): void;
  /** Told with each frame as it plays. */
  at(frame: number, on: boolean): void;
  /** Goes on with one of them, as it was pressed in the timeline. */
  choose(which: Which): void;
}
interface Row {
  readonly element: HTMLElement;
  readonly go: HTMLButtonElement;
  readonly box: HTMLTextAreaElement;
}

export function createCaptioning(
  editor: Editor,
  {
    frame,
    go,
    say,
    small,
    loud,
    speech,
    watch,
  }: {
    frame: () => number;
    go: (frame: number) => void;
    say: (words: string) => void;
    /** Whether the words of what is drawn by this name are smaller than they are meant to be read at. */
    small: (name: string) => boolean;
    /** How loud a file is at each of its frames, nothing while that is being found out, or `none` where it never will be. */
    loud: (media: string) => ArrayLike<number> | 'none' | undefined;
    /** What is said between two times in a file, in seconds, as whatever hears words wants it. */
    speech: (media: string, from: number, to: number) => Promise<Float32Array<ArrayBuffer>>;
    /** Plays from one frame up to another. */
    watch: (from: number, to: number) => void;
  },
): Captioning {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [panel, list, about, said] = [find('captions-panel'), find('captions'), find('captions-about'), find('captions-said')]; // prettier-ignore
  const [begins, adds, clears] = [find<HTMLButtonElement>('begin-captions'), find<HTMLButtonElement>('add-caption'), find<HTMLButtonElement>('clear-captions')]; // prettier-ignore
  const [hears, bar] = [find<HTMLButtonElement>('hear-captions'), find<HTMLProgressElement>('captions-heard')];
  const rows: Row[] = [];
  let all: readonly Captioned[] = [];
  let shown: Project | undefined;
  /** The one that is worked on, and the one that is on the picture, by their places in the list. */
  let [on, now] = [-1, -1];

  /** Makes a change, and says why where it could not be made. */
  const edit = (change: Parameters<Editor['edit']>[0], why = '', doing?: string) => {
    const done = editor.edit(change, doing ? { doing } : {});
    // What was changed is on show at once, for the keyboard to go on in it.
    show();
    said.textContent = done ? '' : why;
    return done;
  };
  let resting: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    clearTimeout(resting);
    editor.settle();
  };
  const placeOf = (which: Which) => all.findIndex(({ media, i }) => media === which.media && i === which.i);
  /** Goes on typing in one, at a place in it. */
  const goTo = (k: number, at = 0) => {
    const box = rows[k]?.box;
    box?.focus();
    box?.setSelectionRange(at, at);
  };

  // The ways to time the one that is worked on, which are under it.
  const time = (words: string, by: typeof core.startCaption, why: string) =>
    button(words, () => {
      const one = all[on];
      if (!one) return;
      settle();
      const at = frame();
      if (edit((from) => by(from, one, at), why)) say(`Caption ${on + 1}, ${words.toLowerCase()}, at ${spoken(at)}`);
    });
  const timing = group(
    time('Starts here', core.startCaption, 'It cannot start there. Put the line in the same clip, after the caption before it has begun.'), // prettier-ignore
    time(
      'Ends here',
      core.endCaption,
      'It cannot end there. Put the line in the same clip, after the caption has begun.',
    ),
    button('Take it out', () => {
      const one = all[on];
      if (!one) return;
      settle();
      const k = on;
      edit((from) => core.removeCaption(from, one));
      say(`Caption ${k + 1} was taken out`);
      if (all.length) goTo(Math.min(k, all.length - 1));
      else (!begins.disabled ? begins : hears.disabled ? adds : hears).focus();
    }),
  );
  timing.setAttribute('role', 'group');
  const choose = (k: number) => {
    if (on === k && rows[k]?.element.contains(timing)) return;
    rows[on]?.element.classList.remove('on');
    on = k;
    const row = rows[k];
    if (!row) return timing.remove();
    row.element.classList.add('on');
    timing.setAttribute('aria-label', `When caption ${k + 1} is there`);
    row.element.append(timing);
  };

  const make = (k: number): Row => {
    const [element, box] = [document.createElement('li'), document.createElement('textarea')];
    const goes = button('', () => {
      choose(k);
      go(seenFrom(all[k]!));
    });
    [box.maxLength, box.rows] = [LONGEST_CAPTION, 1];
    box.setAttribute('aria-label', `Caption ${k + 1}`);
    element.append(goes, box);
    box.addEventListener('focus', () => choose(k));
    box.addEventListener('blur', settle);
    box.addEventListener('input', () => {
      const { media, i } = all[k]!;
      edit((from) => core.setCaption(from, { media, i }, box.value), '', `caption ${media} ${i}`);
      clearTimeout(resting);
      resting = setTimeout(settle, REST);
    });
    box.addEventListener('keydown', (event) => {
      // An Enter that ends a word being composed, as in Japanese, is part of the typing.
      if (event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      const { selectionStart: at, selectionEnd: to, value } = box;
      const one = all[k]!;
      if (event.key === 'Enter') {
        event.preventDefault();
        settle();
        // At its end there is nothing to cut off, and whoever types is on their way to the next.
        if (!value.slice(to).trim()) goTo(k + 1);
        else if (edit((from) => core.splitCaption(from, one, at, to), 'There is nothing before that to cut it from, or it is too short.')) goTo(placeOf({ media: one.media, i: one.i + 1 })); // prettier-ignore
      } else if (event.key === 'Backspace' && !at && !to && one.i > 0) {
        const before = all[placeOf({ media: one.media, i: one.i - 1 })];
        if (!before) return;
        event.preventDefault();
        settle();
        const place = before.says.length + (before.says && one.says ? 1 : 0);
        if (edit((from) => core.joinCaption(from, one), 'The two together are longer than a caption can be.')) goTo(placeOf(before), place); // prettier-ignore
      }
    });
    list.append(element);
    return { element, go: goes, box };
  };

  /** The times of what voices say, which is soon known, and what is said meanwhile. */
  const asked = async (project: Project) => {
    if (!toTime(project).length) return (from: Project) => from;
    said.textContent = 'Asking the voice when each word is said…';
    const times = await timesOf(project);
    said.textContent = '';
    return times;
  };
  const loudness = (media: string) => {
    const its = loud(media);
    return its === 'none' ? undefined : its;
  };
  const many = () => {
    const { length } = core.captionsIn(editor.project);
    return length === 1 ? '1 caption' : `${length} captions`;
  };
  // Beginning, once it is known where somebody speaks.
  let waits: { readonly until: number; readonly timer: ReturnType<typeof setTimeout> } | undefined;
  let beginning = false;
  const begin = async () => {
    if (beginning) return;
    beginning = true;
    await beginAll();
    beginning = false;
  };
  const beginAll = async () => {
    // It is known when a voice says each word, and an older one is asked once more.
    const times = await asked(editor.project);
    const { project } = editor;
    const files = filesToHear(project);
    const listening = files.some((media) => loud(media) === undefined);
    if (listening && (!waits || performance.now() < waits.until)) {
      waits ??= { until: performance.now() + PATIENCE, timer: setTimeout(() => void begin(), PATIENCE + 100) };
      said.textContent = 'Listening for where you speak…';
      return;
    }
    clearTimeout(waits?.timer);
    waits = undefined;
    if (!files.length) return void (said.textContent = 'There is nothing to begin from any more.');
    settle();
    if (!edit((from) => begun(times(from), loudness), 'There are more words than there is room for captions.')) return;
    const exact = editor.project.media.every(({ captions = [], words = [] }) => captions.every(({ from }) => words.some((one) => one.from === from))); // prettier-ignore
    said.textContent = exact ? `${many()}, timed by the voice.` : `${many()}, timed by guess. Play it, and where one is off, choose it, stop at the right place and press Starts here or Ends here.`; // prettier-ignore
  };
  begins.addEventListener('click', () => void begin());

  // Writing down what is said. It takes a while, and all else can be done meanwhile.
  const hearing = createHearing();
  let calls: AbortController | undefined;
  /** Those that can be listened to, as a file can be missing. */
  const speaking = (project: Project) => filesThatSpeak(project).filter((media) => loud(media) !== 'none');
  /** Waits until it is known how loud these are, by which they are cut where nobody speaks, or until it has been long enough. */
  const known = async (files: readonly string[], signal: AbortSignal) => {
    const until = performance.now() + PATIENCE;
    while (!signal.aborted && performance.now() < until && files.some((media) => loud(media) === undefined))
      await new Promise((resolve) => setTimeout(resolve, 100));
  };
  const writeDown = async (signal: AbortSignal): Promise<string> => {
    const files = speaking(editor.project);
    said.textContent = 'Listening for where you speak…';
    await known(files, signal);
    const stretches = stretchesOf(editor.project, loudness).filter(({ media }) => files.includes(media));
    let doing = '';
    const words = await hearing.hear(
      stretches.map(
        ({ media, from, to }) =>
          () =>
            speech(media, from / PARTS / RATE, to / PARTS / RATE),
      ),
      signal,
      (what, part) => {
        if (signal.aborted) return;
        bar.value = part;
        // Said once, and not at each step of it, to whoever hears it read out.
        if (what !== doing) said.textContent = what === 'fetching' ? 'Getting ready to listen. It takes longer the first time…' : 'Writing down what is said. You can go on with something else…'; // prettier-ignore
        doing = what;
      },
    );
    if (!words) return 'It was stopped, and nothing was changed.';
    const heard = stretches.map((stretch, i) => ({ stretch, words: words[i]! }));
    const times = await timesOf(editor.project);
    settle();
    // What came is laid on the project as it is by now.
    const done = editor.edit((from) => written(times(from), heard, loudness));
    show();
    if (done)
      return `${many()}, written down from what is said. Names and rare words may be wrong, so read them through.`;
    if (!words.some(({ length }) => length)) return 'No words were heard. It knows English alone, spoken clearly.';
    return core.captionsIn(editor.project).length
      ? 'They say what is said already.'
      : 'There are more words than there is room for captions.';
  };
  const stopped = () => {
    calls = undefined;
    bar.hidden = true;
    shown = undefined;
    show();
  };
  hears.addEventListener('click', () => {
    if (calls) return calls.abort();
    const mine = (calls = new AbortController());
    [bar.hidden, bar.value, hears.textContent] = [false, 0, 'Stop listening'];
    writeDown(mine.signal)
      .catch((error: unknown) => {
        console.warn(error);
        return `${error instanceof Error ? error.message : 'It went wrong.'} Nothing was changed. Press the button to try again.`;
      })
      .then((words) => {
        said.textContent = words;
        // Whoever went on with something else is told where they are.
        if (!panel.checkVisibility()) say(words);
        stopped();
      })
      .catch(console.error);
  });
  adds.addEventListener('click', () => {
    settle();
    let which: Which | undefined;
    const add = (from: Project) => {
      const made = core.addCaption(from, frame());
      which = made?.which;
      return made?.project ?? from;
    };
    const why = 'Put the line where a clip or a voice is heard that has no caption there yet.';
    if (!edit(add, why)) return;
    choose(placeOf(which!));
    goTo(on);
  });
  clears.addEventListener('click', () => {
    settle();
    if (edit(core.clearCaptions)) say('All captions were taken out');
    (!begins.disabled ? begins : hears.disabled ? adds : hears).focus();
  });
  ownUndo(panel, editor);

  /** The first frame at which all of its words are in their place. */
  const seenFrom = (one: Captioned) =>
    followOf(editor.project)
      ? settledFrom(editor.project, one)
      : one.at + comingOf(editor.project.appears, one.ends - one.at);
  /** Plays the one that is in sight, or the next, or else the first. */
  const watchOne = () => {
    const one = all.find(({ ends }) => ends > frame()) ?? all[0];
    if (one) watch(one.at, one.ends);
  };
  // How all of them come in, folded away until somebody wants it.
  const [comes, refresh] = [fold('Text animation', 'coming'), [] as ((project: Project) => void)[]];
  const follow = selectRow('Follow the voice', (id) => {
    void (async () => {
      settle();
      const times = id === NONE ? undefined : await asked(editor.project);
      if (edit((from) => setFollows(times?.(from) ?? from, id as FollowId)) && id !== NONE) watchOne();
    })();
  });
  comes.append(follow.element);
  refresh.push((project) => {
    const now = project.follows ?? project.pack?.follows ?? NONE;
    const ways = [[NONE, 'None'], ...Object.entries(FOLLOWS).map(([id, { name }]) => [id, name])] as [string, string][];
    follow.show({ now, all: ways.some(([id]) => id === now) ? ways : [...ways, [now, now]] });
  });
  comingRows({
    follows(project) {
      const id = followOf(project);
      return id && (followBy(id)!.usual ?? 'none');
    },
    now: ({ appears }) => appears,
    settle: () => editor.settle(),
    row({ element, show }, value) {
      comes.append(element);
      refresh.push((project) => show(value(project)));
    },
    set(changes, doing) {
      const done = editor.edit((from) => setCaptionsAppear(from, changes), doing ? { doing: `captions ${doing}` } : {});
      show();
      if (done && !doing && changes !== 'none') watchOne();
    },
  });
  list.after(comes);

  const show = () => {
    if (waits) void begin();
    if (!panel.checkVisibility()) return;
    const { project } = editor;
    if (project !== shown) {
      shown = project;
      all = core.captionsIn(project);
      const had = rows.findIndex(({ element }) => element.contains(document.activeElement));
      while (rows.length > all.length) rows.pop()!.element.remove();
      while (rows.length < all.length) rows.push(make(rows.length));
      all.forEach(({ says, at }, k) => {
        const { go, box } = rows[k]!;
        const words = clock(at);
        if (go.textContent !== words) {
          go.textContent = words;
          go.setAttribute('aria-label', `Go to caption ${k + 1}, at ${spoken(at)}`);
        }
        write(box, says);
      });
      if (on >= all.length) choose(-1);
      // Whoever was typing in one that is gone goes on in the last there is.
      if (had >= all.length && all.length) goTo(all.length - 1);
      comes.hidden = !all.length;
      for (const one of refresh) one(project);
      begins.disabled = !filesToHear(project).length;
      begins.textContent = all.length ? 'Begin again from the script' : 'Begin from the script';
      clears.hidden = !all.length;
      hears.disabled = !calls && !speaking(project).length;
      if (!calls) hears.textContent = all.length ? 'Write down again what is said' : 'Write down what is said';
    }
    const tight = all.flatMap(({ media, i }, k) => (small(`caption ${media} ${i}`) ? [k + 1] : []));
    about.textContent = all.length
      ? `Captions stay on their words when a clip is cut or moved. ${tight.length ? `The words of caption ${tight.join(', ')} are smaller than they are meant to be read at.` : 'How they look is in the pack.'}` // prettier-ignore
      : !begins.disabled
        ? 'They begin as the words of the script, laid over where you speak, or as what is heard, and are put right here.'
        : hears.disabled
          ? 'Captions are written down from what is said in your clips, or begin as the words of a script. Add a clip in which somebody speaks.'
          : 'What is said in your clips is written down here, on your device. It knows English. Or add them one by one, where the line is.';
    mark(frame(), false);
  };
  const mark = (at: number, follows: boolean) => {
    const k = all.findIndex((one) => one.at <= at && at < one.ends);
    if (k === now && (k < 0 || rows[k]!.element.hasAttribute('aria-current'))) return;
    rows[now]?.element.removeAttribute('aria-current');
    now = k;
    rows[k]?.element.setAttribute('aria-current', 'true');
    if (follows && !list.contains(document.activeElement)) rows[k]?.element.scrollIntoView({ block: 'nearest' });
  };
  return {
    get listening() {
      return !!calls;
    },
    show,
    at(frame, playing) {
      if (all.length && panel.checkVisibility()) mark(frame, playing);
    },
    choose(which) {
      show();
      const k = placeOf(which);
      choose(k);
      rows[k]?.element.scrollIntoView({ block: 'nearest' });
    },
  };
}
