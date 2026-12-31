/** Heart, an American woman, by version 5.9 of mesm-tts: a small model that comes with the code. */
import { bytesOf } from './bytes';
import { openEngine } from './engine';
import { readerOf } from './english';
import engineWasm from './mesm/engine/pdn_v5.wasm?bytes';
import model from './mesm/models/v59_hq.pdn5?bytes';
import type { Reader } from './openers';

export const open = (): Promise<Reader> =>
  // Not the faster engine there is, whose sound is not quite the same on every machine. It speaks at -25 LUFS, and never at
  // more than half of what there is room for.
  readerOf(
    Promise.all([model, engineWasm].map(bytesOf)).then(([voice, wasm]) => openEngine(voice!, wasm!)),
    1.8,
  );
