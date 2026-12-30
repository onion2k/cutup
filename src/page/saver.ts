/** The Save button, and the line that says how far it is and can call it off. */
import { lengthOf, type Project } from '../core/project';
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
}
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
}: {
  readonly project: () => Project;
  /** What the file is to be called. */
  readonly name: () => string;
  readonly fileOf: (media: string) => Blob | undefined;
  readonly sound: Sound;
  readonly say: (words: string) => void;
}): Saver {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [save, cancel, line, words] = [find<HTMLButtonElement>('save'), find('cancel'), find('saving'), find('doing')];
  const [made, link] = [find<HTMLProgressElement>('made'), find<HTMLAnchorElement>('file')];
  let going: AbortController | undefined;
  let url = '';
  let stage: Stage | undefined;

  const forget = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
    link.hidden = true;
  };
  /** The button says what it does now: calls it off, or puts away the line once there is nothing to call off. */
  const show = () => {
    save.disabled = going !== undefined || !lengthOf(project());
    made.hidden = !going;
    cancel.textContent = going ? 'Cancel' : 'Close';
  };
  const begin = async () => {
    if (going) return;
    const mine = (going = new AbortController());
    forget();
    const start = performance.now();
    const called = name();
    const tell = (part: number) => {
      const gone = performance.now() - start;
      made.value = part;
      const left = gone > TELLS && part ? `, ${leftOf(((gone / part) * (1 - part)) / 1000)}` : '';
      const now = `Saving, ${Math.floor(part * 100)}%${left}`;
      if (words.textContent !== now) words.textContent = now;
    };
    tell(0);
    show();
    line.hidden = false;
    // The button that was pressed can no longer be.
    cancel.focus();
    say('Saving the video. You can go on with it meanwhile.');
    try {
      const { file, notes } = await saveVideo({ project: project(), fileOf, sound, progress: tell, signal: mine.signal, begun: (its) => (stage = its) }); // prettier-ignore
      url = URL.createObjectURL(file);
      [link.href, link.download, link.hidden] = [url, called, false];
      link.click();
      words.textContent = `Saved as ${called}, ${sizeOf(file.size)}. ${notes}`.trim();
    } catch (error) {
      if (mine.signal.aborted) line.hidden = true;
      words.textContent = mine.signal.aborted ? 'Saving was cancelled.' : error instanceof Unsaved ? error.message : 'The video could not be saved.'; // prettier-ignore
    }
    going = undefined;
    show();
    say(words.textContent);
    // The one that was pressed is out of sight.
    if (line.hidden) save.focus();
  };

  save.addEventListener('click', () => void begin());
  cancel.addEventListener('click', () => {
    if (going) going.abort();
    else {
      forget();
      line.hidden = true;
      save.focus();
    }
  });
  return {
    show,
    get on() {
      return going !== undefined;
    },
    get stage() {
      return stage;
    },
  };
}
