/**
 * The voices that can read a script. Another is a file beside `heart.ts` that opens it, and a line here. Each is fetched once
 * it is first asked to read. An id is kept with what it said, so one that was given out is not given to another voice.
 */
export interface Reader {
  /** How many moments there are to a second of what it says. */
  readonly rate: number;
  /** One sentence, as sound of one channel. */
  read(sentence: string): Promise<Float32Array<ArrayBuffer>>;
}
export interface VoiceKind {
  readonly id: string;
  readonly name: string;
  open(): Promise<Reader>;
}
export const VOICES: readonly [VoiceKind, ...VoiceKind[]] = [
  { id: 'heart', name: 'Heart', open: () => import('../voices/heart').then(({ open }) => open()) },
];
