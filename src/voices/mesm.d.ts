/** What is used of mesm-tts, whose files in `mesm/` are as they came. */
declare module '*/engine/pdn_v5.mjs' {
  export interface Tensor {
    readonly name: string;
    readonly dtype: string;
    readonly rows: number;
    readonly cols: number;
    readonly off: number;
    readonly bits: number;
    readonly group: number;
    readonly ngroups: number;
    readonly soff: number;
    readonly numel: number;
    readonly pad: number;
  }
  /** What is in a model. */
  export function parsePdn5(model: Uint8Array): {
    readonly icfg: readonly number[];
    readonly fcfg: readonly number[];
    readonly tensors: readonly Tensor[];
    readonly blob: Uint8Array;
  };
}
declare module '*/frontend/plx3.mjs' {
  export function parsePlx3(bytes: Uint8Array, more: { readonly wasmBytes: WebAssembly.Module }): { get(word: string): unknown; raw(word: string): unknown; has(word: string): boolean }; // prettier-ignore
}
declare module '*/frontend/misaki_lite.mjs' {
  export function useFullLexicon(gold: object, silver: object): void;
  export function g2p(text: string): Promise<string>;
}
declare module '*/frontend/espeak_chain.mjs' {
  export function setEspeak(load: () => Promise<{ phonemize(text: string, as?: string): Promise<string> }>): void;
}
declare module '*/frontend/tokenizer.mjs' {
  export function loadTokenizer(from: object): Promise<void>;
  export function tokenize(phonemes: string): Int32Array;
}
/** A file as text, squeezed, which `bytesOf` makes bytes of again. */
declare module '*?bytes' {
  const text: string;
  export default text;
}
/** The model of a voice that is not kept with the code, in the same way. See `voices` in `vite.config.ts`. */
declare module 'virtual:voice/*' {
  const text: string;
  export default text;
}
/** A model too large for one script: the one that hears, or the one that says the full voices. See `models` there. */
declare module 'virtual:model/*' {
  export const size: number;
  export const parts: readonly { readonly at: number; readonly get: () => Promise<{ readonly default: string }> }[];
}
