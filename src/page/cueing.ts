/**
 * The sounds that come with transitions and titles, on the page: the rows that set them for a whole video, and the fetching of
 * those it needs out of the library. Which are heard, and when, is worked out in `core/cues.ts`. One that is fetched goes in as
 * what was found out, and is no step back, as nobody chose it.
 */
import { CUE_IDS, CUES, cueFile, cuesMissing, cuesUsed, setCues } from '../core/cues';
import type { Found } from '../core/library';
import type { Project } from '../core/project';
import type { Editor } from './editor';
import type { KeptFile } from './kept';
import type { Library } from './library';
import { numberRow, selectRow, switchRow, type Row } from './rows';

export interface Cueing {
  show(): void;
  /** What there is in the library was changed, so what was not found in it may be there. */
  renew(): void;
  /** Waits until what is to be heard is there, as far as it can be had. */
  ready(): Promise<void>;
}
type Its = Found<KeptFile>;
/** By kind, where the file lies that somebody chose last, for the next video to begin with. */
const KEY = 'cutup sounds';
const chosen = (): Record<string, unknown> => {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return typeof all === 'object' && all !== null ? (all as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const choose = (of: string, key: string) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...chosen(), [of]: key }));
  } catch {
    // This browser keeps nothing, and the next video has the first there is.
  }
};

export function createCueing(
  editor: Editor,
  {
    library,
    on,
    say,
  }: {
    readonly library: () => Promise<Library>;
    /** Whether there is a library to look in yet. */
    readonly on: () => boolean;
    readonly say: (words: string) => void;
  },
): Cueing {
  const section = document.getElementById('settings-sounds')!;
  const refresh: ((project: Project) => void)[] = [];
  const row = <T>({ element, show }: Row<T>, value: (project: Project) => T) => {
    section.append(element);
    refresh.push((project) => show(value(project)));
    return element;
  };
  let effects: readonly Its[] | undefined;
  /** Those that the library has none of, or whose file is gone. */
  let without = new Set<string>();
  let work: Promise<void> | undefined;

  const wanted = () => (on() && !editor.drags ? cuesMissing(editor.project).filter((of) => !without.has(of)) : []);
  const fetch = async () => {
    const its = await library();
    effects ??= await its.effects();
    for (const of of wanted()) {
      const all = effects.filter(({ media }) => media.cue!.of === of);
      const one = all.find(({ file }) => file.key === chosen()[of]) ?? all[0];
      // It is tried again after a drag, which it would have put back.
      if (!one || (!(await its.use(one.file.key, true).catch(() => undefined)) && !editor.drags)) without.add(of);
    }
  };
  const show = () => {
    for (const one of refresh) one(editor.project);
    if (work || !wanted().length) return;
    work = fetch()
      .catch((error: unknown) => {
        console.warn(error);
        for (const of of wanted()) without.add(of);
      })
      .finally(() => {
        work = undefined;
        show();
      });
  };

  let heard: HTMLAudioElement | undefined;
  /** Has another be the one of its kind, and lets whoever chose it hear it. */
  const pick = async (key: string) => {
    const one = effects?.find(({ file }) => file.key === key);
    const file = one && (await (await library()).use(key, false).catch(() => undefined));
    if (!file) return say('That sound could not be had.');
    choose(one.media.cue!.of, key);
    heard?.pause();
    const url = URL.createObjectURL(file);
    heard = new Audio(url);
    heard.addEventListener('pause', () => URL.revokeObjectURL(url), { once: true });
    await heard.play().catch(() => undefined);
  };

  row(switchRow('Play sounds on transitions and titles', (is) => editor.edit((from) => setCues(from, is ? 1 : undefined))), ({ cues }) => !!cues); // prettier-ignore
  const volume = row(numberRow('How loud they are', { least: 0, most: 2, step: 0.01, unit: '%', shown: 100, settle: () => editor.settle(), set: (to) => editor.edit((from) => setCues(from, to), { doing: 'how loud sounds are' }) }), ({ cues }) => cues?.volume ?? 1); // prettier-ignore
  refresh.push(({ cues }) => (volume.hidden = !cues));
  for (const of of CUE_IDS) {
    const element = row(
      selectRow(CUES[of], (key) => void pick(key)),
      (project) => {
        const now = cueFile(project, of);
        const all = (effects ?? []).filter(({ media }) => media.cue!.of === of);
        const its = now && all.find(({ name, media }) => name === now.name && media.lasts === now.lasts);
        return {
          now: its?.file.key ?? '',
          all: [...(its ? [] : [['', now?.name ?? 'None'] as const]), ...all.map(({ file, name }) => [file.key, name] as const)], // prettier-ignore
        };
      },
    );
    refresh.push((project) => (element.hidden = !cuesUsed(project).includes(of)));
  }
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  section.append(note);
  refresh.push((project) => {
    const missing = cuesMissing(project).map((of) => (Object.hasOwn(CUES, of) ? CUES[of as keyof typeof CUES] : of));
    const words = !project.cues
      ? ''
      : missing.length
        ? work || !effects
          ? 'Looking for the sounds in the library…'
          : `The library has no sound for ${missing.join(', ')}. Open a file of sounds in the library to have them.`
        : cuesUsed(project).length
          ? 'Each transition and title can have another, in its own details.'
          : 'Nothing in this video has a sound yet. Soft fades have none by themselves.';
    if (note.textContent !== words) note.textContent = words;
  });

  return {
    show,
    renew() {
      effects = undefined;
      without = new Set();
      show();
    },
    async ready() {
      show();
      while (work) await work;
    },
  };
}
