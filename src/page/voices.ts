/**
 * The voices that can read a script. Another is a line here and one in `openers.ts` in `src/voices/`, with a file beside
 * `heart.ts` there that opens it. An id is kept with what it said, so one that was given out is not given to another voice.
 * What each is like is in the words of whoever made them, or for Kokoro's by how high they speak and how much that goes up and down. Those that are `full` are said by one of two large models, each fetched
 * once for all of its voices, and which takes longer over it. Those that are `past` are offered no more, as a larger one of their name is, and
 * go on reading for whoever has them.
 */
interface Voice {
  readonly id: string;
  readonly name: string;
  readonly who: string;
  readonly like: string;
  /** How many megabytes are fetched for it the first time, where that is a lot. */
  readonly full?: number;
  readonly past?: true;
}
export const VOICES = [
  { id: 'maeve-full', name: 'Maeve', who: 'British women', like: 'sparky', full: 75 },
  { id: 'tilly-full', name: 'Tilly', who: 'British women', like: 'bright', full: 75 },
  { id: 'bryony-full', name: 'Bryony', who: 'British women', like: 'warm', full: 75 },
  { id: 'freya-full', name: 'Freya', who: 'British women', like: 'glossy', full: 75 },
  { id: 'imogen-full', name: 'Imogen', who: 'British women', like: 'bubbly', full: 75 },
  { id: 'elodie-rose-full', name: 'Elodie-Rose', who: 'British women', like: 'keen', full: 75 },
  { id: 'lottie-full', name: 'Lottie', who: 'British women', like: 'lively', full: 75 },
  { id: 'emma', name: 'Emma', who: 'British women', like: 'even', full: 97 },
  { id: 'lily', name: 'Lily', who: 'British women', like: 'expressive', full: 97 },
  { id: 'spencer-full', name: 'Spencer', who: 'British men', like: 'patient', full: 75 },
  { id: 'toby-full', name: 'Toby', who: 'British men', like: 'attentive', full: 75 },
  { id: 'alfie-full', name: 'Alfie', who: 'British men', like: 'punchy', full: 75 },
  { id: 'hugh-full', name: 'Hugh', who: 'British men', like: 'soft', full: 75 },
  { id: 'edwin-full', name: 'Edwin', who: 'British men', like: 'firm', full: 75 },
  { id: 'teddy-full', name: 'Teddy', who: 'British men', like: 'quick', full: 75 },
  { id: 'lewis', name: 'Lewis', who: 'British men', like: 'deep', full: 97 },
  { id: 'fable', name: 'Fable', who: 'British men', like: 'animated', full: 97 },
  { id: 'heart', name: 'Heart', who: 'American women', like: 'clear' },
  { id: 'wren', name: 'Wren', who: 'American women', like: 'natural' },
  { id: 'everly', name: 'Everly', who: 'American women', like: 'soft' },
  { id: 'hadley', name: 'Hadley', who: 'American women', like: 'calm' },
  { id: 'miles', name: 'Miles', who: 'American men', like: 'resonant' },
  { id: 'trevor', name: 'Trevor', who: 'American men', like: 'lively' },
  {
    id: 'hadley-full',
    name: 'Hadley full',
    who: 'Americans, fuller but slower',
    like: 'calm, American woman',
    full: 75,
  },
  {
    id: 'harper-full',
    name: 'Harper full',
    who: 'Americans, fuller but slower',
    like: 'friendly, American woman',
    full: 75,
  },
  {
    id: 'easton-full',
    name: 'Easton full',
    who: 'Americans, fuller but slower',
    like: 'punchy, American man',
    full: 75,
  },
  {
    id: 'miles-full',
    name: 'Miles full',
    who: 'Americans, fuller but slower',
    like: 'resonant, American man',
    full: 75,
  },
  { id: 'bryony', name: 'Bryony small', who: 'British women', like: 'warm', past: true },
  { id: 'maeve', name: 'Maeve small', who: 'British women', like: 'bright', past: true },
  { id: 'edwin', name: 'Edwin small', who: 'British men', like: 'crisp', past: true },
  { id: 'hugh', name: 'Hugh small', who: 'British men', like: 'gentle', past: true },
] as const satisfies readonly Voice[];
export type VoiceId = (typeof VOICES)[number]['id'];
export type KnownVoice = Voice & { readonly id: VoiceId };
/** Those there are to choose from. */
export const OFFERED: readonly KnownVoice[] = VOICES.filter((one) => !('past' in one));
/** The voice of an id, or nothing where it is not known here, as one of a newer version. */
export const voiceBy = (id: string): KnownVoice | undefined => VOICES.find((one) => one.id === id);
