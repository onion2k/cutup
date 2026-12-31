/**
 * How the script is read aloud: by which voice, how fast, and how long it stops between two sentences. It is said once for
 * a whole project. A shot that was read keeps how it was, so that those that were read otherwise can be read again.
 */
import { PAUSES, TEMPO, type Aloud, type Manner, type Project, type Shot, type Voice } from './project';
import { ME, speaks, unread, voiceOf } from './voice';

/** The voice there is where nothing else was chosen. It is as it was before there was any other. */
export const FIRST = 'heart';
/** All of it, with nothing left to be known. */
export interface Reads {
  readonly by: string;
  readonly speed: number;
  readonly pause: number;
}

/** What is as usual is not said, or a voice from before any of this would seem to be read otherwise. */
export const mannerOf = ({ speed, pause }: Manner): Manner => ({
  ...(speed === undefined || speed === TEMPO.usual ? {} : { speed }),
  ...(pause === undefined || pause === PAUSES.usual ? {} : { pause }),
});
export const readsBy = ({ by, speed = TEMPO.usual, pause = PAUSES.usual }: Aloud): Reads => ({ by, speed, pause });
export const aloudOf = ({ aloud }: Project): Reads => readsBy(aloud ?? { by: FIRST });

/** Has it be read so from now on. What was read already is as it was. */
export function setAloud(
  project: Project,
  changes: { readonly [key in keyof Reads]?: Reads[key] | undefined },
): Project {
  const was = aloudOf(project);
  const within = (value: number, { least, most }: { least: number; most: number }, before: number) =>
    Number.isFinite(value) ? Math.max(least, Math.min(most, Math.round(value))) : before;
  const by = changes.by?.trim() ? changes.by : was.by;
  const speed = within(changes.speed ?? was.speed, TEMPO, was.speed);
  const pause = within(changes.pause ?? was.pause, PAUSES, was.pause);
  if (by === was.by && speed === was.speed && pause === was.pause) return project;
  const rest: { aloud?: unknown } & Omit<Project, 'aloud'> = { ...project };
  delete rest.aloud;
  const manner = mannerOf({ speed, pause });
  return by === FIRST && !Object.keys(manner).length ? (rest as Project) : { ...project, aloud: { by, ...manner } };
}

/** Whether a shot was read as all are to be read now. */
export function isReadSo(voice: Voice, reads: Reads): boolean {
  const { by, speed, pause } = readsBy(voice);
  // One that is a single sentence stops nowhere.
  return by === reads.by && speed === reads.speed && (pause === reads.pause || voice.parts.length < 2);
}
/** All that a voice would read were it to begin again: what is left, and what it read otherwise. What somebody recorded is theirs. */
export function toReadAgain(project: Project): readonly Shot[] {
  const [left, reads] = [new Set(unread(project)), aloudOf(project)];
  return (project.script ?? []).filter((shot) => {
    const voice = voiceOf(project, shot.id)?.media.voice;
    return left.has(shot) || (!!voice && voice.by !== ME && speaks(shot) && !isReadSo(voice, reads));
  });
}
