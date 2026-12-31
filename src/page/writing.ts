/** What is said in the video, heard and written down as its captions, whoever asked for it. All else can be done meanwhile. */
import { captionsIn } from '../core/captions';
import { filesThatSpeak, stretchesOf, written } from '../core/fromspeech';
import { PARTS, RATE, type Project } from '../core/project';
import type { Editor } from './editor';
import { createHearing } from './hearing';
import { timesOf } from './timing';

/** How long a file is listened to before its captions are begun without knowing where somebody speaks. */
const PATIENCE = 20_000;

/** How a file is heard. */
export interface Heard {
  /** How loud a file is at each of its frames, nothing while that is being found out, or `none` where it never will be. */
  readonly loud: (media: string) => ArrayLike<number> | 'none' | undefined;
  /** What is said between two times in a file, in seconds, as whatever hears words wants it. */
  readonly speech: (media: string, from: number, to: number) => Promise<Float32Array<ArrayBuffer>>;
}
export interface Writing {
  /** The files that can be listened to, as one can be missing. */
  speaking(project: Project): readonly string[];
  /** Has the captions be what is said, and gives what there is to say of that. */
  write(signal: AbortSignal, told: (words: string) => void, progress: (part: number) => void): Promise<string>;
}

export function createWriting(
  editor: Editor,
  { loud, speech }: Heard,
  settle: () => void | Promise<void> = () => editor.settle(),
): Writing {
  const hearing = createHearing();
  const loudness = (media: string) => {
    const its = loud(media);
    return its === 'none' ? undefined : its;
  };
  const speaking = (project: Project) => filesThatSpeak(project).filter((media) => loud(media) !== 'none');
  /** Waits until it is known how loud these are, by which they are cut where nobody speaks, or until it has been long enough. */
  const known = async (files: readonly string[], signal: AbortSignal) => {
    const until = performance.now() + PATIENCE;
    while (!signal.aborted && performance.now() < until && files.some((media) => loud(media) === undefined))
      await new Promise((resolve) => setTimeout(resolve, 100));
  };
  return {
    speaking,
    async write(signal, told, progress) {
      const files = speaking(editor.project);
      told('Listening for where you speak…');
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
          progress(part);
          // Said once, and not at each step of it, to whoever hears it read out.
          if (what !== doing) told(what === 'fetching' ? 'Getting ready to listen. It takes longer the first time…' : 'Writing down what is said. You can go on with something else…'); // prettier-ignore
          doing = what;
        },
      );
      if (!words) return 'It was stopped, and nothing was changed.';
      const heard = stretches.map((stretch, i) => ({ stretch, words: words[i]! }));
      const times = await timesOf(editor.project);
      await settle();
      // What came is laid on the project as it is by now.
      const done = editor.edit((from) => written(times(from), heard, loudness));
      const many = captionsIn(editor.project).length;
      if (done)
        return `${many === 1 ? '1 caption' : `${many} captions`}, written down from what is said. Names and rare words may be wrong, so read them through.`;
      if (!words.some(({ length }) => length)) return 'No words were heard. It knows English alone, spoken clearly.';
      return many ? 'They say what is said already.' : 'There are more words than there is room for captions.';
    },
  };
}
