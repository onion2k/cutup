/**
 * Heart, an American woman, by version 5.9 of mesm-tts. It is made of a list of how words are said, which guesses those it
 * does not have, and a small model that says them. Both run here, and neither asks anything of anyone.
 */
import { bytesOf } from './bytes';
import { openEngine, STEP } from './engine';
import engineWasm from './mesm/engine/pdn_v5.wasm?bytes';
import { setEspeak } from './mesm/frontend/espeak_chain.mjs';
import { g2p, useFullLexicon } from './mesm/frontend/misaki_lite.mjs';
import { parsePlx3 } from './mesm/frontend/plx3.mjs';
import guessWasm from './mesm/frontend/plx3_nn.wasm?bytes';
import tokens from './mesm/frontend/tokenizer.json';
import { loadTokenizer, tokenize } from './mesm/frontend/tokenizer.mjs';
import lexicon from './mesm/frontend/us_neon.plx3?bytes';
import model from './mesm/models/v59_hq.pdn5?bytes';
import { lettered } from './lettered';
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
function wordsFrom(phonemes: string, lasts: Int32Array, at: number): { from: number; to: number }[] | undefined {
  // Those that the model has no sound for are left out of what it is asked for.
  const kept = [...phonemes].filter((one) => tokenize(one).length > 2);
  if (kept.length !== lasts.length - 2) return undefined;
  const words: { from: number; to: number }[] = [];
  let [so, on] = [at + lasts[0]! * STEP, false];
  kept.forEach((one, i) => {
    const from = so;
    so += lasts[i + 1]! * STEP;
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

export async function open(): Promise<Reader> {
  const [wasm, guess, words, voice] = await Promise.all([engineWasm, guessWasm, lexicon, model].map(bytesOf));
  // It has a way out to eSpeak NG for words it does not know, which is not here, and which it does not need.
  setEspeak(() => Promise.resolve({ phonemize: (text) => Promise.resolve(text) }));
  await loadTokenizer(tokens);
  useFullLexicon(parsePlx3(words!, { wasmBytes: await WebAssembly.compile(guess!) }), NONE);
  // Not the faster engine there is, whose sound is not quite the same on every machine.
  const engine = await openEngine(voice!, wasm!);
  return {
    rate: 24_000,
    // It speaks at -25 LUFS, and never at more than half of what there is room for.
    gain: 1.8,
    async read(sentence) {
      const pieces = piecesOf(await soundsOf(sentence), engine.most - 12);
      const said = pieces.map((one) => engine.speak(tokenize(one)));
      const whole = new Float32Array(said.reduce((sum, { sound }) => sum + sound.length, 0));
      let at = 0;
      const times = said.map(({ sound, lasts }, i) => {
        whole.set(sound, at);
        at += sound.length;
        return lasts && wordsFrom(pieces[i]!, lasts, at - sound.length);
      });
      const all = times.flatMap((one) => one ?? []);
      const words = times.every(Boolean) ? await written(sentence, all) : undefined;
      return { sound: whole, ...(words ? { words } : {}) };
    },
  };
}
