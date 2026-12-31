/** Finds what only a picture of a project tells is worth a look, by drawing moments of it small, on a stage of its own. */
import { drawnChecks, momentsOf, type Check, type Drawn } from '../core/checks';
import type { Project } from '../core/project';
import type { Seen } from '../core/at';
import { onStage } from './sheet';

/** How wide they are drawn. Nothing smaller than a dot of it matters. */
const WIDE = 160;

/** What was found of each project, as Save is opened more than once on the same one. */
const known = new WeakMap<Project, Promise<readonly Check[]>>();

/**
 * Nothing is found where nothing can be drawn, as a check that cannot be done is not one that failed. It is given up by
 * `signal`, as whoever saves is not to share the graphics card with it.
 */
export function checksDrawn(
  project: Project,
  fileOf: (media: string) => Blob | undefined,
  signal?: AbortSignal,
): Promise<readonly Check[]> {
  const was = known.get(project);
  if (was) return was;
  const moments = momentsOf(project);
  const work = !moments.length
    ? Promise.resolve([])
    : onStage(project, WIDE, fileOf, moments.map(({ at }) => at), async (stage) => {
        /** For each dot whether anything covers it: what does looks the same on black as on white. */
        const covered = async (seen: readonly Seen[]) => {
          const [black, white] = [(await stage.see(seen)).data, (await stage.see(seen, 'white')).data];
          if (!black.length || black.length !== white.length) return undefined;
          return Array.from({ length: black.length / 4 }, (_, i) => white[i * 4]! - black[i * 4]! < 128);
        };
        const drawn: Drawn[] = [];
        for (const { at, all, alone, caption } of moments) {
          if (signal?.aborted) {
            known.delete(project);
            return [];
          }
          const [whole, one] = [await covered(all), await covered(alone)];
          const words = caption && (await covered([caption]));
          if (!whole || !one) return [];
          drawn.push({ at, all: whole, alone: one, ...(words ? { caption: words } : {}) });
        }
        return drawnChecks(drawn);
      }); // prettier-ignore
  known.set(project, work);
  // What went wrong once may not again.
  work.catch(() => known.delete(project));
  return work;
}
