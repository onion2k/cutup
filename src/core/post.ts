/**
 * The words that go beside a video where it is posted, set out from its script: for LinkedIn what is said, and for YouTube a
 * title before that and the times of the chapters after it. Nothing here writes a word of its own, so that whatever stands in
 * a post was said by whoever wrote the script or the plan. Once somebody has changed one it is theirs, and the script is no
 * longer asked.
 */
import { isTitleOf } from './cards';
import { chaptersOf, KINDS, planOf } from './plan';
import {
  cutShort,
  lengthOf,
  LONGEST_NAME,
  LONGEST_POST,
  RATE,
  type PostPlace,
  type Project,
  type Shot,
} from './project';
import { beginning, runs } from './script';

export { LONGEST_POST };
/** What each place has room for, in letters, by its own account. */
export const ROOM = { linkedin: 3000, title: 100, youtube: 5000 } as const;
/** About how many letters LinkedIn shows on a phone before "see more", by what others measured. */
export const SEEN_FIRST = 140;
export const POST_PLACES: Readonly<Record<PostPlace, string>> = { linkedin: 'LinkedIn', youtube: 'YouTube' };
/** How short a chapter can be, in seconds, and how few there can be, or YouTube shows none of them. */
const [BRIEFEST, FEWEST] = [10, 3];

const inLine = (text: string) => text.replace(/\s+/g, ' ').trim();
/** What is said in these shots, as one paragraph. */
const paragraph = (shots: readonly Shot[]) =>
  shots
    .map(({ says }) => says.trim().replace(/\s*\n\s*/g, '\n'))
    .filter(Boolean)
    .join(' ');
const apart = (...parts: readonly string[]) => parts.filter(Boolean).join('\n\n');

/** What the video is called: by its title, or by how its script goes on after the hook, as a title does by itself. */
function titleOf({ layers, script = [] }: Project): string {
  const cards = layers
    .flatMap(({ items }) => items)
    .flatMap(({ at, what }) =>
      what.kind === 'title' && isTitleOf(what, 'title') ? [{ at, text: inLine(what.text) }] : [],
    ) // prettier-ignore
    .filter(({ text }) => text)
    .sort((a, b) => a.at - b.at);
  return cards[0]?.text ?? beginning(script.filter(({ part }) => part !== 'hook')) ?? beginning(script) ?? '';
}

const clock = (seconds: number) => [Math.floor(seconds / 60), seconds % 60].map((one) => String(one).padStart(2, '0')).join(':'); // prettier-ignore
/** The times of the chapters, a line to each, as YouTube reads them out of a description, or why there are none. */
export function chapterTimes(project: Project): { readonly lines: readonly string[]; readonly why?: string } {
  const none = (why: string) => ({ lines: [], why: `There are no chapter times${why}` });
  if (!lengthOf(project)) return none(' yet, as nothing is on the timeline.');
  const all = planOf(project)
    .filter(({ kind, spans }) => kind === 'chapter' && spans.length)
    .map(({ name, shots, spans }) => {
      // One that nobody has named goes by how it begins, which says more than its number.
      const begins = /^Chapter \d+$/.test(name) ? beginning(shots) : undefined;
      return { name: begins && begins.length <= LONGEST_NAME ? begins : inLine(name), at: Math.floor(spans[0]!.from / RATE) }; // prettier-ignore
    })
    .sort((a, b) => a.at - b.at);
  if (all[0]?.at !== 0) all.unshift({ name: titleOf(project) || KINDS.title.name, at: 0 });
  if (all.length < FEWEST) return none(`: YouTube wants three chapters or more, and there ${all.length === 1 ? 'is' : 'are'} ${all.length}.`); // prettier-ignore
  const ends = [...all.slice(1).map(({ at }) => at), Math.floor(lengthOf(project) / RATE)];
  const brief = all.findIndex(({ at }, i) => ends[i]! - at < BRIEFEST);
  if (brief >= 0) return none(`: YouTube wants ${BRIEFEST} seconds or more for each, and “${all[brief]!.name}” has ${ends[brief]! - all[brief]!.at}.`); // prettier-ignore
  return { lines: all.map(({ name, at }) => `${clock(at)} ${name}`) };
}

