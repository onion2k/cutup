/** Has a voice read, a sentence at a time, so that nothing else waits for it. */
import { VOICES, type Reader } from './voices';

export type ToReading =
  | { readonly type: 'read'; readonly id: number; readonly voice: string; readonly sentences: readonly string[] }
  | { readonly type: 'stop'; readonly id: number };
export type FromReading =
  | { readonly type: 'said'; readonly id: number; readonly sound: Float32Array<ArrayBuffer>; readonly rate: number }
  | { readonly type: 'done' | 'failed'; readonly id: number };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToReading>) => void;
  postMessage(message: FromReading, transfer?: Transferable[]): void;
};
let opened: { readonly voice: string; readonly reader: Promise<Reader> } | undefined;
const stopped = new Set<number>();

async function read(id: number, voice: string, sentences: readonly string[]): Promise<void> {
  if (opened?.voice !== voice) {
    const kind = VOICES.find((one) => one.id === voice);
    if (!kind) throw new Error(`There is no voice ${voice}.`);
    opened = { voice, reader: kind.open() };
  }
  const reader = await opened.reader;
  for (const sentence of sentences) {
    // Lets a stop be heard of.
    await new Promise((resolve) => setTimeout(resolve));
    if (stopped.delete(id)) break;
    const sound = await reader.read(sentence);
    scope.postMessage({ type: 'said', id, sound, rate: reader.rate }, [sound.buffer]);
  }
  scope.postMessage({ type: 'done', id });
}

scope.onmessage = ({ data }) => {
  if (data.type === 'stop') {
    stopped.add(data.id);
    return;
  }
  read(data.id, data.voice, data.sentences).catch((error: unknown) => {
    console.warn(error);
    // It is opened afresh the next time.
    opened = undefined;
    scope.postMessage({ type: 'failed', id: data.id });
  });
};
