/**
 * A video begun as another was: the same shape, pack, cards, layouts and timing, with an empty place where each clip was. It
 * is for whoever makes a series, and would otherwise copy the last one and take out of it all that is not to be said twice.
 * What was said and shown goes unless it is asked for, as a clip of last week that nobody noticed is worse than a gap.
 */
import { backdropsIn } from './backdrop';
import { filesOfCards, isTitleOf } from './cards';
import { lasting, put, without } from './edits';
import { endOf, USUAL_PLACE, type Item, type Media, type Project, type Shot, type What } from './project';
import { withThese } from './recordings';
import { withScript } from './script';
import { mainOf, stretches } from './shots';

/** What is taken along. A picture that came with the pack is of the pack, and always is. */
export interface Keeps {
  readonly music: boolean;
  readonly clips: boolean;
  readonly pictures: boolean;
  readonly words: boolean;
}
/** As it begins: what is the same in every video of a series, and nothing of what this one was about. */
export const USUALLY: Keeps = { music: true, clips: false, pictures: false, words: false };

/** A file with nothing of what was said in it, nor of how light it was, which is measured again. */
function bare(file: Media): Media {
  const next: { -readonly [key in keyof Media]: Media[key] } = { ...file };
  for (const key of ['captions', 'words', 'tone'] as const) delete next[key];
  return next;
}
/**
 * Whether one is the rest of the clip before it, with something cut out between them, which is one clip to whoever films it
 * again. One of no shot has to go on in its file as well, as it can be there twice because it is to be seen twice.
 */
const goesOn = (before: Item, { at, shot, what }: Item): boolean =>
  'media' in what &&
  'media' in before.what &&
  before.what.media === what.media &&
  before.shot === shot &&
  endOf(before) === at &&
  (shot !== undefined || ('speed' in what && 'speed' in before.what && what.from >= before.what.from + before.lasts * before.what.speed)); // prettier-ignore
/** Where a shot is only heard there is a place for it, or nobody would see that it is there once its voice is gone. */
function withHeard(project: Project, from: Project): Project {
  let next = project;
  const shots = stretches(from);
  for (const { from: begins, to: ends } of backdropsIn(from)) {
    const its = shots.filter(({ from, to }) => from < ends && to > begins);
    its.forEach(({ shot }, i) => {
      const [at, to] = [i ? its[i]!.from : begins, its[i + 1]?.from ?? ends];
      const main = mainOf(next);
      const layer = [...(main ? [main] : []), ...next.layers].find(({ kind, items }) => kind === 'picture' && !items.some((one) => one.at < to && endOf(one) > at)); // prettier-ignore
      if (!layer || to <= at) return;
      const made = next.made + 1;
      const item: Item = { id: `n${made}`, at, lasts: to - at, what: { kind: 'empty', of: 'video' }, place: USUAL_PLACE, opacity: 1, volume: 1, effects: [], shot }; // prettier-ignore
      next = put({ ...next, made }, { [layer.id]: [...layer.items, item].sort((a, b) => a.at - b.at) });
    });
  }
  return next;
}

export function again(project: Project, keeps: Keeps): Project {
  const { evened, ...all } = project;
  // What was posted with that one was about it, whatever is kept of its words.
  const rest: { letBe?: unknown; post?: unknown } & Omit<Project, 'letBe' | 'post'> = all;
  delete rest.letBe;
  delete rest.post;
  const ofPack = new Set(Object.values(project.pack?.from?.files ?? {}));
  const stays = ({ id, kind, voice, cue }: Media): boolean => {
    if (ofPack.has(id) || kind === 'font' || cue) return true;
    if (kind === 'sound') return keeps.music && !voice;
    return kind === 'video' ? keeps.clips : keeps.pictures;
  };
  const left = new Set(project.media.filter(stays).map(({ id }) => id));
  const isLeft = (what: What) => !('media' in what) || left.has(what.media);

  const pictured = (items: readonly Item[]): readonly Item[] => {
    const all: Item[] = [];
    items.forEach((item, i) => {
      const { what } = item;
      if (what.kind === 'title' && !keeps.words && isTitleOf(what, 'title')) {
        const { picture, ...card } = what;
        all.push({ ...item, what: { ...card, text: '', ...(picture && left.has(picture) ? { picture } : {}) } });
      } else if (isLeft(what)) all.push(withThese(project, item, (id) => left.has(id)));
      else {
        const [before, last] = [items[i - 1], all.at(-1)];
        if (before && last && goesOn(before, item)) all[all.length - 1] = lasting(last, endOf(item) - last.at);
        else all.push({ ...without(item, 'fades', 'zooms', 'marks', 'recordings'), what: { kind: 'empty', of: what.kind === 'image' ? 'image' : 'video' } }); // prettier-ignore
      }
    });
    return all;
  };
  const layers = project.layers.map((layer) => ({
    ...layer,
    items: layer.kind === 'picture' ? pictured(layer.items) : layer.items.filter(({ what }) => isLeft(what)),
  }));
  const shot = (one: Shot): Shot => (one.says.trim() ? { ...one, says: '', like: one.says } : one);
  // A sound that came out of one that is gone begins by itself.
  const alone = put({ ...rest, layers } as Project, Object.fromEntries(layers.map(({ id, items }) => [id, items])));
  const timed = withHeard(alone, project);
  const next = keeps.words || !project.script ? timed : withScript(timed, project.script.map(shot));
  // What is on a card, or in the look of all of them, is of the card.
  const cards = new Set([...filesOfCards(next), ...Object.values(project.pack?.cards ?? {}).map(({ picture }) => picture)]); // prettier-ignore
  const media = project.media.filter(({ id }) => left.has(id) || cards.has(id)).map(bare);
  return { ...next, media, ...(evened ? { evened: evened.to !== undefined && left.has(evened.to) ? evened : {} } : {}) }; // prettier-ignore
}
