/**
 * How a Briton would say a word that no list has, as a dictionary would have it, as eSpeak NG works it out from its letters. It is fetched only once there is
 * such a word, runs here, and is asked for no sound.
 */
import { bytesOf } from './bytes';
import { fromEspeak } from './british/sounds';
import create from './espeak/espeak.mjs';
import engine from './espeak/espeak.wasm?bytes';

export async function open(): Promise<(word: string) => string> {
  const espeak = await create({ wasmBinary: await bytesOf(engine) });
  if (espeak._words_open()) throw new Error('What works out how words are said could not be opened.');
  return (word) => {
    const text = new TextEncoder().encode(`${word}\0`);
    const at = espeak._malloc(text.length);
    espeak.HEAPU8.set(text, at);
    const said: string[] = [];
    // It stops at each full stop, and says where it did.
    for (let from = at; from; from = espeak._words_left()) {
      const its = espeak._words_say(from);
      if (its) said.push(new TextDecoder().decode(espeak.HEAPU8.slice(its, espeak.HEAPU8.indexOf(0, its))));
    }
    espeak._free(at);
    return fromEspeak(said.join(' '));
  };
}
