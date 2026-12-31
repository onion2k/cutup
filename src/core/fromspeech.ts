/**
 * Captions written down from what is heard, where nobody wrote a script. Which parts of which files are to be listened to, cut
 * where nobody speaks as no more than so much can be heard at once, and the words that come back made into captions, each there
 * while its words are said. What hears them is none of this: words come in with their times.
 */
import { putCaptions } from './captions';
import { putWords } from './following';
import { begun, piecesOf } from './fromscript';
import { MOST_CAPTIONS, PARTS, RATE, type Caption, type Item, type Project } from './project';
import { ME } from './voice';

/** Part of a file, in hundredths of a frame. */
export interface Stretch {
  readonly media: string;
  readonly from: number;
  readonly to: number;
}
/** A word, and when it is said in its stretch, in seconds. */
export interface Said {
  readonly says: string;
  readonly from: number;
  readonly to: number;
}
type Loud = (media: string) => ArrayLike<number> | undefined;

/** In a second of a file. */
const SECOND = RATE * PARTS;
/** How much is listened to on each side of what is on the timeline, so that no word is cut in half. */
const ROUND = SECOND / 2;
/** Parts of a file this near to each other are listened to as one, as a silence that was cut out leaves them. */
const NEAR = 3 * SECOND;
/** The most that is heard at once, and the least there is before a place to cut is looked for. */
const [MOST, LEAST] = [27 * SECOND, 15 * SECOND];
/** How many frames about a place are looked at for how quiet it is there. */
const ABOUT = 5;

/** A rest this long, in seconds, ends a caption. */
const REST = 0.7;
/** How long one stays after its last word, and the least it is there, where there is room, in seconds. */
const [AFTER, SHORTEST] = [0.3, 1];
/** Between two that are nearer than this there is no gap, which would be seen as a flicker, in seconds. */
const FLICKER = 0.5;

/** What captions can be written down from: all that is heard, but for music, and with its words known where a voice of ours read them. */
function speaking(project: Project): { readonly item: Item; readonly media: string; readonly known: boolean }[] {
  const files = new Map(project.media.map((one) => [one.id, one]));
  const silent = ({ volume }: Item) => (typeof volume === 'number' ? !(volume > 0) : volume.every(({ value }) => !(value > 0))); // prettier-ignore
  return project.layers.flatMap(({ items, under }) =>
    items.flatMap((item) => {
      const file = under === undefined && 'speed' in item.what ? files.get(item.what.media) : undefined;
      if (!file?.heard || silent(item)) return [];
      return [{ item, media: file.id, known: !!file.voice && file.voice.by !== ME }];
    }),
  );
}
/** The files that captions would be written down from. */
export const filesThatSpeak = (project: Project): readonly string[] => [
  ...new Set(speaking(project).map(({ media }) => media)),
];

/** Where it is quietest between two places, by how loud the file is at each frame, and halfway where that is not known. */
function quietest(loud: ArrayLike<number> | undefined, from: number, to: number): number {
  if (!loud) return Math.round((from + to) / 2);
  let [best, least] = [Math.round(to), Infinity];
  for (let frame = Math.ceil(from / PARTS); frame * PARTS <= to; frame++) {
    let sum = 0;
    for (let i = frame - ABOUT; i < frame + ABOUT; i++) sum += loud[i] ?? 0;
    // The last of those that are as quiet, so that there are as few stretches as there can be.
    if (sum <= least) [best, least] = [frame * PARTS, sum];
  }
  return best;
}

/** What is to be listened to: each part of a file that is heard once, in order, and none longer than can be heard at once. */
export function stretchesOf(project: Project, loud: Loud): readonly Stretch[] {
  const parts = new Map<string, { from: number; to: number }[]>();
  for (const { item, media, known } of speaking(project)) {
    if (known || !('speed' in item.what)) continue;
    const { from, speed } = item.what;
    const { lasts } = project.media.find(({ id }) => id === media)!;
    const its = { from: Math.max(0, from - ROUND), to: Math.min(lasts, from + item.lasts * speed + ROUND) }; // prettier-ignore
    if (its.to > its.from) parts.set(media, [...(parts.get(media) ?? []), its]);
  }
  return [...parts].flatMap(([media, all]) => {
    const whole: { from: number; to: number }[] = [];
    for (const one of all.sort((a, b) => a.from - b.from)) {
      const last = whole.at(-1);
      if (last && one.from - last.to <= NEAR) last.to = Math.max(last.to, one.to);
      else whole.push({ ...one });
    }
    return whole.flatMap(({ from, to }) => {
      const cut: Stretch[] = [];
      let at = from;
      while (to - at > MOST) {
        // Not so near its end that next to nothing is left over.
        const place = quietest(loud(media), at + LEAST, Math.min(at + MOST, to - 2 * SECOND));
        cut.push({ media, from: at, to: place });
        at = place;
      }
      return [...cut, { media, from: at, to }];
    });
  });
}

