/** Has a voice read, a sentence at a time, so that nothing else waits for it. */
import { Unfetched } from '../voices/fetched';
import { OPENERS, type Reader, type Said } from '../voices/openers';
import { AFTER, tidied } from '../voices/tidy';
import type { How } from './reading';
import type { VoiceId } from './voices';

export type ToReading =
  | { readonly type: 'read'; readonly id: number; readonly how: How; readonly sentences: readonly string[] }
  | { readonly type: 'stop'; readonly id: number };
export type FromReading =
  | ({ readonly type: 'said'; readonly id: number; readonly rate: number } & Said)
  | { readonly type: 'fetching'; readonly id: number; readonly part: number }
  | { readonly type: 'done' | 'failed' | 'unfetched'; readonly id: number };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToReading>) => void;
  postMessage(message: FromReading, transfer?: Transferable[]): void;
};
let opened: { readonly voice: VoiceId; readonly reader: Promise<Reader> } | undefined;
const stopped = new Set<number>();

async function read(id: number, { voice, speed, pause }: How, sentences: readonly string[]): Promise<void> {
  if (opened?.voice !== voice) {
    opened = { voice, reader: OPENERS[voice]((part) => scope.postMessage({ type: 'fetching', id, part })) };
  }
  const reader = await opened.reader;
  for (const [i, sentence] of sentences.entries()) {
    // Lets a stop be heard of.
    await new Promise((resolve) => setTimeout(resolve));
    if (stopped.has(id)) break;
    const said = tidied(
      await reader.read(sentence, speed / 100),
      reader,
      i < sentences.length - 1 ? pause / 100 : AFTER,
    );
    scope.postMessage({ type: 'said', id, rate: reader.rate, ...said }, [said.sound.buffer]);
  }
  stopped.delete(id);
  scope.postMessage({ type: 'done', id });
}

scope.onmessage = ({ data }) => {
  if (data.type === 'stop') {
    stopped.add(data.id);
    return;
  }
  read(data.id, data.how, data.sentences).catch((error: unknown) => {
    console.warn(error);
    // It is opened afresh the next time.
    opened = undefined;
    scope.postMessage({ type: error instanceof Unfetched ? 'unfetched' : 'failed', id: data.id });
  });
};
