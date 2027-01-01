/**
 * What doing something to all of a video comes to, in a few words: what is moved, what comes and goes, and how long the video
 * is then. It is worked out from the two projects alone, so it says what happens and not what was meant to, before it is done as
 * well as after.
 */
import { cardOf } from './cards';
import { lengthOf, RATE, type Item, type Media, type Project } from './project';

const some = (many: number, what: string) => `${many} ${what}${many === 1 ? '' : 's'}`;
const long = (frames: number) => `${(frames / RATE).toFixed(1)} s`;

interface Kinds {
  readonly clips: number;
  readonly voices: number;
  readonly sounds: number;
  readonly cards: number;
}
/** What is on the timeline, by id, with what anybody would call it. */
function known({ layers, media }: Project) {
  const files = new Map<string, Media>(media.map((one) => [one.id, one]));
  const kind = (item: Item, heard: boolean): keyof Kinds => {
    if (item.what.kind === 'title') return 'cards';
    if (!heard) return 'clips';
    return 'media' in item.what && files.get(item.what.media)?.voice ? 'voices' : 'sounds';
  };
  return new Map(
    layers.flatMap(({ kind: of, items }) =>
      items.map((item) => [item.id, { item, kind: kind(item, of === 'sound') }] as const),
    ),
  );
}
/** How many of each there are, as in "3 clips and 2 voices", or nothing where there are none. */
function counted(all: readonly (keyof Kinds)[]): string {
  const names = { clips: 'clip', voices: 'voice', sounds: 'sound', cards: 'card' } as const;
  const words = (['clips', 'voices', 'sounds', 'cards'] as const).flatMap((kind) => {
    const many = all.filter((one) => one === kind).length;
    return many ? [some(many, names[kind])] : [];
  });
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '');
}

/** How long the video is once something was done to it, where that is another length than before. */
export function lengthAfter(before: Project, after: Project): string {
  const [a, b] = [long(lengthOf(before)), long(lengthOf(after))];
  return a === b ? '' : ` It was ${a} long, and is ${b}.`;
}

/** What is different, a sentence each, or nothing where nothing is that anybody would see. */
export function outcomeOf(before: Project, after: Project): readonly string[] {
  const [was, is] = [known(before), known(after)];
  const came = [...is].filter(([id]) => !was.has(id)).map(([, one]) => one);
  const went = [...was].filter(([id]) => !is.has(id)).map(([, { kind }]) => kind);
  const both = [...is].flatMap(([id, one]) => (was.has(id) ? [{ ...one, old: was.get(id)!.item }] : []));
  const moved = counted(both.filter(({ item, old }) => item.at !== old.at).map(({ kind }) => kind));
  const held = counted(both.filter(({ item, old }) => item.lasts !== old.lasts).map(({ kind }) => kind));
  const one = (words: string) => /^1 \w+$/.test(words);
  const cards = came.flatMap(({ item }) => (item.what.kind === 'title' ? [cardOf(item.what, after.pack).name.toLowerCase()] : [])); // prettier-ignore
  const others = counted(came.flatMap(({ kind }) => (kind === 'cards' ? [] : [kind])));
  const gone = counted(went);
  const [a, b] = [lengthOf(before), lengthOf(after)];
  return [
    ...(moved ? [`${moved} ${one(moved) ? 'moves' : 'move'}.`] : []),
    ...(held ? [`${held} ${one(held) ? 'is' : 'are'} there for longer or shorter.`] : []),
    ...(cards.length ? [`Added: ${cards.join(' and ')}.`] : []),
    ...(others ? [`Added: ${others}.`] : []),
    ...(gone ? [`Taken out: ${gone}.`] : []),
    ...(moved || held || came.length || went.length
      ? [a === b ? `The video stays ${long(a)} long.` : `The video goes from ${long(a)} to ${long(b)}.`]
      : []),
  ];
}
