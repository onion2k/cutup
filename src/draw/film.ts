/** The frames of a video one after another through the browser's encoder, and the file that they and the sound make. */
import { writeMp4, type Sample, type SoundTrack } from '../clipkit/mp4';
import { RATE } from '../core/project';
import type { Size } from './passes';

/** In bits to a second: half as much again as is asked for by those who show videos of this size to others. */
const BITS = 12e6;
/** How many frames apart a player can start from. */
const STARTS = 60;
/** How many frames may wait for the encoder, each of which is some megabytes on the graphics card. */
const WAITING = 4;
/** H.264 at its best first, and then as it is had on less. */
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];

export interface Film {
  /** Takes what is on the canvas just now as the next frame, and waits until there is room for another. */
  add(canvas: OffscreenCanvas): Promise<void>;
  finish(sound: SoundTrack | undefined): Promise<Blob>;
}

async function codecFor(size: Size): Promise<VideoEncoderConfig | undefined> {
  if (typeof VideoEncoder === 'undefined') return undefined;
  for (const codec of CODECS) {
    const config = { codec, ...size, bitrate: BITS, framerate: RATE, avc: { format: 'avc' as const } };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (supported) return config;
  }
  return undefined;
}

/** Nothing where this browser has nothing to make a video of this size with. */
export async function createFilm({ width, height }: Size): Promise<Film | undefined> {
  const config = await codecFor({ width, height });
  if (!config) return undefined;
  const samples: Sample[] = [];
  let description: Uint8Array | undefined;
  let [count, last] = [0, -1];
  const wrong: { error?: Error } = {};
  let wake = () => {};
  const encoder = new VideoEncoder({
    output(chunk, extra) {
      // The file says nothing of frames that are shown in another order than they are stored in.
      if (chunk.timestamp <= last) wrong.error ??= new Error('The frames of the video came out of order.');
      last = chunk.timestamp;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === 'key' });
      const given = extra?.decoderConfig?.description;
      if (given) description = ArrayBuffer.isView(given) ? new Uint8Array(given.buffer, given.byteOffset, given.byteLength).slice() : new Uint8Array(given).slice(); // prettier-ignore
    },
    error(error) {
      wrong.error ??= error;
      wake();
    },
  });
  encoder.ondequeue = () => wake();
  encoder.configure(config);
  const check = () => {
    if (wrong.error) throw wrong.error;
  };

  return {
    async add(canvas) {
      check();
      const time = (frame: number) => Math.round((frame * 1e6) / RATE);
      const frame = new VideoFrame(canvas, { timestamp: time(count), duration: time(count + 1) - time(count) });
      encoder.encode(frame, { keyFrame: count % STARTS === 0 });
      frame.close();
      count++;
      while (encoder.encodeQueueSize > WAITING && !wrong.error) await new Promise<void>((resolve) => (wake = resolve));
      check();
    },
    async finish(sound) {
      await encoder.flush().catch((error: unknown) => {
        throw wrong.error ?? error;
      });
      check();
      encoder.close();
      if (!description || samples.length !== count) throw new Error('The encoder left some of the video out.');
      return new Blob([writeMp4({ width, height, rate: RATE, samples, description, sound })], { type: 'video/mp4' });
    },
  };
}
