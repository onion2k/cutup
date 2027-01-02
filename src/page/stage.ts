/**
 * Shows a project on the canvas at a moment, held still or as it plays. It finds what is in sight from `seenAt`, and has the
 * worker that draws show it. That finds the frames of videos for itself, but for those that only a player can read, which
 * come from here, as pictures do. One frame is drawn at a time, and of those that wait only the newest is.
 */
import type { SoundTrack } from '../clipkit/mp4';
import { backdropShown } from '../core/backdrop';
import { captionShown, seenAt, type Seen, type Shown } from '../core/at';
import { shapesOn } from '../core/figures';
import { cardOf, filesOfCards } from '../core/cards';
import { BARE, nameOfMount, NEUTRAL, shapesOfMount } from '../core/mounts';
import { sat } from '../core/sitting';
import { packOf, USUAL_PACK } from '../core/pack';
import type { CardShown } from '../draw/card';
import { FRAMES, lengthOf, RATE, SPEEDS, USUAL_TRANSITION, type Look, type Project } from '../core/project';
import type { FromDraw, Given, ToDraw } from '../draw/messages';
import { marksOf, sourceOf, type Size } from '../draw/passes';
import type { Film } from '../draw/reels';
import { gradersIn } from '../core/grading';
import { EFFECTS } from '../draw/effects';
import type { Shader } from '../draw/shader';
import { transitionBy } from '../draw/transitions';
import { pictureOf } from './files';
import { createPlayers, type Wanted } from './players';

/** How long before it is seen a video or a picture is made ready, in frames. */
const SOON = 2 * RATE;
/** The same of a caption, which is only words, and how often it is looked for in that. */
const SOON_SAID = RATE;
const LOOKS = 5;
/** How long before it is seen a video sets off, so that it is already going when it is, in seconds. */
const AHEAD = 0.5;
/**
 * How long one frame may take before all are drawn smaller while it plays, in milliseconds, and how small they may be. There
 * are 33 for each. Much of a shorter while is only waiting for decoders, which is no quicker for a smaller picture.
 */
const SLOW = 28;
const SMALLEST = 0.35;
/** How much of the last many frames is thought of, so that one that is slow by chance changes nothing. */
const SMOOTH = 0.1;
/** How often a frame of a video that is being saved is tried, and how long the graphics card is waited for, in milliseconds. */
const TRIES = 3;
const PATIENCE = 10_000;

export interface Stage {
  /** Has a video ready to be shown. To be waited for before a project has it. */
  open(media: string, file: Blob): Promise<void>;
  /** Makes a project the one that is shown. Its transitions and effects are made ready, and once they are, it says so. */
  set(project: Project): Promise<void>;
  /** Shows a frame exactly, and waits until it is drawn. Where another is asked for meanwhile, it is that one's. */
  still(frame: number): Promise<void>;
  /** Shows what there is just now, so many seconds in, as it plays. */
  play(seconds: number): void;
  /** What is on the canvas, from the next time it is drawn. */
  pixels(): Promise<Size & { readonly data: Uint8ClampedArray; readonly frame: number }>;
  /** Shows just this, whatever the project is, and gives what was drawn. */
  see(seen: readonly Seen[], ground?: 'white'): Promise<Size & { readonly data: Uint8ClampedArray }>;
  /**
   * Makes a video of the whole project, each frame in its turn and of this size, with so many bits to a second and the sound
   * that `sound` comes to. `done` is told how many frames there are so far. It can be made again, with fewer.
   */
  film(
    how: Size & { readonly bits: number },
    sound: () => Promise<SoundTrack | undefined>,
    done: (frames: number) => void,
  ): Promise<Blob>;
  /** Lets go of all of it at once, whatever is under way. Who waits for something waits for ever. */
  close(): void;
  /** How large it is shown on the page, in pixels of the screen. */
  resize(width: number): void;
  /** How it is getting on, for the tests and for finding out what is slow. */
  readonly state: {
    readonly made: number;
    /** For each of the last frames, how long its videos were waited for, how long it took to draw, and both and more. */
    readonly waits: readonly number[];
    readonly works: readonly number[];
    readonly late: readonly number[];
    readonly apart: readonly number[];
    readonly drawn: number;
    readonly scale: number;
  };
  lose(ms: number): void;
}

