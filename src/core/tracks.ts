/**
 * What is left out of a file that is exported: the picture of some layers, and the sound of some. It is said as a video is
 * exported and is nothing of the project, or somebody would find a layer gone that they only wanted one file without.
 */
import { heardIn } from './at';
import { cuesHeard, setCues } from './cues';
import type { Layer, Project } from './project';
import { hasSound, withoutSound } from './tools';

export interface Left {
  /** Layers whose picture is not in it, by their ids. */
  readonly unseen: readonly string[];
  /** And those whose sound is not. */
  readonly unheard: readonly string[];
  /** That the sounds of transitions and titles are not, which are on no layer. */
  readonly uncued?: boolean;
}
export const ALL_IN: Left = { unseen: [], unheard: [] };

/** One that has something to leave out. */
export interface Track {
  readonly id: string;
  readonly seen: boolean;
  readonly heard: boolean;
}
const canBeSeen = ({ kind, items }: Layer) => kind === 'picture' && items.some(({ what }) => what.kind !== 'empty');
/** The layers with anything on them, from the front to the back, as the timeline has them. */
export const tracksIn = (project: Project): readonly Track[] =>
  project.layers
    .map((layer) => ({ id: layer.id, seen: canBeSeen(layer), heard: hasSound(project, layer) }))
    .filter(({ seen, heard }) => seen || heard)
    .reverse();
export const hasCues = (project: Project): boolean => cuesHeard(project).length > 0;

/**
 * The project as it is seen in the file, and as it is heard there. They are two, as a voice that is muted still has its
 * captions and the background behind it. Both are as long as it was. Where nothing is left out it is the very same project.
 */
export function partsOf(project: Project, { unseen, unheard, uncued }: Left): { seen: Project; heard: Project } {
  // On a layer for sound nothing is seen, nor does anything come with what is not, and what is heard there stays.
  const seen = project.layers.some(({ id, kind }) => kind === 'picture' && unseen.includes(id))
    ? { ...project, layers: project.layers.map((one): Layer => (unseen.includes(one.id) ? { ...one, kind: 'sound' } : one)) } // prettier-ignore
    : project;
  return { seen, heard: withoutSound(uncued ? setCues(seen, undefined) : seen, unheard) };
}
/** Whether anything is still seen of what is on the layers, and whether anything is heard. */
export const isLeft = ({ seen, heard }: ReturnType<typeof partsOf>) => ({
  picture: seen.layers.some(canBeSeen),
  sound: heardIn(heard).some(({ volume }) => volume !== 0),
});
