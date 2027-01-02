/** Puts a frame round a clip, changes it and takes it off. The clip goes to a part of the video with it, unless it is in one already. */
import { findItem, put, without } from './edits';
import { addressed, isMount, isOwn } from './mounts';
import { canLayOut, inFrame, inPane, layoutOf } from './panes';
import { type Item, type MountKind, type Project } from './project';

const written = (project: Project, item: Item): Project => {
  const { layer, items } = findItem(project, item.id)!;
  return put(project, { [layer.id]: items.map((one) => (one.id === item.id ? item : one)) });
};
/** Why there can be none, or nothing where there can. */
export function whyNoMount(project: Project, id: string): string | undefined {
  const found = findItem(project, id);
  if (!found || found.layer.kind !== 'picture' || !canLayOut(found.item)) return 'Only a clip or a picture can have a frame round it.'; // prettier-ignore
  return !found.item.mount && layoutOf(project, id) === 'reveal' ? 'One that is before and after cannot have a frame round it.' : undefined; // prettier-ignore
}
export function setMount(project: Project, id: string, kind: MountKind | 'none'): Project {
  if (whyNoMount(project, id) || (kind !== 'none' && !isMount(kind))) return project;
  const { item } = findItem(project, id)!;
  if (kind === (item.mount?.kind ?? 'none')) return project;
  if (kind !== 'none') return written(project, inFrame(project, { ...item, mount: { ...item.mount, kind } }));
  const bare = without(item, 'mount');
  // What somebody has put elsewhere stays there, and what came with the frame goes with it. Its effects stay, whatever they are of.
  return written(
    project,
    Object.values(item.panes!).every(isOwn)
      ? { ...inPane(project, bare, undefined, true), effects: item.effects }
      : bare,
  );
}
/** What stands in the address of a browser, or nothing. Of any other frame there is none to say. */
export function setAddress(project: Project, id: string, text: string): Project {
  const item = findItem(project, id)?.item;
  const says = addressed(text);
  if (item?.mount?.kind !== 'browser' || says === (item.mount.says ?? '')) return project;
  return written(project, { ...item, mount: { kind: item.mount.kind, ...(says ? { says } : {}) } });
}