export function createStage(
  canvas: HTMLCanvasElement,
  fileOf: (media: string) => Blob | undefined,
  /** Told of what cannot be drawn, in words, or of nothing once it can. */
  said: (problem: string) => void,
  /** Told of the cards at hand whose words are smaller than they are meant to be read at, as those change. */
  small: (items: readonly string[]) => void = () => {},
): Stage {
  const worker = new Worker(new URL('../draw/draw.worker.ts', import.meta.url), { type: 'module' });
  const post = (message: ToDraw, transfer: Transferable[] = []) => worker.postMessage(message, transfer);
  const offscreen = canvas.transferControlToOffscreen();
  post({ type: 'start', canvas: offscreen }, [offscreen]);

  let project: Project | undefined;
  let shownAt = FRAMES.wide.width as number;
  let ids = 0;
  /** Drawn smaller than it is shown, where it would not keep up. */
  let scale = 1;
  let slowness = 0;
  let drawn = 0;
  let made = 0;
  let last = 0;
  const waits: number[] = [];
  const works: number[] = [];
  const late: number[] = [];
  /** Videos whose frames the worker has by itself. */
  const films = new Set<string>();

  let tight = '';

  const players = createPlayers(fileOf);
  /** Pictures at hand in the worker, or on their way, by their file. */
  const pictures = new Map<string, 'coming' | 'there' | 'none'>();
  const arrived: Given[] = [];
  const gone: string[] = [];
  /** The worker has nothing any more, so all is to be handed over again. */
  let again = false;

  const waiting = new Map<number, (message: FromDraw & { id: number }) => void>();
  const ask = (message: ToDraw & { id: number }, transfer: Transferable[] = []) =>
    new Promise<FromDraw & { id: number }>((resolve) => {
      waiting.set(message.id, resolve);
      post(message, transfer);
    });

  /** How large the frames of a file are, which has to be in whole pairs of pixels, once one is made. */
  let filmed: Size | undefined;
  const sizeFor = (): Size => {
    if (filmed) return filmed;
    const whole = FRAMES[project?.frame ?? 'wide'];
    // No finer than it is seen, and no finer than the file will be.
    const width = Math.max(16, Math.round(Math.min(whole.width, shownAt) * scale));
    return { width, height: Math.max(16, Math.round((width * whole.height) / whole.width)) };
  };

  const shownIn = (seen: readonly Seen[]): Shown[] =>
    seen.flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to]));
  const wantedOf = ({ item, what, seconds }: Shown): Wanted | undefined =>
    what.kind === 'video' && !films.has(what.media)
      ? { key: item, media: what.media, seconds, speed: what.speed / SPEEDS.usual }
      : undefined;
  const filmsOf = (shown: readonly Shown[]): Film[] =>
    shown.flatMap(({ item, what, seconds }) => {
      const its = what.kind === 'video' && films.has(what.media) && sizeOf(what.media);
      return its ? [{ key: item, media: what.media, seconds, ...its }] : [];
    });
  const cardsOf = (shown: readonly Shown[]): CardShown[] =>
    shown.flatMap(({ item, what, arriving, following, sits, marks }): CardShown[] => {
      // What is drawn on a clip is a card of its own, of nothing but that.
      if (marks)
        return [{ key: marksOf(item), title: { kind: 'title', text: '', style: '' }, card: BARE, shapes: marks }];
      if (what.kind !== 'title') return [];
      const its = cardOf(what, project?.pack);
      const on = what.picture === undefined ? undefined : sizeOf(what.picture);
      const shapes = shapesOn(what, its, project?.frame ?? 'wide', arriving, on);
      return [
        {
          ...{ key: item, title: what, card: sits ? sat(its, sits) : its },
          // One that builds up is drawn again for as long as it does, and not for as long as it is there.
          ...(arriving && arriving.id !== 'build' ? { arriving } : {}),
          ...(following ? { following } : {}),
          ...(shapes ? { shapes } : {}),
        },
      ];
    });
  /** What is round clips, each drawn as a card is that has nothing else on it. */
  const mountsOf = (shown: readonly Shown[]): CardShown[] =>
    shown.flatMap(({ mount }) => {
      if (!mount) return [];
      const shapes = shapesOfMount(mount, FRAMES[project?.frame ?? 'wide']);
      return [{ key: nameOfMount(mount), title: { kind: 'title', text: '', style: '' }, card: BARE, pack: NEUTRAL, shapes }]; // prettier-ignore
    });
  /**
   * What is seen as it is now, and only then what soon will be, each once. A caption has one name for as long as it is there,
   * so that what it says in a moment would be seen already, were it to go before what it says now.
   */
  const cardsFor = (shown: readonly Shown[], soon: readonly Shown[]): CardShown[] => {
    const cards = (some: readonly Shown[]) => [...mountsOf(some), ...cardsOf(some)];
    const all = new Map(cards(shown).map((card) => [card.key, card]));
    for (const card of cards(soon)) if (!all.has(card.key)) all.set(card.key, { ...card, waits: true });
    return [...all.values()];
  };
  const sizeOf = (media: string): Size | undefined => {
    const its = project?.media.find(({ id }) => id === media);
    return its && { width: its.width, height: its.height };
  };
  /** What is not in sight yet and soon will be, as it is when it comes. */
  const soonFrom = (frame: number): Shown[] => {
    if (!project) return [];
    const coming = project.layers.flatMap(({ kind, items }) =>
      kind === 'picture' ? items.filter(({ at }) => at > frame && at <= frame + SOON) : [],
    );
    const shown = coming.flatMap(({ id, at }) => shownIn(seenAt(project!, at)).filter(({ item }) => item === id));
    shown.push(...[backdropShown(project, frame, SOON) ?? []].flat());
    for (let by = LOOKS; by <= SOON_SAID; by += LOOKS) shown.push(...[captionShown(project, frame + by) ?? []].flat());
    return shown;
  };

  /** Has a video that is not seen yet stand where it will set off from. */
  const wait = (wanted: Wanted) => {
    const { seconds, speed } = wanted;
    players.for(wanted)?.steer(Math.max(0, seconds - AHEAD * speed), speed, 'waits');
  };
  /** Has a picture on its way, if it is not, and gives the promise of it. */
  const fetching = new Map<string, Promise<void>>();
  const fetch = (media: string): Promise<void> => {
    if (pictures.get(media) !== undefined) return fetching.get(media) ?? Promise.resolve();
    const file = fileOf(media);
    if (!file) return Promise.resolve();
    pictures.set(media, 'coming');
    const work = pictureOf(file).then(
      (picture) => {
        const { width, height } = picture;
        if (pictures.get(media) !== 'coming') {
          picture.close();
          return;
        }
        arrived.push({ key: media, picture, as: { width, height, turn: 0 } });
        pictures.set(media, 'there');
      },
      () => {
        pictures.set(media, 'none');
      },
    );
    fetching.set(media, work.finally(() => fetching.delete(media))); // prettier-ignore
    return fetching.get(media)!;
  };

  /** Lets go of what is neither in sight nor soon to be. */
  const tidy = (all: readonly Shown[]) => {
    const keys = new Set(all.flatMap((shown) => sourceOf(shown) ?? []));
    gone.push(...players.keep(keys));
    for (const key of pictures.keys()) {
      if (keys.has(key)) continue;
      pictures.delete(key);
      gone.push(key);
      // It had come, and was not handed over yet.
      for (let i = arrived.length; i--;) if (arrived[i]!.key === key) arrived.splice(i, 1)[0]!.picture.close();
    }
  };
  /** The frames of these that are new, and the pictures that have come since. */
  const taken = (shown: readonly Shown[], all: boolean): Given[] => {
    const given = arrived.splice(0);
    for (const one of shown) {
      const wanted = wantedOf(one);
      const frame = wanted && players.for(wanted)?.frame(all);
      if (!frame) continue;
      const { displayWidth: width, displayHeight: height } = frame;
      given.push({ key: one.item, picture: frame, as: { width, height, turn: 0 } });
    }
    return given;
  };

  /** Files for the cards that the worker has, or that are on their way there, each until it has gone. */
  const carded = new Map<string, Promise<void>>();
  /** Hands over what the cards of a project are drawn from, and waits until all of it has gone. */
  const handOver = async (next: Project) => {
    const wanted = filesOfCards(next);
    for (const media of carded.keys()) {
      if (wanted.includes(media)) continue;
      carded.delete(media);
      post({ type: 'card', media });
    }
    const send = async (media: string, file: Blob) => {
      if (next.media.find(({ id }) => id === media)?.kind === 'font') {
        post({ type: 'card', media, font: file });
        return;
      }
      const picture = await pictureOf(file).catch(() => undefined);
      if (!picture) return;
      if (carded.has(media)) post({ type: 'card', media, picture }, [picture]);
      else picture.close();
      // As it plays, the same frame is not drawn again without a reason.
      lately = undefined;
    };
    for (const media of wanted) {
      const file = fileOf(media);
      if (file && !carded.has(media)) carded.set(media, send(media, file));
    }
    // Those that somebody else had sent off as well.
    await Promise.all(carded.values());
  };
  /** What the worker was already asked to make. The plain one is always first. */
  const readied = new Set<Shader>();
  const ready = async (transitions: readonly Look[], effects: readonly Pick<Look, 'id'>[]) => {
    const all = [USUAL_TRANSITION, ...transitions].map(({ id }) => transitionBy(id));
    const fresh = [...new Set([...all, ...effects.flatMap(({ id }) => EFFECTS.get(id) ?? [])])].filter((one) => !readied.has(one)); // prettier-ignore
    if (!fresh.length) return;
    for (const one of fresh) readied.add(one);
    await ask({ type: 'ready', id: ++ids, shaders: fresh });
  };

  let drawing = false;
  const draw = async (
    seen: readonly Seen[],
    soon: readonly Shown[],
    given: Given[],
    how: 'show' | 'read' | 'keep' = 'show',
    ground?: 'white',
  ) => {
    drawing = true;
    const start = performance.now();
    const message = {
      type: 'draw',
      id: ++ids,
      size: sizeFor(),
      seen,
      films: filmsOf(shownIn(seen)),
      soon: filmsOf(soon),
      cards: cardsFor(shownIn(seen), soon),
      pack: project ? packOf(project) : USUAL_PACK,
      given,
      shape: project?.frame ?? 'wide',
      frame: FRAMES[project?.frame ?? 'wide'],
      gone: gone.splice(0),
      read: how === 'read',
      keep: how === 'keep',
      ...(ground ? { ground } : {}),
    } as const;
    const answer = await ask(message, given.map(({ picture }) => picture)); // prettier-ignore
    drawing = false;
    if (answer.type !== 'drawn') return undefined;
    drawn++;
    made = answer.made;
    waits.push(answer.waited);
    works.push(answer.work);
    late.push(performance.now() - start);
    for (const all of [waits, works, late]) if (all.length > 600) all.shift();
    if (answer.small.join() !== tight) {
      tight = answer.small.join();
      small(answer.small);
    }
    // From now on they are had from a player.
    for (const media of answer.failed) films.delete(media);
    if (answer.failed.length && !playing && how !== 'keep') void still(last);
    slowness += (answer.work - slowness) * SMOOTH;
    // As large as it was drawn, as the page may have been resized since.
    return { ...answer, size: message.size };
  };

  /** One after another, or each would let go of what the other has made ready. */
  let before: Promise<unknown> = Promise.resolve();
  const show = (...its: Parameters<typeof showNow>) => {
    const work = before.then(() => showNow(...its));
    before = work.catch(() => {});
    return work;
  };
  /** Shows exactly this, once all that is in it has come to its place. */
  const showNow = async (seen: readonly Seen[], soon: readonly Shown[], how?: 'read' | 'keep', ground?: 'white') => {
    lately = undefined;
    const shown = shownIn(seen);
    tidy([...shown, ...soon]);
    if (again) pictures.clear();
    again = false;
    const work = shown.map(async (one) => {
      if (one.what.kind === 'image') await fetch(one.what.media);
      const wanted = wantedOf(one);
      await (wanted && players.for(wanted)?.hold(wanted.seconds));
    });
    const failed = (await Promise.allSettled(work)).some(({ status }) => status === 'rejected');
    if (failed) said('A video could not be shown at this place.');
    // The preview does without it, and a file that lacks it would only be found out later.
    if (failed && how === 'keep') throw new Error('A video could not be shown.');
    for (const one of soon) {
      if (one.what.kind === 'image') void fetch(one.what.media);
      const wanted = wantedOf(one);
      if (wanted) wait(wanted);
    }
    scale = 1;
    return draw(seen, soon, taken(shown, true), how, ground);
  };

  // Held still, one after another. Of those that wait only the newest is shown, and all who asked are told of that.
  let asked: { frame: number; done: (() => void)[] } | undefined;
  let busy = false;
  const goThrough = async () => {
    if (busy) return;
    busy = true;
    for (let next = asked; next; next = asked) {
      const { frame, done } = next;
      asked = undefined;
      try {
        last = frame;
        await show(project ? seenAt(project, frame) : [], soonFrom(frame));
      } catch (error) {
        console.error(error);
        said('This frame could not be drawn.');
      }
      for (const one of done) one();
    }
    busy = false;
  };
  const still = (frame: number) =>
    new Promise<void>((resolve) => {
      asked = { frame, done: [...(asked?.done ?? []), resolve] };
      void goThrough();
    });

  /** Whether the graphics card is away, and who waits for it. */
  let lost = false;
  let found = () => {};

  let reading: ((drawn: Size & { readonly data: Uint8ClampedArray }) => void)[] = [];
  let playing = false;
  /** What was last drawn as it played. */
  let lately: { readonly project: Project; readonly frame: number; readonly width: number } | undefined;

  worker.onmessage = ({ data }: MessageEvent<FromDraw>) => {
    if ('id' in data) {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
      if (data.type === 'ready' && data.refused.length)
        said(`This browser cannot make ${data.refused.join(', ')}, so it goes without.`);
      return;
    }
    if (data.type === 'broken') {
      said(`Nothing can be drawn. ${data.why}`);
      // Whoever waits is not to wait for ever.
      for (const [id, done] of waiting) done({ type: 'ready', id, refused: [] });
      waiting.clear();
    }
    if (data.type === 'lost') lost = true;
    if (data.type === 'lost') said('The graphics card was taken away. It goes on when that is given back.');
    if (data.type === 'back') {
      said('');
      again = true;
      lost = false;
      found();
      if (!playing) void still(last);
    }
  };

  return {
    async open(media, file) {
      const answer = await ask({ type: 'open', id: ++ids, media, file });
      if (answer.type === 'opened' && answer.reads) films.add(media);
    },
    async set(next) {
      project = next;
      await handOver(next);
      const items = next.layers.flatMap(({ items }) => items);
      await ready(items.flatMap(({ transition }) => transition ?? []), [...items.flatMap(({ effects }) => effects), ...gradersIn(next)]); // prettier-ignore
    },
    still(frame) {
      playing = false;
      return still(frame);
    },
    play(seconds) {
      if (!project) return;
      playing = true;
      const frame = Math.min(lengthOf(project) - 1, Math.floor(seconds * RATE + 1e-6));
      const seen = seenAt(project, frame);
      const [shown, soon] = [shownIn(seen), soonFrom(frame)];
      tidy([...shown, ...soon]);
      if (again) pictures.clear();
      /** Time goes on evenly, and not by whole frames. */
      const past = seconds - (frame + 0.5) / RATE;
      for (const one of [...shown, ...soon]) if (one.what.kind === 'image') void fetch(one.what.media);
      for (const one of shown) {
        const wanted = wantedOf(one);
        if (wanted) players.for(wanted)?.steer(wanted.seconds + past * wanted.speed, wanted.speed, 'goes');
      }
      const starts = new Map(project.layers.flatMap(({ items }) => items.map(({ id, at }) => [id, at])));
      for (const one of soon) {
        const wanted = wantedOf(one);
        if (!wanted) continue;
        const left = (starts.get(one.item)! + 0.5) / RATE - seconds;
        if (left > AHEAD) wait(wanted);
        else players.for(wanted)?.steer(wanted.seconds - left * wanted.speed, wanted.speed, 'coming');
      }
      if (drawing || busy) return;
      // A screen shows each frame more than once. It is drawn again only for what else may be new in it.
      const same = lately?.project === project && lately.frame === frame && lately.width === sizeFor().width;
      if (same && !again && !arrived.length && !reading.length && !shown.some(wantedOf)) return;
      if (slowness > SLOW && scale > SMALLEST) {
        scale = Math.max(SMALLEST, scale * 0.8);
        slowness = 0;
      }
      last = frame;
      lately = { project, frame, width: sizeFor().width };
      const given = taken(shown, again);
      again = false;
      const readers = reading;
      reading = [];
      void draw(seen, soon, given, readers.length ? 'read' : 'show').then((answer) => {
        if (answer?.pixels) for (const one of readers) one({ ...answer.size, data: answer.pixels });
      });
    },
    async pixels() {
      if (playing) {
        const drawn = await new Promise<Size & { readonly data: Uint8ClampedArray }>((resolve) =>
          reading.push(resolve),
        );
        return { ...drawn, frame: last };
      }
      const answer = await show(project ? seenAt(project, last) : [], project ? soonFrom(last) : [], 'read');
      return { ...(answer?.size ?? sizeFor()), data: answer?.pixels ?? new Uint8ClampedArray(), frame: last };
    },
    async see(seen, ground) {
      playing = false;
      await ready(seen.flatMap((one) => ('one' in one ? [] : one.transition)), shownIn(seen).flatMap(({ effects }) => effects)); // prettier-ignore
      const answer = await show(seen, [], 'read', ground);
      return { ...(answer?.size ?? sizeFor()), data: answer?.pixels ?? new Uint8ClampedArray() };
    },
    async film({ width, height, bits }, sound, done) {
      const its = project!;
      const size = (filmed = { width, height });
      const begun = await ask({ type: 'film', id: ++ids, size, bits });
      if (begun.type !== 'filming' || !begun.able) {
        said('This browser cannot make a video of this size.');
        throw new Error('There is no encoder.');
      }
      for (let frame = 0; frame < lengthOf(its); frame++) {
        last = frame;
        for (let tries = 1; ; tries++) {
          const answer = await show(seenAt(its, frame), soonFrom(frame), 'keep');
          if (answer?.kept) break;
          if (!answer || tries === TRIES) throw new Error(`Frame ${frame} could not be drawn.`);
          if (lost) await Promise.race([new Promise<void>((resolve) => (found = resolve)), new Promise((resolve) => setTimeout(resolve, PATIENCE))]); // prettier-ignore
        }
        done(frame + 1);
      }
      const track = await sound();
      const end = await ask({ type: 'finish', id: ++ids, sound: track });
      if (end.type !== 'finished') throw new Error('The file could not be made.');
      return end.file;
    },
    close() {
      worker.terminate();
      players.keep(new Set());
      for (const { picture } of arrived.splice(0)) picture.close();
      pictures.clear();
    },
    resize(width) {
      if (width === shownAt || !width) return;
      shownAt = width;
      if (!playing) void still(asked?.frame ?? last);
    },
    get state() {
      return {
        made,
        waits,
        works,
        late,
        drawn,
        scale,
        apart: [...players.all.values()].map(({ apart }) => apart),
      };
    },
    lose: (ms) => post({ type: 'lose', ms }),
  };
}
