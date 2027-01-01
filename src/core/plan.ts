/**
 * The plan of a video: a hook, the title, chapters, a close and the credits, and how each of them stands. What a shot is for is
 * said of the shot itself, so that the script and the timeline cannot differ, and all the rest is worked out here. It only
 * ever says what is there and what could be: nothing is kept from anybody by it.
 */
import { cardsIn, isTitleOf, CLOSING } from './cards';
import { endOf, lengthOf, MOST_SHOTS, RATE, type Item, type Project, type Shot, type Spared } from './project';
import { outlineOf } from './outline';
import type { Planned, PlannedKind } from './pack';
import { asChapter, asPart, beginning, lifted, placedIn, runs, withScript } from './script';
import { lineUp, LONGEST_TITLE, mainOf } from './shots';

export type Kind = PlannedKind;
/** What each is for, where nobody has said what goes in it. */
export const KINDS: Readonly<Record<Kind, { readonly name: string; readonly hint: string; readonly words: string }>> = {
  hook: { name: 'Hook', hint: 'The most surprising thing', words: 'Say the most surprising thing first, before anybody knows what the video is called.' },
  title: { name: 'Title', hint: 'What it is called', words: 'What the video is called, for no longer than it takes to read.' },
  chapter: { name: 'Chapter', hint: 'One thing', words: 'One thing in each. A new one gives whoever watches a reason to stay.' },
  close: { name: 'Close', hint: 'A question, or what to do', words: 'What is to be remembered, or a question that is easy to answer.' },
  credits: { name: 'Credits', hint: 'Who made it', words: 'Who made it, and where to find more.' },
}; // prettier-ignore
/** It is said to be long once it is longer than it was to be by more than this. */
const OVER = 1.25;

export interface Section {
  /** The kind of it, or of a chapter the shot it begins with, or `chapter 2` where nothing is in it yet. */
  readonly id: string;
  readonly kind: Kind;
  readonly name: string;
  readonly shots: readonly Shot[];
  /** Where it is in the video, in frames, in as many stretches as it is in. None where nothing of it is there. */
  readonly spans: readonly Span[];
  /** How long it is there, or about how long its words take to say, in seconds. */
  readonly seconds: number;
  readonly long: boolean;
  /** What the plan says goes in it, in its own words where it has any. */
  readonly hint: string;
  /** About how long it is to be, in words. Nothing for a chapter past those of the plan. */
  readonly best: string;
  /** Where it is in the plan, in frames, whatever is on the timeline. Nothing where it is past that. */
  readonly due?: Span;
}
export interface Span {
  readonly from: number;
  readonly to: number;
}

export const isPart = (one: Shot, kind: Kind): boolean => (one.part ?? 'chapter') === kind;
const nameOf = (called: string | undefined, i: number, planned?: Planned) => called?.trim() || planned?.name || `Chapter ${i + 1}`; // prettier-ignore

/** The shots of each chapter, in order. */
export function chaptersOf({ script = [] }: Project): readonly (readonly Shot[])[] {
  const all: Shot[][] = [];
  for (const shot of script) {
    if (shot.part) continue;
    if (!all.length || shot.chapter !== undefined) all.push([shot]);
    else all.at(-1)!.push(shot);
  }
  return all;
}

/**
 * All of the plan that a video goes by, in its order, with how the video stands to each part of it, and after its chapters those
 * that the video has more. What is left out of the plan, or is to be done without, is there only where the video has it.
 */
