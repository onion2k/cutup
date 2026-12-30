/**
 * The frames of videos, each exactly the one for its moment, by `clipkit`'s decoder. There is one reel for each item in
 * sight and for each that soon will be, which is already at its first frame when it comes, so that a cut waits for nothing.
 */
import { decoded, type Frames } from '../clipkit/decode';
import type { Size } from './passes';

/** What of a file is wanted for an item, and how large it is once it is upright. */
export interface Film extends Size {
  readonly key: string;
  readonly media: string;
  readonly seconds: number;
}
export interface Reels {
  /** Takes a file in, and says whether its frames can be had so. Where they cannot, a player on the page has to do. */
  open(media: string, file: Blob): Promise<boolean>;
  /**
   * Gives each its frame, as soon as it is there, and waits for all. The frame is lent, and is used at once. It is `again`
   * where that is the one given last. `failed` are the files that could not be gone on with.
   */
  at(films: readonly Film[], given: (film: Film, frame: VideoFrame, turn: Frames['turn'], again: boolean) => void): Promise<{ readonly failed: string[] }>; // prettier-ignore
  /** Has these ready for when they come, and waits for nothing. */
  soon(films: readonly Film[]): void;
  /** Lets go of all but these, and says which those were. */
  keep(keys: ReadonlySet<string>): string[];
}

interface Reel {
  readonly media: string;
  readonly frames: Promise<Frames>;
  last?: VideoFrame;
}

export function createReels(): Reels {
  const files = new Map<string, Blob>();
  const reels = new Map<string, Reel>();

  const shut = (key: string) => {
    // One that never came to be has nothing to close.
    reels
      .get(key)
      ?.frames.then((frames) => frames.close())
      .catch(() => {});
    reels.delete(key);
  };
  const reelFor = ({ key, media }: Film): Reel | undefined => {
    const known = reels.get(key);
    if (known?.media === media) return known;
    if (known) shut(key);
    const file = files.get(media);
    if (!file) return undefined;
    const frames = decoded(file).then((frames) => {
      if (!frames) throw new Error('It cannot be decoded.');
      return frames;
    });
    const reel: Reel = { media, frames };
    reels.set(key, reel);
    return reel;
  };

  return {
    async open(media, file) {
      const frames = await decoded(file).catch(() => undefined);
      frames?.close();
      if (frames) files.set(media, file);
      return frames !== undefined;
    },
    async at(films, given) {
      const failed: string[] = [];
      const work = films.map(async (film) => {
        const reel = reelFor(film);
        if (!reel) return;
        try {
          const frames = await reel.frames;
          const frame = await frames.at(film.seconds);
          given(film, frame, frames.turn, frame === reel.last);
          reel.last = frame;
        } catch (error) {
          console.warn(error);
          files.delete(film.media);
          failed.push(film.media);
        }
      });
      await Promise.all(work);
      return { failed };
    },
    soon(films) {
      for (const film of films) {
        const reel = reelFor(film);
        // What is wrong with it is found out when it is wanted.
        reel?.frames.then((frames) => frames.at(film.seconds)).catch(() => {});
      }
    },
    keep(keys) {
      const gone = [...reels.keys()].filter((key) => !keys.has(key));
      for (const key of gone) shut(key);
      return gone;
    },
  };
}
