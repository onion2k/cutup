/** The Save button, what it asks before it begins, and the line that says how far it is and can call it off. */
import { setFrame } from '../core/edits';
import { lengthOf, type FrameId, type Project } from '../core/project';
import { seenAt } from '../core/at';
import { FRAMES } from '../core/project';
import { bytesOf, coverOf, hasCaptions, hasTitle, leastFor, makingFor, subtitlesOf, UNDER, USUAL_WISHES, wishesFrom, withoutCaptions, type Wishes } from '../core/saving'; // prettier-ignore
import { ALL_IN, partsOf, type Left } from '../core/tracks';
import { draw } from './face';
import { checksDrawn, drawnOf, sameDrawn } from './checking';
import { button, numberRow, selectRow, switchRow } from './rows';
import { saveVideo, Unsaved } from './save';
import type { Sound } from './sound';
import type { Stage } from './stage';
import { createTracking, leftWords } from './tracking';
import type { Worth } from './worth';

export interface Saver {
  /** Shows whether there is anything to save. */
  show(): void;
  /** Whether a video is being saved. */
  readonly on: boolean;
  /** What the last one was drawn on. */
  readonly stage: Stage | undefined;
  /** How far it is, or what came of the last. */
  readonly words: string;
  /**
   * Saves it as it is now in these shapes, as the button does, for whoever asked nobody anything. What is not said of its
   * files is as it was chosen last, and all of its layers are in it but for what is said here.
   */
  begin(frames: readonly FrameId[], its?: Partial<Wishes>, left?: Left): void;
}
/** Where each shape is at home, for whoever does not know it by its numbers. */
const FOR: Readonly<Record<FrameId, string>> = {
  wide: 'YouTube and websites',
  square: 'Feeds, such as LinkedIn’s',
  portrait: 'Feeds, and larger there on a phone',
  tall: 'Reels, Shorts, TikTok and Stories',
};
/** How long it goes on before it is said how long is left, in milliseconds, as the first frames say little of the rest. */
const TELLS = 2000;

const KEY = 'cutup saves';
/** What was chosen last in this browser, which the next video is likely to be saved by too. */
function chosen(): Wishes {
  try {
    return wishesFrom(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return USUAL_WISHES;
  }
}
function remember(wishes: Wishes): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(wishes));
  } catch {
    // This browser keeps nothing, and the next is as usual.
  }
}

