/**
 * The model that speaks, as `createV5Engine` in `mesm/engine/pdn_v5.mjs` opens it, whose sound this has to the last bit. That
 * one says nothing of when each sound is said. The model works that out first of all, and leaves it in its memory, where it is
 * read from here. The two files that it goes by are held to their checksums, so what is found there does not change.
 */
import { parsePdn5 } from './mesm/engine/pdn_v5.mjs';

export interface Spoken {
  readonly sound: Float32Array<ArrayBuffer>;
  /** For how many steps each of what was asked for lasts, where it was found. All of them together are all of the sound. */
  readonly lasts?: Int32Array;
}
export interface Engine {
  /** How many sounds it can be asked for at once. */
  readonly most: number;
  /** How many moments of sound there are to each that `lasts` counts. */
  readonly step: number;
  /** At 1 it is as fast as the voice is by itself. */
  speak(ids: Int32Array, speed: number): Spoken | Promise<Spoken>;
}
/** At 24,000 moments to a second. */
const STEP = 600;

interface Exports {
  readonly memory: WebAssembly.Memory;
  pdn_alloc(bytes: number): number;
  pdn_v5_init(blob: number, tensors: number, many: number, whole: number, parts: number, int8: number): number;
  pdn_v5_noise_mode(mode: number, seed: number): void;
  /** Works out how long each is, and gives how many steps that is. */
  pdn_v5_text(ids: number, many: number, speed: number): number;
  pdn_v5_decode(): number;
  pdn_v5_wave(): number;
}
/** What the engine knows each kind of number by. */
export const KINDS: Readonly<Record<string, number>> = { f32: 0, f16: 1, q8: 2, q4: 3, i32: 4, q6: 5, q2: 6 };
/** How long the name of a tensor can be, and all that is said of it, in bytes. */
export const [NAME, ROW] = [24, 64];
const MOST = 4096;

/**
 * How long each lasts: as many numbers in a row as there are sounds, that come to all the steps there are. It is only taken for
 * that where the other list is there as well, which has for each step which sound it is of.
 */
export function lastingIn(memory: Int32Array, many: number, steps: number): Int32Array | undefined {
  for (let at = 0; at + many <= memory.length; at++) {
    let [so, i] = [0, 0];
    for (; i < many; i++) {
      const one = memory[at + i]!;
      if (one < 1 || (so += one) > steps) break;
    }
    if (i < many || so !== steps) continue;
    const lasts = memory.slice(at, at + many);
    const each = new Int32Array(steps);
    for (let i = 0, step = 0; i < many; i++) each.fill(i, step, (step += lasts[i]!));
    if (has(memory, each)) return lasts;
  }
  return undefined;
}
function has(memory: Int32Array, row: Int32Array): boolean {
  for (let at = 0; at + row.length <= memory.length; at++) {
    let i = 0;
    while (i < row.length && memory[at + i] === row[i]) i++;
    if (i === row.length) return true;
  }
  return false;
}

export async function openEngine(model: Uint8Array, wasm: Uint8Array<ArrayBuffer>): Promise<Engine> {
  const { icfg, fcfg, tensors, blob } = parsePdn5(model);
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const its = instance.exports as unknown as Exports;
  const put = (all: Uint8Array | Int32Array | Float32Array) => {
    const at = its.pdn_alloc(all.byteLength);
    new Uint8Array(its.memory.buffer, at, all.byteLength).set(
      new Uint8Array(all.buffer, all.byteOffset, all.byteLength),
    );
    return at;
  };
  const rows = new Uint8Array(tensors.length * ROW);
  const view = new DataView(rows.buffer);
  tensors.forEach(({ name, dtype, rows: high, cols, off, bits, group, ngroups, soff, numel, pad }, i) => {
    rows.set(new TextEncoder().encode(name).subarray(0, NAME - 1), i * ROW);
    [KINDS[dtype]!, high, cols, off, bits, group, ngroups, soff, numel, pad].forEach((one, k) => view.setInt32(i * ROW + NAME + k * 4, one, true)); // prettier-ignore
  });
  const [weights, table] = [put(blob), put(rows)];
  const [whole, parts] = [put(Int32Array.from(icfg)), put(Float32Array.from(fcfg))];
  const asked = its.pdn_alloc(MOST * 4);
  if (its.pdn_v5_init(weights, table, tensors.length, whole, parts, 1)) throw new Error('The voice is not whole.');
  return {
    most: MOST,
    step: STEP,
    speak(ids, speed) {
      if (ids.length > MOST) throw new Error('That is too much to say at once.');
      new Int32Array(its.memory.buffer, asked, ids.length).set(ids);
      its.pdn_v5_noise_mode(0, 1);
      const steps = its.pdn_v5_text(asked, ids.length, speed);
      const { buffer } = its.memory;
      const lasts = lastingIn(new Int32Array(buffer, 0, buffer.byteLength >> 2), ids.length, steps);
      const many = its.pdn_v5_decode();
      const sound = new Float32Array(its.memory.buffer, its.pdn_v5_wave(), many).slice();
      return { sound, ...(lasts && many === steps * STEP ? { lasts } : {}) };
    },
  };
}