export function planOf(project: Project): readonly Section[] {
  const { script = [], without = [] } = project;
  const outline = outlineOf(project);
  const chapters = chaptersOf(project);
  const drafts: { id: string; kind: Kind; name: string; shots: readonly Shot[]; planned?: Planned }[] = [];
  const draft = (id: string, kind: Kind, name: string, shots: readonly Shot[], planned?: Planned) =>
    drafts.push({ id, kind, name, shots, ...(planned ? { planned } : {}) });
  const plannedAs = (kind: Kind) => outline.find((one) => one.kind === kind);
  const plain = (kind: 'hook' | 'close') => {
    const [shots, planned] = [script.filter(({ part }) => part === kind), plannedAs(kind)];
    if (shots.length || (planned && !without.includes(kind))) draft(kind, kind, planned?.name || KINDS[kind].name, shots, planned); // prettier-ignore
  };
  const pictures = project.layers.filter(({ kind }) => kind === 'picture').flatMap(({ items }) => items);
  const card = (kind: 'title' | 'credits', styles: readonly string[]) => {
    const there = pictures.some(({ what }) => styles.some((style) => isTitleOf(what, style)));
    const planned = plannedAs(kind);
    if (there || (planned && cardsIn(project).includes(kind))) draft(kind, kind, planned?.name || KINDS[kind].name, [], planned); // prettier-ignore
  };
  plain('hook');
  card('title', ['title']);
  const planned = outline.filter(({ kind }) => kind === 'chapter');
  // One is always there where there is a video, for what is of no shot.
  const many = Math.max(chapters.length, planned.length, lengthOf(project) ? 1 : 0);
  for (let i = 0; i < many; i++) {
    const shots = chapters[i] ?? [];
    draft(shots[0]?.id ?? `chapter ${i + 1}`, 'chapter', nameOf(shots[0]?.chapter, i, planned[i]), shots, planned[i]);
  }
  plain('close');
  card('credits', CLOSING);

  const spans = spansOf(project, drafts);
  let at = 0;
  return drafts.map(({ planned, ...one }) => {
    const its = spans.get(one.id) ?? [];
    const frames = its.reduce((sum, { from, to }) => sum + to - from, 0);
    const seconds = its.length ? frames / RATE : runs(one.shots);
    const due = planned && { from: at, to: (at += planned.seconds * RATE) };
    return {
      ...one,
      ...{ spans: its, seconds, long: !!planned && !isCard(one.kind) && Math.round(seconds) > planned.seconds * OVER },
      ...{ hint: planned?.says || KINDS[one.kind].hint, best: planned ? about(planned.seconds) : '' },
      ...(due ? { due } : {}),
    };
  });
}
const about = (seconds: number) => `about ${seconds} second${seconds === 1 ? '' : 's'}`;
const isCard = (kind: Kind) => kind === 'title' || kind === 'credits';

/** Where each of them is, by what is on the timeline: each up to where the next begins, so that a transition is of one alone. */
function spansOf(project: Project, all: readonly { id: string; kind: Kind; shots: readonly Shot[] }[]) {
  const of = new Map(all.flatMap(({ id, shots }) => shots.map((shot) => [shot.id, id] as const)));
  const [body, main] = [all.find(({ kind }) => kind === 'chapter')?.id ?? '', mainOf(project)?.items ?? []];
  const seen = new Set(main.map(({ shot }) => shot));
  // What is said over nothing is there too.
  const heard = project.layers.flatMap(({ kind, items }) => kind === 'sound' ? items.filter(({ shot }) => of.has(shot ?? '') && !seen.has(shot)) : []); // prettier-ignore
  const spans = new Map<string, Span[]>();
  const items = [...main, ...heard].sort((a, b) => a.at - b.at);
  let before: string | undefined;
  /** What the last chapter, hook or close was, which goes on after a card in the middle of it. */
  let last = body;
  items.forEach((item, i) => {
    const id = partOf(item) ?? of.get(item.shot ?? '') ?? last;
    if (id !== 'title' && id !== 'credits') last = id;
    else if (id === 'title') last = body;
    const next = items[i + 1];
    const to = next ? Math.max(item.at, Math.min(endOf(item), next.at)) : endOf(item);
    // One that is all spent in becoming the next is not seen by itself.
    if (to === item.at) return;
    const its = spans.get(id) ?? [];
    const held = before === id ? its.pop() : undefined;
    spans.set(id, [...its, { from: held?.from ?? item.at, to }]);
    before = id;
  });
  return spans;
}
function partOf({ what }: Item): string | undefined {
  if (isTitleOf(what, 'title')) return 'title';
  return CLOSING.some((style) => isTitleOf(what, style)) ? 'credits' : undefined;
}

/**
 * The next project with its video in the order of the script again, where that before it was. One that somebody has laid out
 * otherwise is not moved about.
 */
export const keptInLine = (project: Project, next: Project): Project =>
  next !== project && lineUp(project, { cards: false }) === project ? lineUp(next, { cards: false }) : next;

/** Where the shots of a part end in a script. */
const endOfPart = (all: readonly Shot[], kind: 'hook' | 'chapter' | 'close') =>
  kind === 'close' ? all.length : all.filter((one) => one.part === 'hook' || (kind === 'chapter' && !one.part)).length;
