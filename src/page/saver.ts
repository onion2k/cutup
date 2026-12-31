/** The Save button, what it asks before it begins, and the line that says how far it is and can call it off. */
import { setFrame } from '../core/edits';
import { lengthOf, type FrameId, type Project } from '../core/project';
import { checksOf, type Check } from '../core/checks';
import { checksDrawn } from './checking';
import { button, switchRow } from './rows';
import { saveVideo, Unsaved } from './save';
import type { Sound } from './sound';
import type { Stage } from './stage';

export interface Saver {
  /** Shows whether there is anything to save. */
  show(): void;
  /** Whether a video is being saved. */
  readonly on: boolean;
  /** What the last one was drawn on. */
  readonly stage: Stage | undefined;
  /** How far it is, or what came of the last. */
  readonly words: string;
  /** Saves it as it is now in these shapes, as the button does, for whoever asked nobody anything. */
  begin(frames: readonly FrameId[]): void;
}
/** Where each shape is at home, for whoever does not know it by its numbers. */
const FOR: Readonly<Record<FrameId, string>> = {
  wide: 'YouTube and websites',
  square: 'Feeds, such as LinkedIn’s',
  portrait: 'Feeds, and larger there on a phone',
  tall: 'Reels, Shorts, TikTok and Stories',
};
/** What the button says that leads there. */
const LEADS = { script: 'Go to the script', hook: 'Add a hook', captions: 'Add captions' } as const satisfies Record<NonNullable<Check['to']>, string>; // prettier-ignore
/** How long it goes on before it is said how long is left, in milliseconds, as the first frames say little of the rest. */
const TELLS = 2000;

const sizeOf = (bytes: number) => (bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const leftOf = (seconds: number) => {
  // By fives, as one that changes with every second is no truer.
  const about = Math.max(5, Math.ceil(seconds / 5) * 5);
  return about < 90 ? `about ${about} seconds left` : `about ${Math.round(about / 60)} minutes left`;
};

export function createSaver({
  project,
  name,
  fileOf,
  sound,
  say,
  go,
  lead,
  posted,
}: {
  readonly project: () => Project;
  /** What the file is to be called, with its shape where there are others. */
  readonly name: (shape?: FrameId) => string;
  readonly fileOf: (media: string) => Blob | undefined;
  readonly sound: Sound;
  readonly say: (words: string) => void;
  readonly go: (frame: number) => void;
  /** Goes to where something is put right that is not on the timeline. */
  readonly lead: (to: NonNullable<Check['to']>) => void;
  /** Has it put in the journal, which is offered once it is saved. */
  readonly posted: () => void;
}): Saver {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [save, cancel, line, words] = [find<HTMLButtonElement>('save'), find('cancel'), find('saving'), find('doing')];
  const [made, links] = [find<HTMLProgressElement>('made'), find('made-files')];
  const [dialog, all, checks] = [find<HTMLDialogElement>('shapes'), find<HTMLButtonElement>('save-all'), find('checks')]; // prettier-ignore
  /** Every shape there is, by what it is called where one is chosen. */
  const shapes = [...find<HTMLSelectElement>('frame').options].map(({ value, text }) => [value as FrameId, text] as const); // prettier-ignore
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
  const begin = async (frames: readonly FrameId[], from: HTMLElement, takes = true) => {
    if (going) return;
    const mine = (going = new AbortController());
    forget();
    const start = performance.now();
    const many = frames.length > 1;
    const its = project();
    const called = frames.map((frame) => name(many ? frame : undefined));
    const done: string[] = [];
    const said = new Set<string>();
    const tell = (part: number) => {
      const gone = performance.now() - start;
      const so = (done.length + part) / frames.length;
      made.value = so;
      const left = gone > TELLS && so ? `, ${leftOf(((gone / so) * (1 - so)) / 1000)}` : '';
      const now = `Saving${many ? ` ${done.length + 1} of ${frames.length}` : ''}, ${Math.floor(so * 100)}%${left}`;
      if (words.textContent !== now) words.textContent = now;
    };
    tell(0);
    show();
    line.hidden = false;
    // The button that was pressed can no longer be.
    if (takes) cancel.focus();
    say(`Saving the ${many ? 'videos' : 'video'}. You can go on with it meanwhile.`);
    let wrong = '';
    try {
      for (const [i, frame] of frames.entries()) {
        const { file, notes } = await saveVideo({ project: setFrame(its, frame), fileOf, sound, progress: tell, signal: mine.signal, begun: (its) => (stage = its) }); // prettier-ignore
        const url = URL.createObjectURL(file);
        urls.push(url);
        const link = document.createElement('a');
        [link.href, link.download, link.className] = [url, called[i]!, 'button'];
        link.textContent = many ? `Download ${frame} again` : 'Download again';
        links.append(link);
        link.click();
        done.push(`Saved as ${called[i]}, ${sizeOf(file.size)}.`);
        // What is so of each of them is said once.
        said.add(notes);
      }
    } catch (error) {
      wrong = mine.signal.aborted ? 'Saving was cancelled.' : error instanceof Unsaved ? error.message : 'The video could not be saved.'; // prettier-ignore
      // There is nothing to be had from it, and whoever called it off knows.
      if (mine.signal.aborted && !done.length) line.hidden = true;
    }
    if (done.length) links.append(button('Add it to the journal', posted));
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

  const choose = () => {
    all.disabled = !wanted.size;
    all.textContent = wanted.size > 1 ? `Save ${wanted.size} videos` : 'Save 1 video';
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
  save.addEventListener('click', () => {
    wanted = new Set([project().frame, ...last]);
    for (const [frame, row] of rows) row.show(wanted.has(frame));
    choose();
    const its = project();
    const line = ({ words, at, to }: Check) => {
      const line = document.createElement('p');
      line.textContent = words;
      if (at !== undefined) line.append(' ', button('Show me', () => { dialog.close(); go(at); })); // prettier-ignore
      if (to) line.append(' ', button(LEADS[to], () => { dialog.close(); lead(to); })); // prettier-ignore
      return line;
    };
    const found = checksOf(its);
    checks.hidden = !found.length;
    checks.replaceChildren(...found.map(line));
    // What takes drawing comes after, as nobody is to wait for it to save.
    const off = new AbortController();
    dialog.addEventListener('close', () => off.abort(), { once: true });
    checksDrawn(its, fileOf, off.signal).then((more) => {
      if (!more.length || !dialog.open || project() !== its) return;
      checks.append(...more.map(line));
      checks.hidden = false;
    }, console.warn); // prettier-ignore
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
    begin: (frames) => void begin(frames, save, false),
  };
}
