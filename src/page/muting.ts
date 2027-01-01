/**
 * The layers that are not heard while the video is worked on. It is so of this page alone: nothing of it is in the project, so a
 * video that is exported has all of its sound, and nobody posts one that is silent by mistake. Reloading keeps it, for the
 * project it was last said of.
 */
import type { Project } from '../core/project';
import { hasSound, withoutSound } from '../core/tools';
import { layerName } from './choosing';

const KEY = 'cutup muted';

export interface Muting {
  has(layer: string): boolean;
  set(layer: string, is: boolean): void;
  /** Goes on with what was muted of the project that is open, by its id where it is kept. */
  open(project: string): void;
  /** The project as it is to be heard here. */
  heard(project: Project): Project;
  /** What those that are muted are called, of which something would be heard. */
  names(project: Project): readonly string[];
}

export function createMuting(changed: () => void): Muting {
  let muted: ReadonlySet<string> = new Set();
  let of = '';
  const mutedIn = ({ layers }: Project) => layers.filter(({ id }) => muted.has(id));
  const put = (next: ReadonlySet<string>) => {
    muted = next;
    changed();
  };
  return {
    has: (layer) => muted.has(layer),
    set(layer, is) {
      if (is === muted.has(layer)) return;
      const next = new Set(muted);
      if (is) next.add(layer);
      else next.delete(layer);
      put(next);
      try {
        if (next.size) localStorage.setItem(KEY, JSON.stringify({ of, layers: [...next] }));
        else localStorage.removeItem(KEY);
      } catch {
        // Then it is only so until the page is closed.
      }
    },
    open(project) {
      of = project;
      try {
        const was = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { of?: unknown; layers?: unknown } | null;
        if (was?.of !== of || !Array.isArray(was.layers)) return;
        put(new Set(was.layers.filter((one): one is string => typeof one === 'string')));
      } catch {
        // What is remembered is damaged, and all is heard.
      }
    },
    heard: (project) =>
      withoutSound(
        project,
        mutedIn(project).map(({ id }) => id),
      ),
    names: (project) =>
      mutedIn(project)
        .filter((layer) => hasSound(project, layer))
        .map(({ id }) => layerName(project, id)),
  };
}