/** The post as the script has it, and whether some was left off as there is no room for it, which the times never are. */
function setOut(project: Project, place: PostPlace): { readonly text: string; readonly cut: boolean } {
  const { script = [] } = project;
  const of = (part: Shot['part']) => paragraph(script.filter((one) => one.part === part));
  const words = apart(of('hook'), ...chaptersOf(project).map(paragraph), of('close'));
  if (place === 'linkedin') return { text: cutShort(words, LONGEST_POST), cut: words.length > LONGEST_POST };
  const title = titleOf(project);
  const times = title || words ? chapterTimes(project).lines.join('\n') : '';
  const [all, room] = [apart(title, words), LONGEST_POST - (times ? times.length + 2 : 0)];
  return { text: apart(cutShort(all, room), times), cut: all.length > room };
}
export const postOf = (project: Project, place: PostPlace): string => setOut(project, place).text;
export const isCut = (project: Project, place: PostPlace): boolean => setOut(project, place).cut;

/** The post as it is: what somebody made of it, or what the script says. */
export function postFor(project: Project, place: PostPlace): { readonly text: string; readonly own: boolean } {
  const own = project.post?.[place];
  return own === undefined ? { text: postOf(project, place), own: false } : { text: own, own: true };
}
/** Has it say something else, or go by the script again where nothing is given, or the same as that. */
export function putPost(project: Project, place: PostPlace, says: string | undefined): Project {
  const text = says === undefined ? undefined : cutShort(says, LONGEST_POST);
  const own = text === postOf(project, place) ? undefined : text;
  if (own === project.post?.[place]) return project;
  const { post = {}, ...rest } = project;
  const all = { linkedin: post.linkedin, youtube: post.youtube, [place]: own };
  const left = Object.fromEntries(Object.entries(all).filter(([, one]) => one !== undefined));
  return { ...rest, ...(Object.keys(left).length ? { post: left } : {}) };
}

/** Whether a description that somebody changed says other times than the chapters have by now. One with none says nothing wrong. */
export function isBehind(project: Project, text: string): boolean {
  const timesIn = (lines: readonly string[]) => lines.flatMap((one) => /^\s*(\d{1,2}:\d\d)\s/.exec(one)?.[1] ?? []);
  const had = timesIn(text.split('\n'));
  return had.length > 0 && had.join() !== timesIn(chapterTimes(project).lines).join();
}
/** YouTube has a box for the title and another for the rest, so the first line is known from what is after it. */
export function partsOf(text: string): { readonly title: string; readonly rest: string } {
  const [title = '', ...rest] = text.trim().split('\n');
  return { title: title.trim(), rest: rest.join('\n').trim() };
}
/** How many letters there are of how many, and whether that is too many anywhere. */
export function countOf(place: PostPlace, text: string): { readonly words: string; readonly over: boolean } {
  let over = false;
  const of = ({ length }: string, most: number, unit = '') => {
    const more = length - most;
    if (more > 0) over = true;
    return `${length.toLocaleString('en')} of ${most.toLocaleString('en')}${unit}${more > 0 ? `, which is ${more.toLocaleString('en')} too many for ${POST_PLACES[place]}` : ''}.`; // prettier-ignore
  };
  if (place === 'linkedin') return { words: of(text, ROOM.linkedin, ' letters'), over };
  const { title, rest } = partsOf(text);
  return { words: `Title: ${of(title, ROOM.title, ' letters')} Description: ${of(rest, ROOM.youtube)}`, over };
}

/** Whether there is anything to post at all. */
export const hasPost = (project: Project): boolean => project.post !== undefined || runs(project.script ?? []) > 0;