const partFor = (kind: 'hook' | 'chapter' | 'close') => (kind === 'chapter' ? undefined : kind);
/** That it is to be without one is over as soon as it has one. */
function having(project: Project, kind: Kind): Project {
  return kind === 'hook' || kind === 'close' ? spare(project, kind, false) : project;
}

/**
 * Writes something new for a part of the plan, after what there is of it. A chapter is one more, or the one of this number from 1,
 * where those before it that have nothing yet are begun as well, or it would be one of them. It is `idOf` the project.
 */
export function addPart(project: Project, kind: 'hook' | 'chapter' | 'close', says = '', nth = 0): Project {
  const all = project.script ?? [];
  const many = kind === 'chapter' ? Math.max(1, nth - chaptersOf(project).length) : 1;
  if (all.length + many > MOST_SHOTS) return project;
  const part = partFor(kind);
  let next = project;
  for (let i = 1; i <= many; i++) {
    const script = next.script ?? [];
    const more = kind === 'chapter' && script.some((one) => !one.part) ? { chapter: '' } : {};
    const made = next.made + 1;
    const shot = { id: `n${made}`, says: i === many ? says : '', sees: '', ...(part ? { part } : {}), ...more };
    next = withScript({ ...next, made }, placedIn(script, endOfPart(script, kind), shot));
  }
  return having(next, kind);
}
/** Has a shot be of a part of the plan, and be where that is in the script. In the chapters it is as near to where it was as goes. */
export function setPart(project: Project, id: string, kind: 'hook' | 'chapter' | 'close'): Project {
  const all = project.script ?? [];
  const i = all.findIndex((one) => one.id === id);
  if (i < 0 || isPart(all[i]!, kind)) return project;
  const [one, left] = lifted(all, i);
  const at = kind === 'chapter' && one.part === 'hook' ? endOfPart(left, 'hook') : endOfPart(left, kind);
  const next = having(withScript(project, placedIn(left, at, asPart(one, partFor(kind)))), kind);
  return keptInLine(project, titledAfter(project, next));
}
/**
 * With a title that says how the script went on after its hook do so still, where the hook is another by now. Its own words
 * would be read again right after they were said. One that somebody has written says something else, and is left alone. An empty
 * one waits for the script to say something, and where that is still to be written anew, for what comes first in it.
 */
export function titledAfter(before: Project, next: Project): Project {
  const [was = '', now] = [before, next].map(({ script = [] }) => {
    const all = script.filter(({ part }) => part !== 'hook');
    const waits = all.findIndex(({ like }) => like);
    return beginning(waits < 0 ? all : all.slice(0, waits));
  });
  if (!now || was === now || now.length > LONGEST_TITLE) return next;
  const says = ({ what }: Item) => isTitleOf(what, 'title') && what.kind === 'title' && what.text === was;
  if (!next.layers.some(({ items }) => items.some(says))) return next;
  const retitled = (item: Item): Item =>
    says(item) && item.what.kind === 'title' ? { ...item, what: { ...item.what, text: now } } : item;
  return { ...next, layers: next.layers.map((layer) => ({ ...layer, items: layer.items.map(retitled) })) };
}

const change = (project: Project, id: string, by: (shot: Shot) => Shot): Project => {
  const all = project.script ?? [];
  const i = all.findIndex((one) => one.id === id);
  if (i < 0 || all[i]!.part) return project;
  const next = by(all[i]!);
  return next.chapter === all[i]!.chapter ? project : withScript(project, all.with(i, next));
};
/** Has a chapter begin with a shot, or be called something. */
export const setChapter = (project: Project, id: string, name = ''): Project =>
  change(project, id, (shot) => asChapter(shot, name));
/** Has a chapter go on from the one before it. The first of them only loses its name. */
export const joinChapter = (project: Project, id: string): Project =>
  change(project, id, (shot) => asChapter(shot, undefined));

/** Says that it is to do without a part of the plan, or not. One that is there stays, and so it is not. */
export function spare(project: Project, part: Spared, is: boolean): Project {
  const { without = [], ...rest } = project;
  if (without.includes(part) === is || (is && project.script?.some((one) => one.part === part))) return project;
  const next = is ? [...without, part].sort((a, b) => b.localeCompare(a)) : without.filter((one) => one !== part);
  return { ...rest, ...(next.length ? { without: next } : {}) };
}
