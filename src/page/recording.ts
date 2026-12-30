/** The microphone: what is said into it, from when it is on until it is stopped, as sound of one channel. */
import { MOMENTS } from '../core/mix';

/** Why nothing could be recorded, said in words for whoever tried. */
export class Unheard extends Error {}

export interface Take {
  /** Ends it, and what there is of it is `done`. */
  stop(): void;
  /** Ends it, and there is none. */
  cancel(): void;
  /** At 48,000 moments to a second, or nothing where it was called off. */
  readonly done: Promise<Float32Array<ArrayBuffer> | undefined>;
}

const WHY: Record<string, string> = {
  NotAllowedError: 'The browser was not allowed to use the microphone. Allow it for this page, and try again.',
  NotFoundError: 'There is no microphone to record with.',
  NotReadableError: 'The microphone could not be used. Something else may have it.',
};

/** Begins once it is allowed, and ends by itself after so many seconds, or as the microphone is unplugged. */
export async function record(most: number): Promise<Take> {
  // Not there at all on a page that did not come safely.
  if (!('mediaDevices' in navigator) || typeof MediaRecorder === 'undefined') throw new Unheard('This browser cannot record here.'); // prettier-ignore
  const stream = await navigator.mediaDevices
    .getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true },
    })
    .catch((error: unknown) => {
      throw new Unheard(WHY[(error as Error).name] ?? 'The microphone could not be used.');
    });
  const letGo = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const recorder = new MediaRecorder(stream);
    const pieces: Blob[] = [];
    let called = false;
    recorder.ondataavailable = ({ data }) => pieces.push(data);
    const ended = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    const stop = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    recorder.start();
    const timer = setTimeout(stop, most * 1000);
    const heard = async () => {
      await ended;
      clearTimeout(timer);
      letGo();
      if (called) return undefined;
      const bytes = await new Blob(pieces).arrayBuffer();
      const all = await new OfflineAudioContext(1, 1, MOMENTS).decodeAudioData(bytes).catch(() => undefined);
      if (!all?.length) throw new Unheard('Nothing was recorded.');
      return all.getChannelData(0);
    };
    return {
      stop,
      cancel() {
        called = true;
        stop();
      },
      done: heard(),
    };
  } catch (error) {
    letGo();
    throw error;
  }
}
