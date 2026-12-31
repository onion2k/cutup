/**
 * What hears words in sound: Whisper's base.en, by OpenAI, as whisper.cpp runs it. All of it is done here, in one thread, and
 * nothing is asked of anyone. Only the worker asks for this, or the build would have all of it twice.
 */
import { parts, size } from 'virtual:ears-model';
import { bytesOf } from '../voices/bytes';
import create, { type Whisper } from './whisper/whisper.mjs';
import engine from './whisper/whisper.wasm?bytes';
import { believed, joined, placed, RATE, type Token, unlooped, type Word } from './words';

export type { Word };
export interface Ears {
  /** The words in one stretch of up to 30 s, of one channel at 16,000 moments to a second. The same sound gives the same words. */
  hear(sound: Float32Array): Promise<Word[]>;
}

/** How many parts of the model are on their way at once. */
const LANES = 3;
/** How many paths are gone down at once where one alone ended in a loop, which takes a fifth longer. */
const BEAMS = 5;
/** Nothing in it is as loud as this: there is nothing to hear, and no need to ask. */
const SILENCE = 0.0005;
/** The model has little idea of what is shorter, in seconds, so it is given silence after it. */
const SHORTEST = 1.2;

/** Puts every part of the model where it belongs, and lets go of each as the next comes. */
async function fetched(into: (part: Uint8Array, at: number) => void, progress: (part: number) => void): Promise<void> {
  const left = [...parts];
  let got = 0;
  progress(0);
  const lane = async () => {
    for (let part = left.shift(); part; part = left.shift()) {
      const letters = atob((await part.get()).default);
      const bytes = new Uint8Array(letters.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = letters.charCodeAt(i);
      into(bytes, part.at);
      got += bytes.length;
      progress(got / size);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  if (got !== size) throw new Error(`The model is ${got} bytes, and ought to be ${size}.`);
}

function tokensOf(whisper: Whisper, sound: Float32Array, beams: number): Token[] {
  const at = whisper._malloc(sound.byteLength);
  whisper.HEAPU8.set(new Uint8Array(sound.buffer, sound.byteOffset, sound.byteLength), at);
  const count = whisper._ears_hear(at, sound.length, beams);
  whisper._free(at);
  if (count < 0) throw new Error('The sound could not be heard through.');
  // As `Token` in `shim.cpp` has it.
  const [memory, first] = [whisper.HEAPU8, whisper._ears_tokens()];
  const view = new DataView(memory.buffer);
  return Array.from({ length: count }, (_, i) => {
    const its = first + i * 20;
    const text = view.getUint32(its + 16, true);
    return {
      segment: view.getInt32(its, true),
      silent: view.getFloat32(its + 4, true),
      sure: view.getFloat32(its + 8, true),
      ends: view.getInt32(its + 12, true) / 100,
      letters: memory.slice(text, memory.indexOf(0, text)),
    };
  });
}

/** Brings the model, and says how much of it there is, from 0 to 1. */
export async function open(progress: (part: number) => void): Promise<Ears> {
  const whisper = await create({ wasmBinary: await bytesOf(engine) });
  const model = whisper._malloc(size);
  await fetched((part, at) => whisper.HEAPU8.set(part, model + at), progress);
  if (!whisper._ears_open(model, size)) throw new Error('The model could not be opened.');
  whisper._free(model);
  return {
    // eslint-disable-next-line @typescript-eslint/require-await -- Whoever asks need not know that it holds up its thread.
    async hear(sound) {
      if (sound.every((one) => Math.abs(one) < SILENCE)) return [];
      const long = new Float32Array(Math.max(sound.length, SHORTEST * RATE));
      long.set(sound);
      const heard = (beams: number) => unlooped(joined(believed(tokensOf(whisper, long, beams))));
      const once = heard(1);
      return placed((once.looped ? heard(BEAMS) : once).words, sound);
    },
  };
}
