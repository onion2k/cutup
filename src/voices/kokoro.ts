/**
 * Kokoro, by hexgrad: a model of 82 million numbers that says many voices, of which this has the British that were chosen. It
 * was taught with the sounds of British dictionaries, and says how long each of them lasts. What runs it is ONNX Runtime, by
 * Microsoft, as the model is given out for that.
 */
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?bytes';
import { parts, size } from 'virtual:model/kokoro';
import { bytesOf, gathered } from './bytes';
import type { Engine } from './engine';
import { readerOf, received } from './english';
import type { Reader } from './openers';
import { atSpeed } from './stretch';

/** How many sounds it can be asked for at once, with the one that begins and the one that ends. */
const MOST = 512;
/** How many moments of sound each step has that it counts how long they last by. */
const STEP = 600;
/** How many numbers say how a voice sounds, for each number of sounds that it can be asked for. */
const STYLE = 256;

async function load(progress: (part: number) => void): Promise<InferenceSession> {
  // The page may not have what more than one thread needs.
  env.wasm.numThreads = 1;
  env.wasm.wasmBinary = await bytesOf(wasm);
  const model = new Uint8Array(size);
  await gathered({ parts, size }, (part, at) => model.set(part, at), progress);
  return InferenceSession.create(model, { executionProviders: ['wasm'] });
}
/** One for all the voices, as it is most of what there is to fetch and to hold. */
let loaded: Promise<InferenceSession> | undefined;

async function openEngine(
  voice: Promise<{ readonly default: string }>,
  progress: (part: number) => void,
): Promise<Engine> {
  loaded ??= load(progress);
  let model: InferenceSession;
  try {
    model = await loaded;
  } catch (error) {
    loaded = undefined;
    throw error;
  }
  const styles = new Float32Array((await bytesOf((await voice).default)).buffer);
  return {
    most: MOST,
    step: STEP,
    async speak(ids, speed) {
      if (ids.length > MOST) throw new Error('That is too much to say at once.');
      // How it sounds goes by how much it is to say, but for the two that are not said.
      const at = Math.min(ids.length - 2, styles.length / STYLE - 1) * STYLE;
      const { waveform, durations } = await model.run({
        input_ids: new Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
        style: new Tensor('float32', styles.slice(at, at + STYLE), [1, STYLE]),
        speed: new Tensor('float32', [speed], [1]),
      });
      const sound = new Float32Array(waveform!.data as Float32Array);
      // It gives them before they are made whole, and each that is said at all lasts one at least.
      const lasts = Int32Array.from(durations!.data as Float32Array, (one) => Math.max(1, Math.round(one)));
      const known = lasts.reduce((sum, one) => sum + one, 0) * STEP === sound.length;
      return { sound, ...(known ? { lasts } : {}) };
    },
  };
}

export async function open(
  voice: Promise<{ readonly default: string }>,
  gain: number,
  progress: (part: number) => void = () => {},
): Promise<Reader> {
  const reader = await readerOf(openEngine(voice, progress), gain, received);
  return {
    ...reader,
    // It can speak faster by itself, and then swallows a short word that it begins with.
    read: async (sentence, speed = 1) => atSpeed(await reader.read(sentence), speed, reader.rate),
  };
}
