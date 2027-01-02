/** Asks the worker to have a voice read, and puts together what it says. */
import { mannerOf } from '../core/aloud';
import { PARTS, RATE, type Aloud, type Caption, type Voice } from '../core/project';
import type { Said } from '../voices/openers';
import { Unheard } from './recording';
import type { FromReading, ToReading } from './reading.worker';
import type { VoiceId } from './voices';

/** By which voice, and how, in the numbers of `Manner`. */
export interface How {
  readonly voice: VoiceId;
  readonly speed: number;
  readonly pause: number;
}
export interface Reading {
  readonly sound: Float32Array<ArrayBuffer>;
  readonly rate: number;
  readonly voice: Voice;
  /** When each word is said, in hundredths of a frame. There are fewer, or none, where that is not known. */
  readonly words?: readonly Caption[];
}
export interface Reads {
  /** What a voice makes of a text, or nothing once it is called off. A large one says how much of it has come, from 0 to 1. */
  read(how: How, sentences: readonly string[], signal: AbortSignal, fetching?: (part: number) => void): Promise<Reading | undefined>; // prettier-ignore
}

/** One sound of many, with where each of them ends in hundredths of a frame, none past the last whole one there is. */
export function joined(by: Aloud, sentences: readonly string[], all: readonly Said[], rate: number): Reading {
  const sound = new Float32Array(all.reduce((sum, { sound }) => sum + sound.length, 0));
  const placed = (at: number) => Math.floor((at / rate) * RATE * PARTS);
  const words: Caption[] = [];
  let at = 0;
  const parts = all.map((one, i) => {
    sound.set(one.sound, at);
    for (const { says, from, to } of one.words ?? []) words.push({ says, from: placed(at + from), to: placed(at + to) }); // prettier-ignore
    at += one.sound.length;
    return { says: sentences[i]!, ends: placed(at) };
  });
  return { sound, rate, voice: { ...by, parts }, ...(words.length ? { words } : {}) };
}

export function createReads(): Reads {
  let worker: Worker | undefined;
  let ids = 0;
  return {
    read(how, sentences, signal, fetching = () => {}) {
      worker ??= new Worker(new URL('./reading.worker.ts', import.meta.url), { type: 'module' });
      const its = worker;
      const post = (message: ToReading) => its.postMessage(message);
      const id = ++ids;
      const all: Said[] = [];
      let rate = 0;
      return new Promise((resolve, reject) => {
        const over = new AbortController();
        const end = (by: () => void) => {
          over.abort();
          by();
        };
        its.addEventListener('message', ({ data }: MessageEvent<FromReading>) => {
          if (data.id !== id) return;
          if (data.type === 'fetching') fetching(data.part);
          else if (data.type === 'said') {
            all.push(data);
            rate = data.rate;
          } else if (data.type === 'unfetched') end(() => reject(new Unheard('The voice could not be fetched from Hugging Face. Are you online?')));
          else if (data.type === 'failed') end(() => reject(new Error('The voice could not read it.')));
          else end(() => resolve(signal.aborted ? undefined : joined({ by: how.voice, ...mannerOf(how) }, sentences, all, rate)));
        }, { signal: over.signal }); // prettier-ignore
        // It never came, or fell over, and another is made the next time.
        its.addEventListener('error', () => {
          worker = undefined;
          its.terminate();
          end(() => reject(new Error('The voice could not be fetched.')));
        }, { signal: over.signal }); // prettier-ignore
        signal.addEventListener('abort', () => post({ type: 'stop', id }), { signal: over.signal });
        post({ type: 'read', id, how, sentences });
      });
    },
  };
}
