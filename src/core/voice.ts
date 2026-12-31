/**
 * What the shots of a script say, as sounds on the timeline: which there are, where one goes, and what is still to be read.
 * All of them are on one layer, in the order they are heard, and none is ever over another, or two would talk at once.
 */
import { addLayer, put, removeMedia } from './edits';
import {
  endOf,
  footageOf,
  USUAL_PLACE,
  type Item,
  type Layer,
  type Media,
  type Project,
  type Shot,
  type Voice,
} from './project';

/** Who says what somebody recorded. */
export const ME = 'me';
/** How long it is quiet between two shots, in frames, about as long as after a sentence. */
export const QUIET = 12;

const mediaOf = ({ media }: Project, { what }: Item): Media | undefined =>
  what.kind === 'sound' ? media.find(({ id }) => id === what.media) : undefined;
/** Music that was laid by a shot is none of these. */
export const isVoice = (project: Project, item: Item) => item.shot !== undefined && !!mediaOf(project, item)?.voice;

interface Voiced {
  readonly layer: Layer;
  /** More than one where it was cut. */
  readonly items: readonly Item[];
  readonly media: Media;
}
/** What is heard for a shot, by the first of it. */
export function voiceOf(project: Project, shot: string): Voiced | undefined {
  for (const layer of project.layers) {
    const items = layer.items.filter((one) => one.shot === shot && isVoice(project, one));
    if (items[0]) return { layer, items, media: mediaOf(project, items[0])! };
  }
  return undefined;
}

export const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
/** Whether these are the words that were said. How they are spaced is not heard. */
export const isSaid = ({ says }: Shot, { parts }: Voice): boolean =>
  plain(says) === plain(parts.map((one) => one.says).join(' '));
/** Whether there is anything in it to say: a letter or a number. */
export const speaks = ({ says }: Shot): boolean => HEARD.test(says);
const HEARD = /[\p{L}\p{N}]/u;

/** Whether what was filmed for a shot is heard itself, so that a voice would talk over it. */
export const speaksItself = ({ layers, media }: Project, shot: string): boolean =>
  layers.some(({ items }) =>
    items.some((one) => {
      if (one.shot !== shot || one.volume === 0 || !('speed' in one.what)) return false;
      const { media: its } = one.what;
      return media.some(({ id, kind, heard }) => id === its && kind === 'video' && heard);
    }),
  );
/**
 * The shots that a voice is still to read. What somebody recorded is left as it is, even where the words changed since, and
 * so is a shot whose clip is heard, or two would talk at once.
 */
export const unread = (project: Project): readonly Shot[] =>
  (project.script ?? []).filter((shot) => {
    const voice = voiceOf(project, shot.id)?.media.voice;
    return speaks(shot) && (voice ? voice.by !== ME && !isSaid(shot, voice) : !speaksItself(project, shot.id));
  });

/** What has a full stop after it and does not end a sentence. */
const SHORT = /(^|[\s("“‘'])(\p{Lu}|(\p{L}\.)+\p{L}|Mrs?|Ms|Dr|St|Jr|Sr|Prof|Rev|Gen|Capt|Lt|Sgt|Mt|vs|etc|Inc|Ltd|Co|Corp|No|e\.g|i\.e)\.$/u; // prettier-ignore
/** Text as what is read in one go: sentences, and lines. One that has nothing in it to say goes with another. */
export function sentencesOf(text: string): string[] {
  const all: string[] = [];
  for (const line of text.split(/\n+/)) {
    let more = false;
    for (const one of line.split(/(?<=[.!?…]["”’')\]]*)\s+/)) {
      const part = plain(one);
      if (!part) continue;
      const last = all.at(-1);
      if (last !== undefined && ((more && SHORT.test(last)) || !HEARD.test(part) || !HEARD.test(last)))
        all.push(`${all.pop()!} ${part}`); // prettier-ignore
      else all.push(part);
      more = true;
    }
  }
  return all;
}

/**
 * Has a file that is in the project already be what is heard for a shot. It begins where the one it takes the place of did, or
 * after the shots before it and no sooner than what is shown of its own, or, where nothing is, than what is shown of them has
 * ended. What is after it makes way only as far as it must.
 */
export function voiced(project: Project, shot: string, media: string, voice: Voice): Project {
  const script = project.script ?? [];
  const i = script.findIndex(({ id }) => id === shot);
  const file = project.media.find(({ id }) => id === media);
  if (i < 0 || file?.kind !== 'sound' || !file.heard) return project;
  const was = voiceOf(project, shot);
  const from = was || hasRoom(project) ? project : addLayer(project, 'sound');
  const layer = was?.layer ?? hasRoom(from);
  if (!layer) return project;

  const left = layer.items.filter((one) => !was?.items.includes(one));
  const earlier = new Set(script.slice(0, i).map(({ id }) => id));
  const mine = (one: Item) => isVoice(from, one);
  const pictures = from.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items : []));
  const shown = pictures.filter((one) => one.shot === shot);
  let at =
    was?.items[0]!.at ??
    Math.max(
      0,
      ...left.filter((one) => mine(one) && earlier.has(one.shot!)).map((one) => endOf(one) + QUIET),
      ...(shown.length
        ? [Math.min(...shown.map((one) => one.at))]
        : pictures.filter((one) => earlier.has(one.shot!)).map(endOf)),
    );
  // Past whatever is there already as it begins.
  const before = left.filter((one) => one.at < at);
  const last = before.at(-1);
  if (last) at = Math.max(at, endOf(last) + (was || !mine(last) ? 0 : QUIET));
  const what = { kind: 'sound', media, from: 0, speed: 100 } as const;
  const lasts = footageOf(what, from.media);
  if (lasts < 1) return project;

  const made = from.made + 1;
  const item: Item = { id: `n${made}`, at, lasts, what, place: USUAL_PLACE, opacity: 1, volume: 1, effects: [], shot };
  const after = left.slice(before.length);
  const next = after[0];
  const by = next ? Math.max(0, at + lasts + (mine(next) ? QUIET : 0) - next.at) : 0;
  const moved = after.map((one) => (by ? { ...one, at: one.at + by } : one));
  const all = { ...from, made, media: from.media.map((one) => (one === file ? { ...one, voice } : one)) };
  const done = put(all, { [layer.id]: [...before, item, ...moved] });
  if (done === all) return project;
  return was && was.media.id !== media ? letGo(done, was.media.id) : done;
}
/** Without a voice that was read or recorded again. It is of no more use, unless it is heard elsewhere. */
export const letGo = (project: Project, id: string): Project =>
  project.layers.some(({ items }) => items.some(({ what }) => 'media' in what && what.media === id))
    ? project
    : removeMedia(project, id);
/** The layer that voices are on, or an empty one. */
function hasRoom(project: Project): Layer | undefined {
  const all = project.layers.filter(({ kind }) => kind === 'sound');
  return all.find(({ items }) => items.some((one) => isVoice(project, one))) ?? all.find(({ items }) => !items.length);
}
