/** How each voice there is comes to be. Only a worker asks for this, or the build would have every voice twice. */
import type { VoiceId } from '../page/voices';

export interface Reader {
  /** How many moments there are to a second of what it says. */
  readonly rate: number;
  /** How many times as loud it is to be. */
  readonly gain: number;
  /** One sentence, as sound of one channel. */
  read(sentence: string): Promise<Said>;
}
/** What was said, and from which moment up to which each word of it was, where that is known. */
export interface Said {
  readonly sound: Float32Array<ArrayBuffer>;
  readonly words?: readonly Heard[];
}
export interface Heard {
  readonly says: string;
  readonly from: number;
  readonly to: number;
}
export const OPENERS: Readonly<Record<VoiceId, () => Promise<Reader>>> = {
  heart: () => import('./heart').then(({ open }) => open()),
};
