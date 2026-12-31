/**
 * The voices that can read a script. Another is a line here and one in `openers.ts` in `src/voices/`, with a file beside
 * `heart.ts` there that opens it. An id is kept with what it said, so one that was given out is not given to another voice.
 * What each is like is in the words of whoever made them.
 */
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
] as const;
export type VoiceId = (typeof VOICES)[number]['id'];
/** The voice of an id, or nothing where it is not known here, as one of a newer version. */
export const voiceBy = (id: string) => VOICES.find((one) => one.id === id);
