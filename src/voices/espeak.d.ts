/** What `espeak/shim.c` lets be asked of eSpeak NG. Places are in its memory, `HEAPU8`, which is another after it grows. */
declare module '*/espeak/espeak.mjs' {
  export interface Espeak {
    readonly HEAPU8: Uint8Array<ArrayBuffer>;
    _malloc(size: number): number;
    _free(at: number): void;
    _words_open(): number;
    _words_say(text: number): number;
    _words_left(): number;
  }
  export default function create(more: { readonly wasmBinary: Uint8Array<ArrayBuffer> }): Promise<Espeak>;
}
