/**
 * Heart, an American woman, by version 5.9 of mesm-tts. It is made of a list of how words are said, which guesses those it
 * does not have, and a small model that says them. Both run here, and neither asks anything of anyone.
 */
import { bytesOf } from './bytes';
import { createV5Engine } from './mesm/engine/pdn_v5.mjs';
import engineWasm from './mesm/engine/pdn_v5.wasm?bytes';
import { setEspeak } from './mesm/frontend/espeak_chain.mjs';
import { g2p, useFullLexicon } from './mesm/frontend/misaki_lite.mjs';
import { parsePlx3 } from './mesm/frontend/plx3.mjs';
import guessWasm from './mesm/frontend/plx3_nn.wasm?bytes';
import tokens from './mesm/frontend/tokenizer.json';
import { loadTokenizer, tokenize } from './mesm/frontend/tokenizer.mjs';
import lexicon from './mesm/frontend/us_neon.plx3?bytes';
import model from './mesm/models/v59_hq.pdn5?bytes';
import type { Reader } from './openers';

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

export async function open(): Promise<Reader> {
  const [wasm, guess, words, voice] = await Promise.all([engineWasm, guessWasm, lexicon, model].map(bytesOf));
  // It has a way out to eSpeak NG for words it does not know, which is not here, and which it does not need.
  setEspeak(() => Promise.resolve({ phonemize: (text) => Promise.resolve(text) }));
  await loadTokenizer(tokens);
  useFullLexicon(parsePlx3(words!, { wasmBytes: await WebAssembly.compile(guess!) }), NONE);
  // Not the faster engine there is, whose sound is not quite the same on every machine.
  const engine = await createV5Engine(voice!, { relaxed: false, wasm: wasm! });
  return {
    rate: 24_000,
    // It speaks at -25 LUFS, and never at more than half of what there is room for.
    gain: 1.8,
    async read(sentence) {
      const said = piecesOf(await g2p(sentence), engine.maxIds - 12).map((one) => engine.synth(tokenize(one)));
      const whole = new Float32Array(said.reduce((sum, { length }) => sum + length, 0));
      let at = 0;
      for (const one of said) {
        whole.set(one, at);
        at += one.length;
      }
      return whole;
    },
  };
}
