/**
 * The voices that can read a script. Another is a line here and one in `openers.ts` in `src/voices/`, with a file beside
 * `heart.ts` there that opens it. An id is kept with what it said, so one that was given out is not given to another voice.
 * What each is like is in the words of whoever made them. Those that are `full` are said by one large model, which is fetched
 * once for all of them, and which takes longer over it. It does not say when each word is said, so that is listened for.
 */
interface Voice {
  readonly id: string;
  readonly name: string;
  readonly who: string;
  readonly like: string;
  readonly full?: true;
}
export const VOICES = [
  { id: 'heart', name: 'Heart', who: 'American women', like: 'clear' },
  { id: 'wren', name: 'Wren', who: 'American women', like: 'natural' },
  { id: 'everly', name: 'Everly', who: 'American women', like: 'soft' },
  { id: 'hadley', name: 'Hadley', who: 'American women', like: 'calm' },
  { id: 'miles', name: 'Miles', who: 'American men', like: 'resonant' },
  { id: 'trevor', name: 'Trevor', who: 'American men', like: 'lively' },
  { id: 'bryony', name: 'Bryony', who: 'British women', like: 'warm' },
  { id: 'maeve', name: 'Maeve', who: 'British women', like: 'bright' },
  { id: 'edwin', name: 'Edwin', who: 'British men', like: 'crisp' },
  { id: 'hugh', name: 'Hugh', who: 'British men', like: 'gentle' },
  { id: 'hadley-full', name: 'Hadley full', who: 'Fuller, but slower', like: 'calm, American woman', full: true },
  { id: 'harper-full', name: 'Harper full', who: 'Fuller, but slower', like: 'friendly, American woman', full: true },
  { id: 'easton-full', name: 'Easton full', who: 'Fuller, but slower', like: 'punchy, American man', full: true },
  { id: 'miles-full', name: 'Miles full', who: 'Fuller, but slower', like: 'resonant, American man', full: true },
  { id: 'tilly-full', name: 'Tilly full', who: 'Fuller, but slower', like: 'bright, British woman', full: true },
] as const satisfies readonly Voice[];
export type VoiceId = (typeof VOICES)[number]['id'];
export type KnownVoice = Voice & { readonly id: VoiceId };
/** The voice of an id, or nothing where it is not known here, as one of a newer version. */
export const voiceBy = (id: string): KnownVoice | undefined => VOICES.find((one) => one.id === id);
