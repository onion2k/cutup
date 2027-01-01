/** How each voice there is comes to be. Only a worker asks for this, or the build would have every voice twice. */
import type { VoiceId } from '../page/voices';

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
  (gain: number, model: () => Promise<{ readonly default: string }>, isBritish = false) =>
  () =>
    import('./phonon').then(({ open }) => open(model(), gain, isBritish));
/** Those that one large model says, which tells how much of it has come, from 0 to 1. Each has a small voice to time its words by. */
const full =
  (gain: number, like: VoiceId, voice: () => Promise<{ readonly default: string }>) =>
  (progress?: (part: number) => void) =>
    import('./full').then(({ open }) => open(voice(), OPENERS[like](), gain, progress));
export const OPENERS: Readonly<Record<VoiceId, (progress?: (part: number) => void) => Promise<Reader>>> = {
  heart: () => import('./heart').then(({ open }) => open()),
  wren: phonon(1.4, () => import('virtual:voice/wren')),
  everly: phonon(1.32, () => import('virtual:voice/everly')),
  hadley: phonon(1.32, () => import('virtual:voice/hadley')),
  miles: phonon(1.33, () => import('virtual:voice/miles')),
  trevor: phonon(1.15, () => import('virtual:voice/trevor')),
  bryony: phonon(1.2, () => import('virtual:voice/bryony'), true),
  maeve: phonon(1.23, () => import('virtual:voice/maeve'), true),
  edwin: phonon(1, () => import('virtual:voice/edwin'), true),
  hugh: phonon(1, () => import('virtual:voice/hugh'), true),
  'hadley-full': full(1.24, 'hadley', () => import('virtual:voice/hadley-full')),
  'harper-full': full(1.24, 'hadley', () => import('virtual:voice/harper-full')),
  'easton-full': full(1.23, 'miles', () => import('virtual:voice/easton-full')),
  'miles-full': full(1.43, 'miles', () => import('virtual:voice/miles-full')),
  'tilly-full': full(1.32, 'maeve', () => import('virtual:voice/tilly-full')),
};
