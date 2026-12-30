/** Reads the sound of files and mixes that of a project, so that nothing else waits for it. */
import { decodedSound, reelOf } from 'clipkit/sound';
import type { SoundReel } from 'clipkit/mp4read';
import type { Heard } from '../core/at';
import { mixing, MOMENTS, type Sound, type Stereo } from '../core/mix';
import { RATE } from '../core/project';
import { spansOf, type Span } from './spans';

export type ToSound =
  | { readonly type: 'open'; readonly id: number; readonly media: string; readonly file: Blob }
  /** Part of what the page decoded itself, to be put where it goes in the whole. */
  | {
      readonly type: 'whole';
      readonly media: string;
      readonly length: number;
      readonly at: number;
      readonly left: Float32Array<ArrayBuffer>;
      readonly right: Float32Array<ArrayBuffer>;
    }
  | { readonly type: 'close'; readonly media: string }
  /** How loud a file is all through, said piece by piece. */
  | { readonly type: 'loud'; readonly media: string; readonly frames: number }
  /** Only the newest is gone on with. */
  | { readonly type: 'mix'; readonly id: number; readonly frames: number; readonly heard: readonly Heard[] };
export type FromSound =
  | { readonly type: 'opened'; readonly id: number; readonly hears: 'some' | 'none' | 'unsure' }
  /** At each of its frames from `at`, from 0 to 1. */
  | {
      readonly type: 'loudness';
      readonly media: string;
      readonly at: number;
      readonly values: Float32Array<ArrayBuffer>;
    }
  /** Nothing where there is nothing to hear or another took its place, and the files that could not be read after all. */
  | { readonly type: 'mixed'; readonly id: number; readonly mix?: Stereo; readonly failed: readonly string[] };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToSound>) => void;
  postMessage(message: FromSound, transfer?: Transferable[]): void;
};
const files = new Map<string, { readonly file: Blob; readonly reel: SoundReel | undefined; whole?: Sound }>();
/** What has been decoded of them, of which only what the newest mix went by is kept. */
let decoded: { readonly span: Span; readonly sound: Sound }[] = [];
let newest = 0;

/** Lets what came meanwhile be heard of. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

async function soundFor(span: Span): Promise<Sound | undefined> {
  const its = files.get(span.media);
  if (!its?.reel) return its?.whole;
  const had = decoded.find((one) => one.span.media === span.media && one.span.from <= span.from && one.span.to >= span.to); // prettier-ignore
  return had?.sound ?? decodedSound(its.file, its.reel, span.from, span.to);
}

async function mix(id: number, frames: number, all: readonly Heard[]): Promise<void> {
  newest = id;
  const { spans, heard } = spansOf(all);
  const sounds = new Map<string, Sound>();
  const kept: typeof decoded = [];
  const failed: string[] = [];
  for (const [i, span] of spans.entries()) {
    try {
      const sound = await soundFor(span);
      if (sound) {
        sounds.set(String(i), sound);
        kept.push({ span, sound });
      }
    } catch (error) {
      console.warn(error);
      failed.push(span.media);
    }
    if (newest !== id) break;
  }
  if (newest === id) decoded = kept;
  const work = sounds.size ? mixing(frames, heard, sounds) : undefined;
  while (work && newest === id) {
    const { done, value } = work.next();
    if (done) {
      scope.postMessage({ type: 'mixed', id, mix: value, failed }, [value.left.buffer, value.right.buffer]);
      return;
    }
    await pause();
  }
  scope.postMessage({ type: 'mixed', id, failed });
}

/** How much of a file is gone through at once to find how loud it is, in frames. */
const PIECE = 20 * RATE;
async function loud(media: string, frames: number): Promise<void> {
  const each = MOMENTS / RATE;
  for (let at = 0; at < frames && files.has(media); at += PIECE) {
    const its = files.get(media)!;
    const sound = its.reel ? await decodedSound(its.file, its.reel, at / RATE, (at + PIECE) / RATE) : its.whole;
    if (!sound) return;
    const values = Float32Array.from({ length: Math.min(PIECE, frames - at) }, (_, i) => {
      let most = 0;
      const start = (at + i) * each - sound.from;
      // One in four is enough to see by.
      for (let k = Math.max(0, start); k < start + each; k += 4)
        most = Math.max(most, Math.abs(sound.left[k] ?? 0), Math.abs(sound.right[k] ?? 0));
      return Math.min(1, most);
    });
    scope.postMessage({ type: 'loudness', media, at, values }, [values.buffer]);
    await pause();
  }
}

async function handle(message: ToSound): Promise<void> {
  switch (message.type) {
    case 'open': {
      const { id, media, file } = message;
      const reel = await reelOf(file).catch(() => undefined);
      files.set(media, { file, reel: reel === 'none' ? undefined : reel });
      scope.postMessage({ type: 'opened', id, hears: reel === 'none' ? 'none' : reel ? 'some' : 'unsure' });
      return;
    }
    case 'whole': {
      const { media, length, at, left, right } = message;
      const its = files.get(media);
      if (!its) return;
      its.whole ??= { left: new Float32Array(length), right: new Float32Array(length), from: 0, ends: length };
      its.whole.left.set(left, at);
      its.whole.right.set(right, at);
      return;
    }
    case 'close':
      files.delete(message.media);
      return;
    case 'loud':
      await loud(message.media, message.frames);
      return;
    case 'mix':
      await mix(message.id, message.frames, message.heard);
  }
}

scope.onmessage = ({ data }) => {
  handle(data).catch((error: unknown) => {
    console.error(error);
    if (data.type === 'open') scope.postMessage({ type: 'opened', id: data.id, hears: 'none' });
    if (data.type === 'mix') scope.postMessage({ type: 'mixed', id: data.id, failed: [] });
  });
};
