/**
 * The voices that can read a script. Another is a line here, a file beside `heart.ts` in `src/voices/` that opens it, and a
 * line in `openers.ts` there. An id is kept with what it said, so one that was given out is not given to another voice.
 */
export const VOICES = [{ id: 'heart', name: 'Heart' }] as const;
export type VoiceId = (typeof VOICES)[number]['id'];
