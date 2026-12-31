/**
 * The full voices: Phonon, by Gradium, the large model that the small voices of `phonon.ts` were taught by. It takes in words
 * as they are written, and makes the sound a little at a time, each going by the last. It does not say when each word is
 * said, which is found out by a small voice that says the same, and it has no say in how fast it speaks, so that is done to
 * its sound afterwards.
 */
import init, { Model } from 'phonon-tts/raw';
import wasm from 'phonon-tts/wasm/phonon_tts_simd_bg.wasm?bytes';
import { parts, size } from 'virtual:model/full';
import config from 'virtual:voice/full-config';
import letters from 'virtual:voice/full-letters';
import { wordsBeside } from './align';
import { bytesOf, gathered } from './bytes';
import type { Reader } from './openers';
import { stretched } from './stretch';

/** How much is left to chance, as its makers have it, and where chance begins, so that it says the same each time. */
const [CHANCE, SEED] = [0.3, 4242n];

async function load(progress: (part: number) => void): Promise<Model> {
  await init({ module_or_path: await bytesOf(wasm) });
  const model = new Uint8Array(size);
  await gathered({ parts, size }, (part, at) => model.set(part, at), progress);
  return Model.load(model, await bytesOf(letters), await bytesOf(config), 'q8', 'en', undefined, undefined, 'cpu');
}
/** One for all the voices, as it is most of what there is to fetch and to hold. */
let loaded: Promise<Model> | undefined;

/** `like` is a small voice that sounds as near to it as there is, by which its words are timed. */
export async function open(
  voice: Promise<{ readonly default: string }>,
  like: Promise<Reader>,
  gain: number,
  progress: (part: number) => void = () => {},
): Promise<Reader> {
  loaded ??= load(progress);
  let model: Model;
  try {
    model = await loaded;
  } catch (error) {
    loaded = undefined;
    throw error;
  }
  const small = await like;
  const which = model.add_voice(await bytesOf((await voice).default));
  await model.flush();
  const rate = model.sample_rate();
  return {
    rate,
    gain,
    async read(sentence, speed = 1) {
      const all: Float32Array[] = [];
      // With nothing to say it would say something.
      if (/[\p{L}\p{N}]/u.test(sentence)) {
        model.start_generation(which, sentence, CHANCE, SEED);
        try {
          while (model.next_chunk() !== undefined)
            for (let some; (some = (await model.generation_step()) as Float32Array | undefined);) all.push(some);
        } finally {
          model.stop_generation();
        }
      }
      const sound = new Float32Array(all.reduce((sum, { length }) => sum + length, 0));
      let at = 0;
      for (const some of all) {
        sound.set(some, at);
        at += some.length;
      }
      if (!at) return { sound };
      const words = wordsBeside(await small.read(sentence), sound, rate);
      const later = (when: number) => Math.round(when / speed);
      return {
        sound: stretched(sound, speed, rate),
        ...(words.length ? { words: words.map((one) => ({ ...one, from: later(one.from), to: later(one.to) })) } : {}),
      };
    },
  };
}
