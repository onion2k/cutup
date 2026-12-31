/**
 * When each word of a voice is said, for voices that were read before that was kept. A voice says the same words in the same
 * way each time, so it is asked to read them again, and what it says of their times, or what is heard of them, is as good as if it had been kept.
 */
import { readsBy } from '../core/aloud';
import { putWords, untimed } from '../core/following';
import type { Project } from '../core/project';
import { listened } from './listening';
import { createReads, type Reads } from './reading';
import { voiceBy } from './voices';

export const toTime = (project: Project) => untimed(project, (by) => !!voiceBy(by));

let reads: Reads | undefined;
/** How to put in the times of all voices that lack them. Those that cannot be had are gone on without. */
export async function timesOf(project: Project): Promise<(project: Project) => Project> {
  const all: ((project: Project) => Project)[] = [];
  for (const { id, voice, lasts } of toTime(project)) {
    reads ??= createReads();
    const { by, speed, pause } = readsBy(voice!);
    const { parts } = voice!;
    try {
      const sentences = parts.map(({ says }) => says);
      const its = await reads.read({ voice: voiceBy(by)!.id, speed, pause }, sentences, new AbortController().signal);
      // Another version of the voice, or a file that was changed since, would have other times.
      const same = its?.voice.parts.every(({ ends }, i) => Math.abs(Math.min(ends, lasts) - parts[i]!.ends) < 100);
      if (!its || !same) continue;
      const { words } = its.words ? its : await listened(its, new AbortController().signal);
      if (words) all.push((project) => putWords(project, id, words));
    } catch (error) {
      console.warn(error);
    }
  }
  return (project) => all.reduce((so, put) => put(so), project);
}
