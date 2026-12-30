/** Asks the worker to have a voice read, and puts together what it says. */
import { PARTS, RATE, type Voice } from '../core/project';
import { sentencesOf } from '../core/voice';
import type { FromReading, ToReading } from './reading.worker';
import type { VoiceId } from './voices';

export interface Reading {
  readonly sound: Float32Array<ArrayBuffer>;
  readonly rate: number;
  readonly voice: Voice;
}
export interface Reads {
  /** What a voice makes of a text, or nothing once it is called off. */
  read(voice: VoiceId, text: string, signal: AbortSignal): Promise<Reading | undefined>;
}

/** One sound of many, with where each of them ends in hundredths of a frame, none past the last whole one there is. */
export function joined(by: string, sentences: readonly string[], all: readonly Float32Array[], rate: number): Reading {
  const sound = new Float32Array(all.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  const parts = all.map((one, i) => {
    sound.set(one, at);
    at += one.length;
    return { says: sentences[i]!, ends: Math.floor((at / rate) * RATE * PARTS) };
  });
  return { sound, rate, voice: { by, parts } };
}

export function createReads(): Reads {
  let worker: Worker | undefined;
  let ids = 0;
  return {
    read(voice, text, signal) {
      worker ??= new Worker(new URL('./reading.worker.ts', import.meta.url), { type: 'module' });
      const its = worker;
      const post = (message: ToReading) => its.postMessage(message);
      const [id, sentences] = [++ids, sentencesOf(text)];
      const all: Float32Array[] = [];
      let rate = 0;
      return new Promise((resolve, reject) => {
        const over = new AbortController();
        const end = (by: () => void) => {
          over.abort();
          by();
        };
        its.addEventListener('message', ({ data }: MessageEvent<FromReading>) => {
          if (data.id !== id) return;
          if (data.type === 'said') {
            all.push(data.sound);
            rate = data.rate;
          } else if (data.type === 'failed') end(() => reject(new Error('The voice could not read it.')));
          else end(() => resolve(signal.aborted ? undefined : joined(voice, sentences, all, rate)));
        }, { signal: over.signal }); // prettier-ignore
        // It never came, or fell over, and another is made the next time.
        its.addEventListener('error', () => {
          worker = undefined;
          its.terminate();
          end(() => reject(new Error('The voice could not be fetched.')));
        }, { signal: over.signal }); // prettier-ignore
        signal.addEventListener('abort', () => post({ type: 'stop', id }), { signal: over.signal });
        post({ type: 'read', id, voice, sentences });
      });
    },
  };
}
