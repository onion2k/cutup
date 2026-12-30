/** Projects set up for a test, with what is on a layer written down in one line. */
import { add, addMedia, findItem, idOf, move, setJoin, trimEnd } from '../src/core/edits';
import { newProject, type Project } from '../src/core/project';

/** A project with a video of ten seconds that is heard, one of two that is not, an image and a song of a minute. */
export function files() {
  let project = newProject();
  const ids: string[] = [];
  const file = (kind: 'video' | 'image' | 'sound', seconds: number, heard: boolean) => {
    project = addMedia(project, { kind, name: kind, lasts: seconds * 3000, width: 1920, height: 1080, heard });
    ids.push(idOf(project));
  };
  file('video', 10, true);
  file('video', 2, false);
  file('image', 0, false);
  file('sound', 60, true);
  const [long, short, image, song] = ids as [string, string, string, string];
  return { project, long, short, image, song };
}

/** The picture layer of a new project, and its sound layer. */
export const PICTURES = 'n2';
export const SOUNDS = 'n1';

/** Images on the picture layer, each from one frame up to another, and their ids. */
export function laid(...spans: readonly (readonly [number, number])[]) {
  const { image, ...rest } = files();
  let { project } = rest;
  const ids = spans.map(([at, end]) => {
    project = add(project, PICTURES, { media: image }, 8000);
    const id = idOf(project);
    project = trimEnd(project, id, findItem(project, id)!.item.at + end - at);
    const items = findItem(project, id)!.items;
    const before = items.at(-2);
    project = move(project, id, before ? before.at + before.lasts : 0);
    // Laid beside the last and then put where it is to be, over it or away from it.
    if (before && at < before.at + before.lasts) project = setJoin(project, id, before.at + before.lasts - at);
    else project = move(project, id, at);
    return id;
  });
  return { project, ids };
}

/** Each item as `from-to`, in order. */
export const line = (project: Project, layer = PICTURES) =>
  project.layers
    .find(({ id }) => id === layer)!
    .items.map(({ at, lasts }) => `${at}-${at + lasts}`)
    .join(' ');
