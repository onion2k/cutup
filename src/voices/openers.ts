/** How each voice there is comes to be. Only a worker asks for this, or the build would have every voice twice. */
import type { VoiceId } from '../page/voices';
import { fetched } from './fetched';
import type { ModelId } from './models';

export interface Reader {
  /** How many moments there are to a second of what it says. */
  readonly rate: number;
  /** How many times as loud it is to be. */
  readonly gain: number;
  /** One sentence, as sound of one channel, at a speed of which 1 is its own. */
  read(sentence: string, speed?: number): Promise<Said>;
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
/** Those that are not kept with the code, each with how many times as loud it is to be, by which all are as loud as Heart. */
const phonon =
  (gain: number, model: ModelId, isBritish = false) =>
  () =>
    import('./phonon').then(({ open }) => open(fetched(model), gain, isBritish));
/** Those that one large model says, which tells how much of it has come, from 0 to 1. Each has a small voice to time its words by. */
const full = (gain: number, like: VoiceId, voice: ModelId) => (progress?: (part: number) => void) =>
  import('./full').then(({ open }) => open(fetched(voice), OPENERS[like](), gain, progress));
/** Those that Kokoro says, which tells that too, and when each word is said. */
const kokoro = (gain: number, voice: ModelId) => (progress?: (part: number) => void) =>
  import('./kokoro').then(({ open }) => open(fetched(voice), gain, progress));
export const OPENERS: Readonly<Record<VoiceId, (progress?: (part: number) => void) => Promise<Reader>>> = {
  heart: () => import('./heart').then(({ open }) => open()),
  wren: phonon(1.4, 'wren'),
  everly: phonon(1.32, 'everly'),
  hadley: phonon(1.32, 'hadley'),
  miles: phonon(1.33, 'miles'),
  trevor: phonon(1.15, 'trevor'),
  bryony: phonon(1.2, 'bryony', true),
  maeve: phonon(1.23, 'maeve', true),
  edwin: phonon(1, 'edwin', true),
  hugh: phonon(1, 'hugh', true),
  'hadley-full': full(1.24, 'hadley', 'hadley-full'),
  'harper-full': full(1.24, 'hadley', 'harper-full'),
  'easton-full': full(1.23, 'miles', 'easton-full'),
  'miles-full': full(1.43, 'miles', 'miles-full'),
  'tilly-full': full(1.32, 'maeve', 'tilly-full'),
  'maeve-full': full(1.37, 'maeve', 'maeve-full'),
  'bryony-full': full(1.24, 'bryony', 'bryony-full'),
  'freya-full': full(1.29, 'maeve', 'freya-full'),
  'imogen-full': full(1.37, 'maeve', 'imogen-full'),
  'elodie-rose-full': full(1.22, 'maeve', 'elodie-rose-full'),
  'lottie-full': full(1.18, 'maeve', 'lottie-full'),
  'spencer-full': full(1.25, 'edwin', 'spencer-full'),
  'toby-full': full(1.25, 'edwin', 'toby-full'),
  'alfie-full': full(1.08, 'edwin', 'alfie-full'),
  'hugh-full': full(1.11, 'hugh', 'hugh-full'),
  'edwin-full': full(0.91, 'edwin', 'edwin-full'),
  emma: kokoro(1, 'emma'),
  lily: kokoro(1.07, 'lily'),
  lewis: kokoro(1.43, 'lewis'),
  fable: kokoro(1.43, 'fable'),
  'teddy-full': full(1.3, 'edwin', 'teddy-full'),
};
