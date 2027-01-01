/** The sound of a project, on the page: which files there is something to hear in, and what a worker makes of them. */
import type { SoundTrack } from '../clipkit/mp4';
import { heardIn } from '../core/at';
import type { Found } from '../core/beats';
import type { Turn } from '../core/turns';
import { MOMENTS, type Stereo } from '../core/mix';
import { lengthOf, type Project } from '../core/project';
import type { FromSound, ToSound, Tracked } from './sound.worker';

/** Whether there is anything to hear in a file: some, none, some that cannot be read, or a file too large to try. */
export type Hears = 'some' | 'none' | 'unread' | 'large';

/** The most that the page decodes itself, all at once and into memory: in bytes, and in seconds. */
export const MOST = { bytes: 50e6, seconds: 600 } as const;
/** How much is handed to the worker at once, in moments, so that the page does not stall. */
const PART = 480_000;

export interface Sound {
  /** Finds out if there is anything to hear in a file that lasts so many seconds, by the name it is to be known by. */
  open(media: string, file: Blob, lasts: number): Promise<Hears>;
  close(media: string): void;
  /** How loud a file of so many frames is at each of them, as far as is known. The first to ask has it found out. */
  loud(media: string, frames: number): Float32Array | undefined;
  /** The same, and nothing until all of it is known. */
  allLoud(media: string, frames: number): Float32Array | undefined;
  /** The same, once all of it is known, or nothing where the file is closed before that. */
  wholeLoud(media: string, frames: number): Promise<Float32Array | undefined>;
  /** What is said between two times in a file, in seconds: one channel, at 16,000 moments to a second. */
  speech(media: string, from: number, to: number): Promise<Float32Array<ArrayBuffer>>;
  /** Where a file changes that lasts so many seconds, and its beats, if any are clear. It is nothing where it cannot be read. */
  beats(media: string, lasts: number): Promise<{ readonly turns: readonly Turn[]; readonly beats?: Found } | undefined>;
  /** All that is heard of a project, or nothing where that is nothing, or another was asked for since. */
  mix(project: Project): Promise<Stereo | undefined>;
  /** The same as a file is to hold it, if there is any, with the files that could not be read, and whether it can be written here. */
  track(
    project: Project,
    signal: AbortSignal,
    how: Tracked,
  ): Promise<{ readonly track?: SoundTrack; readonly failed: readonly string[]; readonly able: boolean }>;
}

/** `failed` is told of the files whose sound could not be read after all, and `louder` when more is known of how loud one is. */
export function createSound(failed: (media: readonly string[]) => void, louder: () => void): Sound {
  let worker: Worker | undefined;
  let ids = 0;
  const asked = new Map<number, (message: FromSound) => void>();
  const open = new Set<string>();
  const loudness = new Map<string, Float32Array>();
  const known = new Set<string>();
  /** What waits until all of it is known, by file. */
  const waiting = new Map<string, () => void>();

  const working = () => {
    if (worker) return worker;
    worker = new Worker(new URL('./sound.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<FromSound>) => {
      if (data.type === 'loudness') {
        const its = loudness.get(data.media);
        its?.set(data.values, data.at);
        if (its && data.at + data.values.length >= its.length) {
          known.add(data.media);
          waiting.get(data.media)?.();
        }
        louder();
        return;
      }
      asked.get(data.id)?.(data);
      asked.delete(data.id);
    };
    return worker;
  };
  const post = (message: ToSound, transfer: Transferable[] = []) => working().postMessage(message, transfer);
  const ask = (message: ToSound & { id: number }) =>
    new Promise<FromSound>((resolve) => {
      asked.set(message.id, resolve);
      post(message);
    });

  /** By the browser's own means, which take any file it plays but have to have the whole of it at once. */
  const decode = async (media: string, file: Blob): Promise<Hears> => {
    const bytes = await file.arrayBuffer();
    const all = await new OfflineAudioContext(2, 1, MOMENTS).decodeAudioData(bytes).catch(() => undefined);
    if (!all?.length) return 'unread';
    const { length } = all;
    for (let at = 0; at < length && open.has(media); at += PART) {
      const [left, right] = [0, Math.min(1, all.numberOfChannels - 1)].map((channel) => {
        const side = new Float32Array(Math.min(PART, length - at));
        all.copyFromChannel(side, channel, at);
        return side;
      }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
      post({ type: 'whole', media, length, at, left, right }, [left.buffer, right.buffer]);
      await new Promise((resolve) => setTimeout(resolve));
    }
    return 'some';
  };

  const loud = (media: string, frames: number) => {
    const known = loudness.get(media);
    if (known || !open.has(media)) return known;
    loudness.set(media, new Float32Array(frames));
    post({ type: 'loud', media, frames });
    return undefined;
  };

  return {
    async open(media, file, lasts) {
      open.add(media);
      const answer = await ask({ type: 'open', id: ++ids, media, file });
      if (answer.type !== 'opened') return 'unread';
      if (answer.hears !== 'unsure') return answer.hears;
      return file.size > MOST.bytes || lasts > MOST.seconds ? 'large' : decode(media, file);
    },
    close(media) {
      open.delete(media);
      loudness.delete(media);
      known.delete(media);
      waiting.get(media)?.();
      post({ type: 'close', media });
    },
    loud,
    allLoud(media, frames) {
      const its = loud(media, frames);
      return known.has(media) ? its : undefined;
    },
    async wholeLoud(media, frames) {
      loud(media, frames);
      if (open.has(media) && !known.has(media)) await new Promise<void>((done) => waiting.set(media, done));
      waiting.delete(media);
      return known.has(media) ? loudness.get(media) : undefined;
    },
    async speech(media, from, to) {
      const answer = await ask({ type: 'speech', id: ++ids, media, from, to });
      if (answer.type !== 'spoken' || !answer.sound) throw new Error('The sound of a file could not be read.');
      return answer.sound;
    },
    async beats(media, lasts) {
      const answer = await ask({ type: 'beats', id: ++ids, media, lasts });
      if (answer.type !== 'beaten' || !answer.heard) return undefined;
      return { turns: answer.turns ?? [], ...(answer.found ? { beats: answer.found } : {}) };
    },
    async mix(project) {
      const heard = heardIn(project);
      if (!heard.length) return undefined;
      const answer = await ask({ type: 'mix', id: ++ids, frames: lengthOf(project), heard });
      if (answer.type !== 'mixed') return undefined;
      if (answer.failed.length) failed(answer.failed);
      return answer.mix;
    },
    async track(project, signal, { bits, even }) {
      const heard = heardIn(project);
      if (!heard.length) return { failed: [], able: true };
      const id = ++ids;
      signal.addEventListener('abort', () => post({ type: 'stop', id }), { once: true });
      const answer = await ask({ type: 'track', id, frames: lengthOf(project), heard, bits, even });
      if (answer.type !== 'tracked') throw new Error('The sound could not be made.');
      return answer;
    },
  };
}