const sizeOf = (bytes: number) => (bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const leftOf = (seconds: number) => {
  // By fives, as one that changes with every second is no truer.
  const about = Math.max(5, Math.ceil(seconds / 5) * 5);
  return about < 90 ? `about ${about} seconds left` : `about ${Math.round(about / 60)} minutes left`;
};

export function createSaver({
  project,
  frame: onShow,
  name,
  fileOf,
  sound,
  say,
  worth,
  posted,
  written,
  muted,
}: {
  readonly project: () => Project;
  /** Which frame is on show. */
  readonly frame: () => number;
  /** What a file is to be called, with its shape where there are others, and what its name ends in. */
  readonly name: (shape?: FrameId, ending?: string) => string;
  readonly fileOf: (media: string) => Blob | undefined;
  readonly sound: Sound;
  readonly say: (words: string) => void;
  /** What the checks say, as the details have it too. */
  readonly worth: Worth;
  /** Has it put in the journal, which is offered once it is saved. */
  readonly posted: () => void;
  /** Has the words to post with it be written, which is offered beside that. */
  readonly written: () => void;
  /** The layers that are not heard on the page, which are heard in the file unless they are muted there too. */
  readonly muted: () => readonly string[];
}): Saver {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [save, cancel, line, words] = [find<HTMLButtonElement>('save'), find('cancel'), find('saving'), find('doing')];
  const [made, links] = [find<HTMLProgressElement>('made'), find('made-files')];
  const [dialog, all, checks] = [find<HTMLDialogElement>('shapes'), find<HTMLButtonElement>('save-all'), find('checks')]; // prettier-ignore
  /** Every shape there is, by what it is called where one is chosen. */
  const shapes = [...find<HTMLSelectElement>('frame').options].map(({ value, text }) => [value as FrameId, text] as const); // prettier-ignore
  let wishes = chosen();
  let wanted = new Set<FrameId>();
  /** What was saved last, where that was several, as it is likely to be those again. */
  let last: readonly FrameId[] = [];
  let going: AbortController | undefined;
  let urls: string[] = [];
  let stage: Stage | undefined;

  const forget = () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    links.replaceChildren();
  };
  /** The button says what it does now: calls it off, or puts away the line once there is nothing to call off. */
  const show = () => {
    save.disabled = going !== undefined || !lengthOf(project());
    made.hidden = !going;
    cancel.textContent = going ? 'Cancel' : 'Close';
  };
  /** Saves it as it is now, in one shape after another. Those that are made stay, whatever comes of the rest. */
  const begin = async (
    frames: readonly FrameId[],
    from: HTMLElement,
    takes = true,
    how = wishes,
    left = tracking.left,
  ) => {
    if (going) return;
    const mine = (going = new AbortController());
    forget();
    let start = performance.now();
    /** Which time the one that is being made is, and how many were done as that was begun. */
    let [time, since] = [1, 0];
    const many = frames.length > 1;
    const [its, at] = [project(), onShow()];
    const called = frames.map((frame) => name(many ? frame : undefined));
    const done: string[] = [];
    const said = new Set<string>();
    let count = 0;
    /** Has a file downloaded, and there to be had again. */
    const give = (file: Blob, called: string, words: string) => {
      const url = URL.createObjectURL(file);
      urls.push(url);
      const link = document.createElement('a');
      [link.href, link.download, link.className] = [url, called, 'button'];
      link.textContent = words;
      links.append(link);
      link.click();
    };
    const tell = (part: number, its = 1) => {
      const so = (count + part) / frames.length;
      // Once more from its beginning, of which what went before says nothing.
      if (its !== time) [time, start, since] = [its, performance.now(), so];
      const gone = performance.now() - start;
      made.value = so;
      const left = gone > TELLS && so > since ? `, ${leftOf(((gone / (so - since)) * (1 - so)) / 1000)}` : '';
      const now = `Exporting${its > 1 ? ' again, as it came out too large' : ''}${many ? ` ${count + 1} of ${frames.length}` : ''}, ${Math.floor(so * 100)}%${left}`;
      if (words.textContent !== now) words.textContent = now;
    };
    tell(0);
    show();
    line.hidden = false;
    // The button that was pressed can no longer be.
    if (takes) cancel.focus();
    say(`Exporting the ${many ? 'videos' : 'video'}. You can go on with it meanwhile.`);
    let wrong = '';
    try {
      for (const [i, frame] of frames.entries()) {
        const { file, notes } = await saveVideo({ project: setFrame(its, frame), left, wishes: how, fileOf, sound, progress: tell, signal: mine.signal, begun: (its) => (stage = its) }); // prettier-ignore
        give(file, called[i]!, many ? `Download ${frame} again` : 'Download again');
        done.push(`Exported as ${called[i]}, ${sizeOf(file.size)}.`);
        count++;
        // What is so of each of them is said once.
        said.add(notes);
        const shaped = partsOf(setFrame(its, frame), left).seen;
        // What is left off the picture of the video is left off its cover as well.
        const face = coverOf(how.words === 'file' ? withoutCaptions(shaped) : shaped, how.cover, at);
        if (!face) continue;
        const cover = name(many ? frame : undefined, 'jpg');
        const off = new Promise<never>((_, reject) => {
          mine.signal.addEventListener('abort', () => reject(new DOMException('It was called off.', 'AbortError')));
        });
        // The video is there without it, and is not to be taken for lost.
        const drawn = draw(face, fileOf, FRAMES[frame].width, 0.92, seenAt).catch((error: unknown) => {
          console.warn(error);
          return undefined;
        });
        const picture = await Promise.race([drawn, off]);
        if (picture) give(picture, cover, many ? `Cover of ${frame} again` : 'Cover again');
        done.push(picture ? `Its cover is ${cover}.` : 'Its cover could not be drawn.');
      }
      if (how.words !== 'picture' && hasCaptions(its)) {
        const file = name(undefined, 'srt');
        give(new Blob([subtitlesOf(its)], { type: 'application/x-subrip' }), file, 'Captions again');
        done.push(`Its captions are ${file}.`);
      }
    } catch (error) {
      wrong = mine.signal.aborted ? 'The export was cancelled.' : error instanceof Unsaved ? error.message : 'The video could not be exported.'; // prettier-ignore
      // There is nothing to be had from it, and whoever called it off knows.
      if (mine.signal.aborted && !done.length) line.hidden = true;
    }
    if (done.length) said.add(leftWords(its, left));
    if (done.length) links.append(button('Write the post', written), button('Add it to the journal', posted));
    words.textContent = [...done, ...said, wrong].filter(Boolean).join(' ');
    going = undefined;
    show();
    say(words.textContent);
    // The one that was pressed is out of sight.
    if (line.hidden && takes) from.focus();
  };

  cancel.addEventListener('click', () => {
    if (going) going.abort();
    else {
      forget();
      line.hidden = true;
      save.focus();
    }
  });

  const wish = (its: Partial<Wishes>) => {
    wishes = { ...wishes, ...its };
    remember(wishes);
    choose();
  };
  const settle = () => {};
  const size = selectRow('File size', (size) => wish({ size: size as Wishes['size'] }));
  const under = numberRow('Under', { ...{ least: UNDER.least, most: UNDER.most, step: 1, unit: 'MB', slider: false, settle }, set: (under) => wish({ under }) }); // prettier-ignore
  const cover = selectRow('Cover image', (cover) => wish({ cover: cover as Wishes['cover'] }));
  const captions = selectRow('Captions', (words) => wish({ words: words as Wishes['words'] }));
  const tracking = createTracking(muted, () => choose());
  find('files-of').append(size.element, under.element, cover.element, captions.element, tracking.element);
  const even = switchRow('Even loudness', (even) => wish({ even }));
  even.show(wishes.even);
  find('settings-saving').append(even.element);
  /** What there is to choose of the files, and what comes of it. Gives whether they can be made so. */
  const showFiles = () => {
    const its = project();
    const [frame, frames] = [[...wanted][0] ?? its.frame, lengthOf(its)];
    const each = wanted.size > 1 ? ' each' : '';
    const about = (size: 'best' | 'smaller') => sizeOf(bytesOf(makingFor(frame, frames, { ...wishes, size })!, frames));
    size.show({ now: wishes.size, all: [['best', `Best, up to ${about('best')}${each}`], ['smaller', `Smaller, up to ${about('smaller')}${each}`], ['under', 'Under a size I say']] }); // prettier-ignore
    under.element.hidden = wishes.size !== 'under';
    under.show(wishes.under);
    cover.show({ now: wishes.cover, all: [['none', 'None'], ['title', hasTitle(partsOf(its, tracking.left).seen) ? 'The title card' : 'The first shot'], ['now', 'What is on show now']] }); // prettier-ignore
    captions.element.hidden = !hasCaptions(its);
    captions.show({ now: wishes.words, all: [['picture', 'On the picture'], ['both', 'On the picture, and as a file'], ['file', 'As a file alone']] }); // prettier-ignore
    tracking.show(its);
    const making = makingFor(frame, frames, wishes);
    const { width, height } = FRAMES[frame];
    const words = !making
      ? `It is too long for that. The least it can be is ${leastFor(frames)} MB.`
      : making.width < width
        ? `To fit, the picture is made ${making.width} by ${making.height}, and not ${width} by ${height}.`
        : '';
    if (find('files-said').textContent !== words) find('files-said').textContent = words;
    return making !== undefined;
  };
  const choose = () => {
    all.disabled = !showFiles() || !wanted.size;
    all.textContent = wanted.size > 1 ? `Export ${wanted.size} videos` : 'Export 1 video';
  };
  const rows = shapes.map(([frame, words]) => {
    const row = switchRow(`${words}. ${FOR[frame]}`, (is) => {
      if (is) wanted.add(frame);
      else wanted.delete(frame);
      choose();
    });
    find('which').append(row.element);
    return [frame, row] as const;
  });
  const list = worth.list({
    leaves: () => dialog.close(),
    changed(was) {
      if (was.layers === project().layers && was.script === project().script) sameDrawn(was, project());
      check();
      // It may be shorter than it was.
      choose();
    },
  });
  checks.append(list.element);
  let off: AbortController | undefined;
  dialog.addEventListener('close', () => off?.abort());
  /** Says what is worth a look. What takes drawing comes after, as nobody is to wait for it to save. */
  const check = () => {
    off?.abort();
    const { signal } = (off = new AbortController());
    const its = project();
    list.show(its, drawnOf(its));
    checksDrawn(its, fileOf, signal).then((more) => {
      if (!signal.aborted && dialog.open && project() === its) list.show(its, more);
    }, console.warn); // prettier-ignore
  };
  save.addEventListener('click', () => {
    wanted = new Set([project().frame, ...last]);
    for (const [frame, row] of rows) row.show(wanted.has(frame));
    choose();
    check();
    dialog.showModal();
    all.focus();
  });
  find('shapes-close').addEventListener('click', () => dialog.close());
  all.addEventListener('click', () => {
    dialog.close();
    // As they are listed, and not as they were chosen.
    const frames = shapes.map(([frame]) => frame).filter((frame) => wanted.has(frame));
    last = frames.length > 1 ? frames : [];
    void begin(frames, save);
  });
  return {
    show,
    get on() {
      return going !== undefined;
    },
    get stage() {
      return stage;
    },
    get words() {
      return line.hidden ? '' : words.textContent;
    },
    begin: (frames, its = {}, left = ALL_IN) => void begin(frames, save, false, { ...wishes, ...its }, left),
  };
}