/** Words that follow each other as captions, in seconds, each with what can be read at a glance. */
export function captionsFrom(words: readonly Said[]): Said[] {
  const runs: Said[][] = [];
  for (const word of words) {
    const last = runs.at(-1);
    if (last && word.from - last.at(-1)!.to < REST) last.push(word);
    else runs.push([word]);
  }
  const all = runs.flatMap((run) => {
    // Which word each letter is of, as a piece is a run of letters and says nothing of which words they were.
    const of = run.flatMap((word) => Array.from(word.says.replace(/\s/g, ''), () => word));
    let at = 0;
    return piecesOf(run.map(({ says }) => says).join(' ')).flatMap(({ says }): Said[] => {
      const its = Array.from(says.replace(/\s/g, '')).length;
      const [first, last] = [of[at], of[(at += its) - 1]];
      return first && last ? [{ says, from: first.from, to: last.to }] : [];
    });
  });
  return all.map((one, i) => {
    const next = all[i + 1]?.from ?? Infinity;
    const to = Math.min(next, Math.max(one.to + AFTER, one.from + SHORTEST));
    return { ...one, to: next - to < FLICKER ? next : to };
  });
}

/**
 * Has captions for what was heard, the words of each of these stretches, in place of those that were there. Where none were
 * heard, those there are stay, as somebody typed them. The words that a voice of ours read are known, and are taken from it. A file that has gone since is left out. Where there are more captions
 * than a file can have, nothing is changed.
 */
export function written(
  project: Project,
  heard: readonly { readonly stretch: Stretch; readonly words: readonly Said[] }[],
  loud: Loud,
): Project {
  const known = new Set(speaking(project).flatMap(({ media, known }) => (known ? [media] : [])));
  let next = known.size ? begun(project, loud, known) : project;
  for (const { id, lasts, captions = [], words: had = [] } of project.media) {
    const its = heard
      .filter(({ stretch, words }) => stretch.media === id && words.length)
      .sort((a, b) => a.stretch.from - b.stretch.from);
    if (!its.length) continue;
    // Together, as a sentence can go on from one stretch into the next.
    const words = its.flatMap(({ stretch, words }) =>
      words.map(({ says, from, to }) => ({ says, from: from + stretch.from / SECOND, to: to + stretch.from / SECOND })),
    );
    const apartFrom = ({ from, to }: Caption) => !its.some(({ stretch }) => stretch.from < to && from < stretch.to);
    const left = captions.filter(apartFrom);
    const fresh = captionsFrom(words).map(({ says, from, to }): Caption => ({ says, from: Math.round(from * SECOND), to: Math.min(lasts, Math.round(to * SECOND)) })); // prettier-ignore
    const all = [...left, ...fresh].sort((a, b) => a.from - b.from);
    const apart = all.map((one, i) => ({ ...one, to: Math.min(one.to, all[i + 1]?.from ?? Infinity) }));
    const good = apart.filter(({ from, to }) => to > from);
    if (good.length > MOST_CAPTIONS) return project;
    // When each word was said is kept as well, for captions that go by that. One begins no sooner than the last has ended.
    const said: Caption[] = had.filter(apartFrom);
    let ended = 0;
    for (const { says, from, to } of words) {
      const begins = Math.max(ended, Math.round(from * SECOND));
      ended = Math.max(ended, Math.min(lasts, Math.round(to * SECOND)));
      if (ended > begins) said.push({ says, from: begins, to: ended });
    }
    next = putWords(putCaptions(next, id, good), id, said.sort((a, b) => a.from - b.from)); // prettier-ignore
  }
  return next;
}
