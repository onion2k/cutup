/** What is used of mesm-tts, whose files in `mesm/` are as they came. */
declare module '*/engine/pdn_v5.mjs' {
  export interface Engine {
    readonly maxIds: number;
    /** At 24,000 to a second. The same seed gives the same sound. */
    synth(ids: Int32Array, speed?: number, seed?: number): Float32Array<ArrayBuffer>;
  }
  export function createV5Engine(
    model: Uint8Array,
    more: { readonly relaxed: boolean; readonly wasm: Uint8Array },
  ): Promise<Engine>;
}
declare module '*/frontend/plx3.mjs' {
  export function parsePlx3(bytes: Uint8Array, more: { readonly wasmBytes: WebAssembly.Module }): object;
}
declare module '*/frontend/misaki_lite.mjs' {
  export function useFullLexicon(gold: object, silver: object): void;
  export function g2p(text: string): Promise<string>;
}
declare module '*/frontend/espeak_chain.mjs' {
  export function setEspeak(load: () => Promise<{ phonemize(text: string): Promise<string> }>): void;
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
