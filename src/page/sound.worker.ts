/** Reads the sound of files and mixes that of a project, so that nothing else waits for it. */
import type { SoundTrack } from '../clipkit/mp4';
import { canEncode, decodedSound, reelOf, soundTrack } from '../clipkit/sound';
import type { SoundReel } from '../clipkit/mp4read';
import type { Heard } from '../core/at';
import { AROUND, beatsOf, joined, onsetsOf, STEPS, type Found, type Onsets } from '../core/beats';
import { turnsOf, type Turn } from '../core/turns';
import { evening } from '../core/loudness';
import { mixing, MOMENTS, type Sound, type Stereo } from '../core/mix';
import { asSpeech } from '../clipkit/stereo';
import { RATE } from '../core/project';
import { spansOf, type Span } from './spans';

/** With how many bits to a second sound is written, and whether it is made as loud as that of every other video first. */
export interface Tracked {
  readonly bits: number;
  readonly even: boolean;
}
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
  /** What is said between two times in a file, in seconds, as whatever hears words wants it. */
  | {
      readonly type: 'speech';
      readonly id: number;
      readonly media: string;
      readonly from: number;
      readonly to: number;
    }
  /** Where the beats of a file are that lasts so many seconds, and where it changes. */
  | { readonly type: 'beats'; readonly id: number; readonly media: string; readonly lasts: number }
  /** Only the newest is gone on with. */
  | { readonly type: 'mix'; readonly id: number; readonly frames: number; readonly heard: readonly Heard[] }
  /** The same as its file is to hold it, which nothing but a `stop` by its id calls off. */
  | ({
      readonly type: 'track';
      readonly id: number;
      readonly frames: number;
      readonly heard: readonly Heard[];
    } & Tracked)
  | { readonly type: 'stop'; readonly id: number };
export type FromSound =
  | { readonly type: 'opened'; readonly id: number; readonly hears: 'some' | 'none' | 'unsure' }
  /** At each of its frames from `at`, from 0 to 1. */
  | {
      readonly type: 'loudness';
      readonly media: string;
      readonly at: number;
      readonly values: Float32Array<ArrayBuffer>;
    }
  /** Nothing where it could not be read. */
  | { readonly type: 'spoken'; readonly id: number; readonly sound?: Float32Array<ArrayBuffer> }
  /** Whether it could be listened to, and nothing found where no beats are clear. */
  | {
      readonly type: 'beaten';
      readonly id: number;
      readonly heard: boolean;
      readonly found?: Found;
      readonly turns?: readonly Turn[];
    }
  /** Nothing where there is nothing to hear or another took its place, and the files that could not be read after all. */
  | { readonly type: 'mixed'; readonly id: number; readonly mix?: Stereo; readonly failed: readonly string[] }
  | {
      readonly type: 'tracked';
      readonly id: number;
      readonly track?: SoundTrack;
      readonly failed: readonly string[];
      /** Whether this browser can write sound at all. */
      readonly able: boolean;
    }
  | { readonly type: 'untracked'; readonly id: number };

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

/** All that is heard as one piece, or none where there is nothing or it is `stale`, and the files that could not be read. */
async function made(frames: number, all: readonly Heard[], stale: () => boolean) {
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
    if (stale()) break;
  }
  const work = sounds.size ? mixing(frames, heard, sounds) : undefined;
  while (work && !stale()) {
    const { done, value } = work.next();
    if (done) return { mix: value, failed, kept };
    await pause();
  }
  return { failed, kept };
}
async function mix(id: number, frames: number, all: readonly Heard[]): Promise<void> {
  newest = id;
  const { mix, failed, kept } = await made(frames, all, () => newest !== id);
  if (newest === id) decoded = kept;
  if (mix) scope.postMessage({ type: 'mixed', id, mix, failed }, [mix.left.buffer, mix.right.buffer]);
  else scope.postMessage({ type: 'mixed', id, failed });
}

const stopped = new Set<number>();
async function track(id: number, frames: number, all: readonly Heard[], { bits, even }: Tracked): Promise<void> {
  const stale = () => stopped.has(id);
  const able = await canEncode();
  const { mix, failed } = able ? await made(frames, all, stale) : { failed: [] };
  const work = mix && even ? evening(mix) : undefined;
  while (work && !stale() && !work.next().done) await pause();
  const track = mix && (await soundTrack(mix, stale, bits));
  if (track) scope.postMessage({ type: 'tracked', id, track, failed, able }, [track.samples[0]!.buffer]);
  else scope.postMessage({ type: 'tracked', id, failed, able });
  stopped.delete(id);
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

async function speech(id: number, media: string, from: number, to: number): Promise<void> {
  const its = files.get(media);
  const sound = its?.reel ? await decodedSound(its.file, its.reel, from, to) : its?.whole;
  const said = sound && asSpeech(sound, from, to);
  scope.postMessage({ type: 'spoken', id, ...(said ? { sound: said } : {}) }, said ? [said.buffer] : []);
}

/** How much of a file is listened to at once for its beats, in seconds, and how much of one at most: as many as can be kept. */
const STRETCH = 10;
const LISTENS = 30 * 60;
async function beats(id: number, media: string, lasts: number): Promise<void> {
  const parts: Onsets[] = [];
  const ends = Math.min(lasts, LISTENS);
  for (let from = 0; from < ends; from += STRETCH) {
    const its = files.get(media);
    const to = Math.min(ends, from + STRETCH);
    const sound = its?.reel
      ? await decodedSound(its.file, its.reel, Math.max(0, from - AROUND), to + AROUND)
      : its?.whole;
    if (!sound) return scope.postMessage({ type: 'beaten', id, heard: false });
    parts.push(onsetsOf(asSpeech(sound, from - AROUND, to + AROUND), Math.floor((to - from) * STEPS)));
    await pause();
  }
  const all = joined(parts);
  const found = beatsOf(all);
  await pause();
  scope.postMessage({ type: 'beaten', id, heard: true, ...(found ? { found } : {}), turns: turnsOf(all, found) });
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
    case 'speech':
      await speech(message.id, message.media, message.from, message.to);
      return;
    case 'beats':
      await beats(message.id, message.media, message.lasts);
      return;
    case 'mix':
      await mix(message.id, message.frames, message.heard);
      return;
    case 'track':
      await track(message.id, message.frames, message.heard, message);
      return;
    case 'stop':
      stopped.add(message.id);
  }
}

scope.onmessage = ({ data }) => {
  handle(data).catch((error: unknown) => {
    console.error(error);
    if (data.type === 'open') scope.postMessage({ type: 'opened', id: data.id, hears: 'none' });
    if (data.type === 'speech') scope.postMessage({ type: 'spoken', id: data.id });
    if (data.type === 'beats') scope.postMessage({ type: 'beaten', id: data.id, heard: false });
    if (data.type === 'mix') scope.postMessage({ type: 'mixed', id: data.id, failed: [] });
    // Said as a refusal, as a file without the sound it ought to have is not to pass for a whole one.
    if (data.type === 'track') scope.postMessage({ type: 'untracked', id: data.id });
  });
};
