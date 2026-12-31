/** Hears the words in sound, one stretch at a time, so that nothing else waits for it. */
import type { Ears } from '../ears/ears';
import type { Word } from '../ears/words';

/** Bring what hears, or hear this with it. One is asked at a time. */
export type ToHearing =
  { readonly type: 'open' } | { readonly type: 'hear'; readonly sound: Float32Array<ArrayBuffer> };
export type FromHearing =
  | { readonly type: 'fetching'; readonly part: number }
  | { readonly type: 'open' | 'failed' }
  | { readonly type: 'heard'; readonly words: readonly Word[] };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToHearing>) => void;
  postMessage(message: FromHearing): void;
};
let ears: Promise<Ears> | undefined;

async function answer(message: ToHearing): Promise<FromHearing> {
  // A script of its own, so that this one is small.
  ears ??= import('../ears/ears').then(({ open }) => open((part) => scope.postMessage({ type: 'fetching', part })));
  const its = await ears;
  return message.type === 'open' ? { type: 'open' } : { type: 'heard', words: await its.hear(message.sound) };
}

scope.onmessage = ({ data }) => {
  answer(data).then(
    (message) => scope.postMessage(message),
    (error: unknown) => {
      console.warn(error);
      scope.postMessage({ type: 'failed' });
    },
  );
};
