/**
 * What is said and seen in a video, shot by shot, written before anything is filmed. As in `edits.ts`, each change is a
 * function from one project to a new one, and what cannot be done gives back the very same project. No words are ever lost
 * by one: where there is no room for all of them, nothing is changed.
 */
import { cutShort, LONGEST_SAID, MOST_SHOTS, type Project, type Shot } from './project';

/** How fast somebody is taken to read aloud, and how long they stop for at the end of a sentence. Both are guesses. */
export const WORDS_A_MINUTE = 150;
const PAUSE = 0.4;

type Words = Partial<Omit<Shot, 'id'>>;

/** The project with this for its script, which is not there at all where it has no shots. */
function put(project: Project, script: readonly Shot[]): Project {
  if (script.length) return { ...project, script };
  const next: { script?: unknown } & Omit<Project, 'script'> = { ...project };
  delete next.script;
  return next as Project;
}
const shotsOf = ({ script = [] }: Project) => script;
/** A text up to a place and from another on, neither of which is in the middle of a letter that is made of two. */
function around(text: string, from: number, to: number): [string, string] {
  const whole = (at: number) => (/^[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(text.slice(Math.max(0, at - 1))) && at > 0 ? at - 1 : at); // prettier-ignore
  return [text.slice(0, whole(from)), text.slice(whole(to))];
}
const joined = (...all: readonly string[]) => all.filter(Boolean).join(' ');

/** Puts one after another, or at the end. It is `idOf` the project that comes of it. */
export function addShot(project: Project, { says = '', sees = '' }: Words = {}, after?: string): Project {
  const all = shotsOf(project);
  if (all.length >= MOST_SHOTS) return project;
  const i = all.findIndex(({ id }) => id === after);
  const made = project.made + 1;
  const shot = { id: `n${made}`, says: cutShort(says, LONGEST_SAID), sees: cutShort(sees, LONGEST_SAID) };
  return put({ ...project, made }, all.toSpliced(i < 0 ? all.length : i + 1, 0, shot));
}

export function changeShot(project: Project, id: string, changes: Words): Project {
  const all = shotsOf(project);
  const shot = all.find((one) => one.id === id);
  if (!shot) return project;
  const says = cutShort(changes.says ?? shot.says, LONGEST_SAID);
  const sees = cutShort(changes.sees ?? shot.sees, LONGEST_SAID);
  if (says === shot.says && sees === shot.sees) return project;
  return put(project, all.map((one) => (one === shot ? { id, says, sees } : one))); // prettier-ignore
}

/** Puts a shot so many from the first. */
export function moveShot(project: Project, id: string, to: number): Project {
  const all = shotsOf(project);
  const from = all.findIndex((one) => one.id === id);
  const place = Math.max(0, Math.min(all.length - 1, Math.round(to)));
  if (from < 0 || place === from) return project;
  return put(project, all.toSpliced(from, 1).toSpliced(place, 0, all[from]!));
}

/** What was filmed for it stays where it is, and is of no shot that there is. */
export function removeShot(project: Project, id: string): Project {
  const all = shotsOf(project);
  const left = all.filter((one) => one.id !== id);
  return left.length === all.length ? project : put(project, left);
}

/** Has another shot begin at a place in what is said, without the words up to `to`. What is seen stays with the first words. */
export function splitShot(project: Project, id: string, at: number, to = at): Project {
  const all = shotsOf(project);
  const i = all.findIndex((one) => one.id === id);
  const shot = all[i];
  if (!shot || all.length >= MOST_SHOTS) return project;
  const [first, last] = around(shot.says, at, to);
  const [before, after] = [first.trimEnd(), last.trimStart()];
  const made = project.made + 1;
  const other = { id: `n${made}`, sees: '' };
  // At its very start it is an empty one that is put before it.
  const two =
    !before && after
      ? [
          { ...other, says: '' },
          { ...shot, says: after },
        ]
      : [
          { ...shot, says: before },
          { ...other, says: after },
        ];
  return put({ ...project, made }, all.toSpliced(i, 1, ...two));
}

/** Makes a shot one with that before it, and what was filmed for either is of both. */
export function joinShot(project: Project, id: string): Project {
  const all = shotsOf(project);
  const i = all.findIndex((one) => one.id === id);
  const [before, shot] = [all[i - 1], all[i]];
  if (!before || !shot) return project;
  const [says, sees] = [joined(before.says, shot.says), joined(before.sees, shot.sees)];
  if (Math.max(says.length, sees.length) > LONGEST_SAID) return project;
  const layers = project.layers.map((layer) =>
    layer.items.some((item) => item.shot === id)
      ? { ...layer, items: layer.items.map((item) => (item.shot === id ? { ...item, shot: before.id } : item)) }
      : layer,
  );
  return put({ ...project, layers }, all.toSpliced(i - 1, 2, { id: before.id, says, sees }));
}

/** Text as the shots it is: one for each part that has an empty line after it. */
export const partsOf = (text: string): string[] =>
  text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);

/** In as many as it takes for each to go in a shot, between words where there are any. */
function inShots(text: string): string[] {
  const all: string[] = [];
  let left = text.trim();
  while (left.length > LONGEST_SAID) {
    const space = left.slice(0, LONGEST_SAID + 1).search(/\s\S*$/);
    const first = space > 0 ? left.slice(0, space) : cutShort(left, LONGEST_SAID);
    all.push(first.trimEnd());
    left = left.slice(first.length).trimStart();
  }
  return [...all, left];
}

/** Puts text in what is said, in place of the words from one place up to another. Each of its parts is a shot. */
export function pasteShots(project: Project, id: string, from: number, to: number, text: string): Project {
  const all = shotsOf(project);
  const i = all.findIndex((one) => one.id === id);
  const shot = all[i];
  const parts = partsOf(text);
  if (!shot || !parts.length) return project;
  const [before, after] = around(shot.says, from, to);
  parts[0] = before + parts[0]!;
  parts.push(parts.pop()! + after);
  const [first, ...rest] = parts.flatMap(inShots);
  if (all.length + rest.length > MOST_SHOTS) return project;
  const { made } = project;
  const more = rest.map((says, k) => ({ id: `n${made + 1 + k}`, says, sees: '' }));
  return put({ ...project, made: made + more.length }, all.toSpliced(i, 1, { ...shot, says: first! }, ...more));
}

/** About how long it takes to say, in seconds. Of a shot in which nothing is said nothing is known, and it counts for none. */
export function runs(script: readonly Shot[]): number {
  return script.reduce((sum, { says }) => {
    const words = says.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
    const stops = says.match(/[.!?…]+(?=["'”’)\]]*(\s|$))/g)?.length ?? 0;
    return sum + (words * 60) / WORDS_A_MINUTE + stops * PAUSE;
  }, 0);
}

/** The first sentence or line that is said, without its full stop, or nothing where nothing is. */
export function beginning(script: readonly Shot[] = []): string | undefined {
  const first = script.map(({ says }) => /[^\n.!?…]*[^\s.!?…][^\n.!?…]*/.exec(says)?.[0]).find(Boolean);
  return first?.replace(/\s+/g, ' ').trim();
}
