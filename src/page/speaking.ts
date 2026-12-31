/** Shots read aloud, and what is heard for a shot put in the project and on the timeline, whoever asked for it. */
import { writeWav } from '../clipkit/wav';
import { aloudOf } from '../core/aloud';
import { LONGEST, RATE, type Media, type Project, type Shot } from '../core/project';
import { voicedInLine } from '../core/shots';
import { sentencesOf } from '../core/voice';
import type { Editor } from './editor';
import { listened } from './listening';
import type { Reading, Reads } from './reading';
import { Unheard } from './recording';
import { type KnownVoice, voiceBy, VOICES } from './voices';

/** Quieter than this all through, nothing was said into it. */
export const SILENT = 0.01;
/** Puts files in the project, all in one step. `after` goes on from each, or gives nothing where there is no room. */
export type TakeFiles = (files: readonly File[], after: (project: Project, media: Media) => Project | undefined) => Promise<{ readonly ids: readonly string[]; readonly wrong: string }>; // prettier-ignore
/** What is to be heard for a shot, and whose voice it is. */
export interface Spoken {
  readonly id: string;
  readonly by: string;
  readonly reading: Reading;
}

const placeOf = ({ script = [] }: Project, id: string) => script.findIndex((one) => one.id === id);
/** A name that no other file has, as one of the same name could be taken for one that is missing. */
function nameFor(project: Project, id: string, by: string): string {
  const names = new Set(project.media.map(({ name }) => name));
  for (let i = 1; ; i++) {
    const name = `Shot ${placeOf(project, id) + 1}, ${by}${i > 1 ? ` ${i}` : ''}.wav`;
    if (!names.has(name)) return name;
  }
}

/** Puts these in the project and on the timeline, all in one step. A shot that is gone since is left out. */
export async function keepVoices(editor: Editor, take: TakeFiles, all: readonly Spoken[]): Promise<void> {
  const there = all.filter(({ id }) => placeOf(editor.project, id) >= 0);
  if (!there.length) throw new Unheard('Its shot is gone, so its voice was not kept.');
  const of = new Map(there.map((one) => [nameFor(editor.project, one.id, one.by), one]));
  const files = [...of].map(([name, { reading }]) => new File([writeWav(reading.sound, reading.rate)], name, { type: 'audio/wav' })); // prettier-ignore
  const { wrong } = await take(files, (project, media) => {
    const { id, reading } = of.get(media.name)!;
    // The file can be told to be a little shorter than it was made.
    const parts = reading.voice.parts.map((one) => ({ ...one, ends: Math.min(one.ends, media.lasts) }));
    parts.push({ ...parts.pop()!, ends: media.lasts });
    const next = voicedInLine(project, id, media.id, { ...reading.voice, parts }, reading.words);
    return next === project ? undefined : next;
  });
  if (wrong) throw new Unheard(`${wrong} A voice needs a sound layer with nothing else on it, and the video can be ${LONGEST / RATE / 60} minutes at most.`); // prettier-ignore
}

/** The voice that a project is read by, or the first there is where that one is not known here, and how it reads. */
export function readerFor(project: Project) {
  const { by, speed, pause } = aloudOf(project);
  const voice: KnownVoice = voiceBy(by) ?? VOICES[0];
  return { voice, how: { voice: voice.id, speed, pause } };
}

/**
 * Has shots read one after another, and says of each what is being done with it. Nothing where it is called off. A voice that
 * does not say when its words are is listened to, while the next shot is read. What cannot be heard is gone on without.
 */
export async function readShots(
  editor: Editor,
  reads: Reads,
  shots: readonly Shot[],
  signal: AbortSignal,
  told: (shot: Shot, doing: string) => void,
): Promise<readonly Spoken[] | undefined> {
  // All by the one, whatever is chosen meanwhile.
  const { voice, how } = readerFor(editor.project);
  const all: { readonly shot: Shot; readonly reading: Promise<Reading> }[] = [];
  // What is listened to when nothing is read any more is all that there is to say something of.
  let doing: (at: number, what: string, part: number) => void = () => {};
  const over = new AbortController();
  const either = AbortSignal.any([signal, over.signal]);
  const of = (i: number) => (shots.length > 1 ? `${i + 1} of ${shots.length}` : 'it');
  try {
    for (const [i, shot] of shots.entries()) {
      const says = `Reading ${i + 1} of ${shots.length}`;
      told(shot, says);
      const reading = await reads.read(how, sentencesOf(shot.says), signal, (part) =>
        told(shot, part < 1 ? `Fetching the voice, ${Math.floor(part * 100)}%` : says),
      );
      if (!reading) return undefined;
      // Another language, or marks that are no words to it.
      if (!reading.sound.some((value) => Math.abs(value) > SILENT)) throw new Unheard(`${voice.name} could not say shot ${placeOf(editor.project, shot.id) + 1}. It reads English alone.`); // prettier-ignore
      const timed = reading.words
        ? Promise.resolve(reading)
        : listened(reading, either, (what, part) => doing(i, what, part)).catch((error: unknown) => {
            console.warn(error);
            return reading;
          });
      all.push({ shot, reading: timed });
    }
    const done: Spoken[] = [];
    for (const [i, { shot, reading }] of all.entries()) {
      doing = (at, what, part) => {
        if (at === i) told(shot, what === 'fetching' ? `Getting ready to listen, ${Math.floor(part * 100)}%` : `Listening to ${of(i)}`); // prettier-ignore
      };
      if (voice.full) told(shot, `Listening to ${of(i)}`);
      done.push({ id: shot.id, by: voice.name, reading: await reading });
      if (signal.aborted) return undefined;
    }
    return done;
  } finally {
    over.abort();
  }
}
