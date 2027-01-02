/** Asks the worker what is said in sound, a stretch at a time. */
import type { Word } from '../ears/words';
import type { FromHearing, ToHearing } from './hearing.worker';

export interface Hearing {
  /**
   * The words of each of these, or nothing once it is called off. Each is up to 30 s of one channel, at 16,000 moments to a
   * second, and is asked for only as the one before is done, so that no more than one is held at a time.
   */
  hear(
    sounds: readonly (() => Promise<Float32Array<ArrayBuffer>>)[],
    signal: AbortSignal,
    progress: (what: 'fetching' | 'hearing', part: number) => void,
  ): Promise<readonly (readonly Word[])[] | undefined>;
}

export function createHearing(): Hearing {
  let worker: Worker | undefined;
  /** Whether it has all that it hears with. */
  let ready = false;
  /** All that was asked before, as only one thing is heard at a time. */
  let before: Promise<unknown> = Promise.resolve();

  /** It hears nothing while it is at work, a stop least of all, so it is ended, and another is made the next time. */
  const end = () => {
    worker?.terminate();
    worker = undefined;
    ready = false;
  };
  const ask = (message: ToHearing, signal: AbortSignal, fetching: (part: number) => void) =>
    new Promise<FromHearing | undefined>((resolve, reject) => {
      worker ??= new Worker(new URL('./hearing.worker.ts', import.meta.url), { type: 'module' });
      const its = worker;
      const over = new AbortController();
      const done = (by: () => void) => {
        over.abort();
        by();
      };
      const fail = (words: string) => {
        end();
        done(() => reject(new Error(words)));
      };
      its.addEventListener('message', ({ data }: MessageEvent<FromHearing>) => {
        if (data.type === 'fetching') fetching(data.part);
        else if (data.type === 'failed') fail(ready ? 'The words could not be heard.' : 'What hears the words could not be fetched from Hugging Face. Are you online?');
        else done(() => resolve(data));
      }, { signal: over.signal }); // prettier-ignore
      // It never came, or fell over.
      its.addEventListener(
        'error',
        () => fail('What hears the words could not be fetched from Hugging Face. Are you online?'),
        { signal: over.signal },
      );
      signal.addEventListener('abort', () => {
        end();
        done(() => resolve(undefined));
      }, { signal: over.signal }); // prettier-ignore
      its.postMessage(message, message.type === 'hear' ? [message.sound.buffer] : []);
    });

  return {
    async hear(sounds, signal, progress) {
      const called = new Promise<undefined>((resolve) => {
        if (signal.aborted) resolve(undefined);
        signal.addEventListener('abort', () => resolve(undefined), { once: true });
      });
      const all = before.then(async () => {
        const heard: (readonly Word[])[] = [];
        if (!sounds.length || signal.aborted) return heard;
        if (!ready) {
          if (!(await ask({ type: 'open' }, signal, (part) => progress('fetching', part)))) return heard;
          ready = true;
        }
        progress('hearing', 0);
        for (const sound of sounds) {
          const its = await sound();
          // While a sound is waited for, the worker is at nothing, and is kept.
          if (signal.aborted) return heard;
          const answer = await ask({ type: 'hear', sound: its }, signal, () => {});
          if (answer?.type !== 'heard') return heard;
          heard.push(answer.words);
          progress('hearing', heard.length / sounds.length);
        }
        return heard;
      });
      const heard = Promise.race([called, all.then((words) => (signal.aborted ? undefined : words))]);
      before = heard.catch(() => {});
      return heard;
    },
  };
}

let one: Hearing | undefined;
/** The one that all of the page asks, as what it hears by takes half a gigabyte. */
export const theHearing = (): Hearing => (one ??= createHearing());
