/** What `whisper/shim.cpp` lets be asked of whisper.cpp. Places are in its memory, `HEAPU8`, which is another after it grows. */
declare module '*/whisper/whisper.mjs' {
  export interface Whisper {
    readonly HEAPU8: Uint8Array<ArrayBuffer>;
    _malloc(size: number): number;
    _free(at: number): void;
    _ears_open(model: number, length: number): number;
    _ears_hear(sound: number, length: number, beams: number): number;
    _ears_tokens(): number;
  }
  export default function create(more: { readonly wasmBinary: Uint8Array<ArrayBuffer> }): Promise<Whisper>;
}
/** The model that hears, in parts, each a script of its own that has its bytes as text. See `model` in `vite.config.ts`. */
declare module 'virtual:ears-model' {
  /** How many bytes there are to all of it. */
  export const size: number;
  /** Where each part begins, and what brings it. */
  export const parts: readonly { readonly at: number; readonly get: () => Promise<{ readonly default: string }> }[];
}
