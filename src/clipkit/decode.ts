/**
 * The frames of an MP4 or a MOV by the browser's own decoder, one after another and each decoded once. Where the file or
 * what it is written in will not do, there are none, and whoever asked steps through the clip by a player instead.
 *
 * A frame is handed over as the decoder gave it, so that it can go to the graphics card without being read back. The
 * decoder has only so many to give, and one that nobody closes stops it for good, so they are all closed here.
 */
import { readMp4, readOf, type Sample } from './mp4read';

/** How much of the file is read at once, in bytes. */
const AT_ONCE = 1 << 22;
/** How many frames may wait to be decoded, and how many decoded, which a decoder has only so many of to give. */
const QUEUED = 8;
const DECODED = 3;
/** How many frames it is worth decoding only to pass them by, before beginning again from a later one that stands alone. */
const PASSED = 16;

export interface Frames {
  /** How far each is to be turned clockwise to stand upright. The frames are as they are in the file. */
  readonly turn: 0 | 90 | 180 | 270;
  /**
   * What is on show at so many seconds into the clip: the first frame before it begins, and the last after it ends. It is
   * quickest onwards, but may be any time. The frame is lent. It is closed at the next call for another or at `close`,
   * so it is used before then, and never closed by whoever asked. One asked for again is the same frame. Each call waits
   * for the one before it.
   */
  at(seconds: number): Promise<VideoFrame>;
  /** Lets go of everything. What is being waited for is refused. */
  close(): void;
}

/** The file, read in large pieces as it is gone through. */
function reading(file: Blob) {
  const read = readOf(file);
  let [start, piece] = [0, new Uint8Array(0)];
  const sample = async ({ at, size }: Sample) => {
    if (at < start || at + size > start + piece.length)
      [start, piece] = [at, await read(at, at + Math.max(size, AT_ONCE))];
    return piece.subarray(at - start, at - start + size);
  };
  return { read, sample };
}

/** The frames of a file, or nothing where they cannot be had this way. */
export async function decoded(file: Blob): Promise<Frames | undefined> {
  if (typeof VideoDecoder === 'undefined') return undefined;
  const { read, sample } = reading(file);
  const reel = await readMp4(read, file.size);
  if (!reel) return undefined;
  const { codec, description, turn, samples } = reel;
  const config = { codec, description };
  const { supported } = await VideoDecoder.isConfigSupported(config).catch(() => ({ supported: false }));
  if (!supported) return undefined;

  const waiting: VideoFrame[] = [];
  const wrong: { error?: Error } = {};
  let closed = false;
  let ended = false;
  let wake = () => {};
  const decoder = new VideoDecoder({
    output(frame) {
      waiting.push(frame);
      wake();
    },
    error(error) {
      wrong.error = error;
      wake();
    },
  });
  decoder.ondequeue = () => wake();

  let next = -1;
  let held: VideoFrame | undefined;
  const drop = () => {
    held?.close();
    held = undefined;
    for (const frame of waiting.splice(0)) frame.close();
  };
  const check = () => {
    if (closed) throw new Error('The clip was closed.');
    if (wrong.error) throw wrong.error;
  };

  /** Begins again where that is needed for this time, which is before what is held, or far past what was decoded. */
  const seek = (time: number) => {
    const from = Math.max(0, samples.findLastIndex((one) => one.key && one.time <= time)); // prettier-ignore
    const shown = held ?? waiting[0];
    const back = shown !== undefined && time < shown.timestamp && samples.some((one) => one.time < shown.timestamp);
    if (next >= 0 && !back && from - next <= PASSED) return;
    drop();
    if (next >= 0) decoder.reset();
    decoder.configure(config);
    next = from;
    ended = false;
  };

  /** Goes on until the frame after this time is decoded, or there are no more, and keeps the one before it. */
  const reach = async (time: number) => {
    check();
    seek(time);
    for (;;) {
      check();
      const first = waiting[0];
      if (first && first.timestamp <= time) {
        held?.close();
        held = waiting.shift();
      } else if (first || ended) return;
      else if (next < samples.length && decoder.decodeQueueSize < QUEUED && waiting.length < DECODED) {
        const one = samples[next++]!;
        const data = await sample(one);
        check();
        decoder.decode(new EncodedVideoChunk({ type: one.key ? 'key' : 'delta', timestamp: one.time, data }));
        if (next < samples.length) continue;
        decoder.flush().then(
          () => {
            ended = true;
            wake();
          },
          // Said to `error` already, begun again, or closed.
          () => {},
        );
      } else await new Promise<void>((resolve) => (wake = resolve));
    }
  };

  let before: Promise<unknown> = Promise.resolve();
  return {
    turn,
    at(seconds) {
      const asked = before.then(async () => {
        await reach(seconds * 1e6);
        const frame = held ?? waiting[0];
        if (!frame) throw new Error('The clip has no frames.');
        return frame;
      });
      before = asked.catch(() => {});
      return asked;
    },
    close() {
      closed = true;
      drop();
      if (decoder.state !== 'closed') decoder.close();
      wake();
    },
  };
}
