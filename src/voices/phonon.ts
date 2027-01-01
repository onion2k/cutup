/**
 * The voices of mesm-tts that were taught by Phonon: larger models than Heart's, on an engine of their own, which is asked for
 * the same sounds and says by itself for how long each lasts. Their models are not kept with the code.
 */
import { bytesOf } from './bytes';
import { KINDS, NAME, ROW, type Engine } from './engine';
import { american, british, readerOf } from './english';
import engineWasm from './mesm/engine/pdn.wasm?bytes';
import type { Reader } from './openers';

interface Exports {
  readonly memory: WebAssembly.Memory;
  pdn_alloc(bytes: number): number;
  pdn_init(blob: number, tensors: number, many: number, whole: number, parts: number): number;
  pdn_noise_mode(mode: number, seed: number): void;
  pdn_text(ids: number, many: number, speed: number): number;
  pdn_durs(): number;
  pdn_decode(): number;
  pdn_wave(): number;
}
interface Header {
  readonly cfg: { readonly icfg: readonly number[]; readonly fcfg: readonly number[]; readonly text: { readonly max_pos: number } }; // prettier-ignore
  readonly tensors: readonly {
    readonly name: string;
    readonly dtype: string;
    readonly shape?: readonly number[];
    readonly off: number;
    readonly rows?: number;
    readonly cols?: number;
    readonly bits?: number;
    readonly group?: number;
    readonly ngroups?: number;
    readonly soff?: number;
  }[];
}

/** It counts how long each lasts in halves of the steps that it goes by. */
const STEP = 300;

async function openEngine(model: Uint8Array, wasm: Uint8Array<ArrayBuffer>): Promise<Engine> {
  const read = new TextDecoder();
  if (read.decode(model.subarray(0, 4)) !== 'PDN1') throw new Error('The voice is not one.');
  const from = 8 + new DataView(model.buffer, model.byteOffset).getUint32(4, true);
  const { cfg, tensors } = JSON.parse(read.decode(model.subarray(8, from))) as Header;
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const its = instance.exports as unknown as Exports;
  const put = (all: Uint8Array | Int32Array | Float32Array) => {
    const at = its.pdn_alloc(all.byteLength);
    new Uint8Array(its.memory.buffer, at, all.byteLength).set(new Uint8Array(all.buffer, all.byteOffset, all.byteLength)); // prettier-ignore
    return at;
  };
  const rows = new Uint8Array(tensors.length * ROW);
  const view = new DataView(rows.buffer);
  tensors.forEach(({ name, dtype, shape, rows: high, cols, off, bits = 0, group = 0, ngroups = 0, soff = 0 }, i) => {
    const many = shape ? shape.reduce((all, one) => all * one, 1) : high! * cols!;
    rows.set(new TextEncoder().encode(name).subarray(0, NAME - 1), i * ROW);
    [KINDS[dtype]!, high || 1, high ? cols! : many, off, bits, group, ngroups, soff, many].forEach((one, k) => view.setInt32(i * ROW + NAME + k * 4, one, true)); // prettier-ignore
  });
  const [weights, table] = [put(model.subarray(from)), put(rows)];
  // What an older model says nothing of is nought.
  const [whole, parts] = [put(Int32Array.from([...cfg.icfg, 0, 0, 0, 0, 0, 0, 0, 0])), put(Float32Array.from(cfg.fcfg))]; // prettier-ignore
  const most = cfg.text.max_pos;
  const asked = its.pdn_alloc(most * 4);
  if (its.pdn_init(weights, table, tensors.length, whole, parts)) throw new Error('The voice is not whole.');
  return {
    most,
    step: STEP,
    speak(ids, speed) {
      if (ids.length > most) throw new Error('That is too much to say at once.');
      new Int32Array(its.memory.buffer, asked, ids.length).set(ids);
      // From the same chance each time, so that it says the same.
      its.pdn_noise_mode(0, 1);
      its.pdn_text(asked, ids.length, speed);
      const lasts = new Int32Array(its.memory.buffer, its.pdn_durs(), ids.length).slice();
      const many = its.pdn_decode();
      const sound = new Float32Array(its.memory.buffer, its.pdn_wave(), many).slice();
      const said = lasts.reduce((sum, one) => sum + one, 0);
      // Where that is odd there is half a step more, after all of it.
      const known = many === (said + (said % 2)) * STEP;
      return { sound, ...(known ? { lasts } : {}) };
    },
  };
}

export const open = (model: Promise<{ readonly default: string }>, gain: number, isBritish = false): Promise<Reader> =>
  readerOf(
    Promise.all([model.then((its) => bytesOf(its.default)), bytesOf(engineWasm)]).then(([voice, wasm]) => openEngine(voice, wasm)), // prettier-ignore
    gain,
    isBritish ? british : american,
  );
