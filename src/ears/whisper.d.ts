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
