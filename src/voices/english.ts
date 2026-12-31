/**
 * What all the voices share: English as the sounds it is said with, by a list of how words are said that guesses those it does
 * not have, and what a voice is asked for, a sentence at a time. All of it runs here, and asks nothing of anyone.
 */
import { bytesOf } from './bytes';
import type { Engine } from './engine';
import { lettered } from './lettered';
import { setEspeak } from './mesm/frontend/espeak_chain.mjs';
import { g2p, useFullLexicon } from './mesm/frontend/misaki_lite.mjs';
import { parsePlx3 } from './mesm/frontend/plx3.mjs';
import guessWasm from './mesm/frontend/plx3_nn.wasm?bytes';
import tokens from './mesm/frontend/tokenizer.json';
import { loadTokenizer, tokenize } from './mesm/frontend/tokenizer.mjs';
import lexicon from './mesm/frontend/us_neon.plx3?bytes';
import type { Heard, Reader } from './openers';

const soundsOf = (text: string) => lettered(text, g2p);
const NONE = { get: () => undefined, has: () => false, raw: () => undefined };

/** Pieces that the model has room for, cut between words where there are any. */
export function piecesOf(phonemes: string, most: number): string[] {
  const all: string[] = [];
  let left = phonemes;
  while (left.length > most) {
    const space = left.lastIndexOf(' ', most);
    const at = space > 0 ? space : most;
    all.push(left.slice(0, at));
    left = left.slice(at).trimStart();
  }
  return left ? [...all, left] : all;
}

/** How long each word of what was asked for is, as it is said: words, by the spaces and the dashes between them. */
const SOUNDED = /[\p{L}ˈˌ]/u;
const BETWEEN = /[\s—…]/;
const spokenIn = (phonemes: string) => phonemes.split(BETWEEN).filter((one) => SOUNDED.test(one)).length;
/** From which moment up to which each word is said, by how long each of its sounds is, `at` being where they begin. */
function wordsFrom(
  phonemes: string,
  lasts: Int32Array,
  step: number,
  at: number,
): { from: number; to: number }[] | undefined {
  // Those that the model has no sound for are left out of what it is asked for.
  const kept = [...phonemes].filter((one) => tokenize(one).length > 2);
  if (kept.length !== lasts.length - 2) return undefined;
  const words: { from: number; to: number }[] = [];
  let [so, on] = [at + lasts[0]! * step, false];
  kept.forEach((one, i) => {
    const from = so;
    so += lasts[i + 1]! * step;
    if (BETWEEN.test(one)) on = false;
    else if (SOUNDED.test(one)) {
      if (!on) words.push({ from, to: so });
      else words.at(-1)!.to = so;
      on = true;
    }
  });
  return words;
}
/** A sentence as it is written, with when each word is said. One such as `$4,000` is said as several. */
async function written(
  sentence: string,
  said: readonly { from: number; to: number }[],
): Promise<readonly Heard[] | undefined> {
  // prettier-ignore
  const words: Heard[] = [];
  let so = 0;
  for (const says of sentence.match(/\S+/g) ?? []) {
    const many = spokenIn(await soundsOf(says));
    const [first, last] = [said[so], said[so + many - 1]];
    if (many && first && last) words.push({ says, from: first.from, to: last.to });
    so += many;
  }
  // Where the two do not come to as many, it is not known which is which.
  return so === said.length ? words : undefined;
}

/** The list is large, and is read once for however many voices are opened. */
let words: Promise<void> | undefined;
async function openWords(): Promise<void> {
  const [guess, list] = await Promise.all([guessWasm, lexicon].map(bytesOf));
  // It has a way out to eSpeak NG for words it does not know, which is not here, and which it does not need.
  setEspeak(() => Promise.resolve({ phonemize: (text) => Promise.resolve(text) }));
  await loadTokenizer(tokens);
  useFullLexicon(parsePlx3(list!, { wasmBytes: await WebAssembly.compile(guess!) }), NONE);
}

/** A voice, of an engine that is opened meanwhile, that is to be so many times as loud. */
export async function readerOf(opening: Promise<Engine>, gain: number): Promise<Reader> {
  const [engine] = await Promise.all([
    opening,
    (words ??= openWords().catch((error: unknown) => {
      // It is read afresh the next time.
      words = undefined;
      throw error;
    })),
  ]);
  return {
    rate: 24_000,
    gain,
    async read(sentence, speed = 1) {
      const pieces = piecesOf(await soundsOf(sentence), engine.most - 12);
      const said = pieces.map((one) => engine.speak(tokenize(one), speed));
      const whole = new Float32Array(said.reduce((sum, { sound }) => sum + sound.length, 0));
      let at = 0;
      const times = said.map(({ sound, lasts }, i) => {
        whole.set(sound, at);
        at += sound.length;
        return lasts && wordsFrom(pieces[i]!, lasts, engine.step, at - sound.length);
      });
      const all = times.flatMap((one) => one ?? []);
      const words = times.every(Boolean) ? await written(sentence, all) : undefined;
      return { sound: whole, ...(words ? { words } : {}) };
    },
  };
}
