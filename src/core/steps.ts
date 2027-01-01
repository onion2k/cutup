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
  readonly id: 'pack' | 'script' | 'clips' | 'voice' | 'captions' | 'save';
  readonly done: boolean;
  /** How it stands, in a few words. */
  readonly state: string;
}
const some = (many: number, what: string) => `${many} ${what}${many === 1 ? '' : 's'}`;

/** The steps there are for this project, in order. One that makes no sense yet, or is not needed, is not among them. */
export function stepsOf(project: Project): readonly Step[] {
  const script = (project.script ?? []).filter((shot) => speaks(shot) || shot.sees.trim());
  const pictures = project.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items : []));
  const clips = pictures.filter(({ what }) => what.kind !== 'title');
  const there = new Set(clips.map(({ shot }) => shot));
  const filmed = script.filter(({ id }) => there.has(id)).length;
  const still = unread(project).length;
  const heard = script.some(speaks) && !still && project.media.some(({ voice }) => voice);
  const captions = captionsIn(project).length;
  const scripted = filesToHear(project).length > 0;
  const seconds = Math.round(runs(script));
  return [
    { id: 'pack', done: !!project.pack?.from, state: project.pack?.from?.name ?? 'Colours, fonts and cards, the same in every video' }, // prettier-ignore
    { id: 'script', done: script.length > 0, state: script.length ? `${some(script.length, 'shot')}, about ${some(seconds, 'second')}` : clips.length ? 'Not needed, as you have clips' : 'What you say, shot by shot' }, // prettier-ignore
    { id: 'clips', done: script.length ? !nextToFilm(project) : clips.length > 0, state: script.length && !clips.length && heard ? 'Not needed, as a voice says it all' : script.length ? `${filmed} of ${some(script.length, 'shot')} filmed` : clips.length ? some(clips.length, 'clip') : 'Videos and pictures from your device' }, // prettier-ignore
    ...(script.some(speaks) && (still || project.media.some(({ voice }) => voice)) ? [{ id: 'voice', done: !still, state: still ? `${some(still, 'shot')} with nothing heard yet` : 'Every shot is heard' } as const] : []), // prettier-ignore
    ...(captions || scripted || filesThatSpeak(project).length ? [{ id: 'captions', done: captions > 0, state: captions ? some(captions, 'caption') : 'For whoever watches with no sound' } as const] : []), // prettier-ignore
    { id: 'save', done: false, state: lengthOf(project) ? `${(lengthOf(project) / RATE).toFixed(1)} s so far` : 'As an MP4, in any shape' }, // prettier-ignore
  ];
}
/** The one to do next. How it is to look can be left as it is, and with clips there a script is no longer missed. */
export function nextStep(project: Project): Step {
  const steps = stepsOf(project);
  const clips = steps.find(({ id }) => id === 'clips')!;
  // Whether anybody speaks in a clip is not known, only that it has a sound, so that is no reason to be led there.
  const scripted = filesToHear(project).length > 0;
  // All of it is heard, over what its pack has behind a voice. Clips can go over that, and need not.
  const told = steps.some(({ id, done }) => id === 'voice' && done);
  const left = (id: Step['id']) => (id === 'captions' && !scripted) || (id === 'clips' && told);
  return (
    steps.find(({ id, done }) => !done && id !== 'pack' && !(id === 'script' && clips.done) && !left(id)) ??
    steps.at(-1)!
  );
}
