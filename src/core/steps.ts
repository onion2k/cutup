/**
 * The way from nothing to a video that can be saved, for somebody who has never made one here: what there is to do, how much of
 * it is done, and what comes next. It is worked out from the project alone, so that it is right however things were done.
 */
import { captionsIn } from './captions';
import { filesToHear } from './fromscript';
import { filesThatSpeak } from './fromspeech';
import { lengthOf, RATE, type Project } from './project';
import { runs } from './script';
import { nextToFilm } from './shots';
import { speaks, unread } from './voice';

export interface Step {
  readonly id: 'pack' | 'script' | 'clips' | 'voice' | 'captions' | 'save' | 'post';
  readonly done: boolean;
  /** How it stands, in a few words. */
  readonly state: string;
}
const some = (many: number, what: string) => `${many} ${what}${many === 1 ? '' : 's'}`;

interface Way {
  readonly steps: readonly Step[];
  readonly next: Step;
}
/**
 * What was worked out of each project, which is never changed itself. The page asks for it several times with each change, as in
 * each step of a drag, and it goes through every item there is.
 */
const known = new WeakMap<Project, Way>();
function wayOf(project: Project): Way {
  const way = known.get(project) ?? workOut(project);
  known.set(project, way);
  return way;
}
/** The steps there are for this project, in order. One that makes no sense yet, or is not needed, is not among them. */
export const stepsOf = (project: Project): readonly Step[] => wayOf(project).steps;
/** The one to do next. How it is to look can be left as it is, and with clips there a script is no longer missed. */
export const nextStep = (project: Project): Step => wayOf(project).next;

function workOut(project: Project): Way {
  const script = (project.script ?? []).filter((shot) => speaks(shot) || shot.sees.trim());
  const pictures = project.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items : []));
  const clips = pictures.filter(({ what }) => what.kind !== 'title' && what.kind !== 'empty');
  const there = new Set(clips.map(({ shot }) => shot));
  const filmed = script.filter(({ id }) => there.has(id)).length;
  const still = unread(project).length;
  const heard = script.some(speaks) && !still && project.media.some(({ voice }) => voice);
  const captions = captionsIn(project).length;
  const scripted = filesToHear(project).length > 0;
  const seconds = Math.round(runs(script));
  const steps: readonly Step[] = [
    { id: 'pack', done: !!project.pack?.from, state: project.pack?.from?.name ?? 'Colours, fonts and cards, the same in every video' }, // prettier-ignore
    { id: 'script', done: script.length > 0, state: script.length ? `${some(script.length, 'shot')}, about ${some(seconds, 'second')}` : clips.length ? 'Not needed, as you have clips' : 'What you say, shot by shot' }, // prettier-ignore
    { id: 'clips', done: script.length ? !nextToFilm(project) : clips.length > 0, state: script.length && !clips.length && heard ? 'Not needed, as a voice says it all' : script.length ? `${filmed} of ${some(script.length, 'shot')} filmed` : clips.length ? some(clips.length, 'clip') : 'Videos and pictures from your device' }, // prettier-ignore
    ...(script.some(speaks) && (still || project.media.some(({ voice }) => voice)) ? [{ id: 'voice', done: !still, state: still ? `${some(still, 'shot')} with nothing heard yet` : 'Every shot is heard' } as const] : []), // prettier-ignore
    ...(captions || scripted || filesThatSpeak(project).length ? [{ id: 'captions', done: captions > 0, state: captions ? some(captions, 'caption') : 'For whoever watches with no sound' } as const] : []), // prettier-ignore
    { id: 'save', done: false, state: lengthOf(project) ? `${(lengthOf(project) / RATE).toFixed(1)} s so far` : 'As an MP4, in any format' }, // prettier-ignore
    ...(lengthOf(project) && script.some(speaks) ? [{ id: 'post', done: !!project.post, state: project.post ? 'Changed by you' : 'The words to go with it, from your script' } as const] : []), // prettier-ignore
  ];
  const clipped = steps.find(({ id }) => id === 'clips')!.done;
  // Whether anybody speaks in a clip is not known, only that it has a sound, so that is no reason to be led there.
  // All of it is heard, over what its pack has behind a voice. Clips can go over that, and need not.
  const told = steps.some(({ id, done }) => id === 'voice' && done);
  const left = (id: Step['id']) => (id === 'captions' && !scripted) || (id === 'clips' && told);
  const next = steps.find(({ id, done }) => !done && id !== 'pack' && !(id === 'script' && clipped) && !left(id));
  return { steps, next: next! };
}
