/**
 * Small pictures of what is in each file, for the timeline, the files and the transitions: one of an image, and one for
 * each second or so of a video. They are made one at a time, and not while it plays, which needs the decoders more.
 */
import { PARTS, RATE, type Media, type Span } from '../core/project';
import { heard, letGo, pictureOf } from './files';

/** How high they are, in pixels, and how many of one video there are at most. */
const HIGH = 108;
const MOST = 60;
/** How often it is looked if it still plays, in milliseconds. */
const LOOK = 200;

export interface Thumbs {
  /** Has those of a file made, if they are not, or of some of it alone. */
  want(media: Media, part?: Span): void;
  /** The nearest there is so far to so many seconds into it. */
  at(media: string, seconds: number): ImageBitmap | undefined;
  /** The first so many that are made of it, from all over it, or all there are. Nothing until they are there. */
  first(media: string, many: number): readonly ImageBitmap[] | undefined;
}

/** `made` is told as each comes. Of one video there are no more than `most`. */
export function createThumbs(
  fileOf: (media: string) => Blob | undefined,
  busy: () => boolean,
  made: () => void,
  most = MOST,
): Thumbs {
  const all = new Map<string, { readonly at: number; readonly picture: ImageBitmap }[]>();
  const done = new Set<string>();
  let before: Promise<void> = Promise.resolve();

  const small = async (from: ImageBitmap | HTMLVideoElement, width: number, height: number) =>
    createImageBitmap(from, { resizeHeight: HIGH, resizeWidth: Math.max(1, Math.round((HIGH * width) / height)), resizeQuality: 'medium' }); // prettier-ignore
  const make = async ({ id, kind, width, height }: Media, file: Blob, part: Span) => {
    const its = all.get(id)!;
    const keep = (at: number, picture: ImageBitmap) => {
      its.push({ at, picture });
      made();
    };
    if (kind === 'image') {
      const whole = await pictureOf(file);
      keep(0, await small(whole, whole.width, whole.height));
      whole.close();
      return;
    }
    const player = document.createElement('video');
    const url = URL.createObjectURL(file);
    try {
      player.muted = true;
      player.preload = 'auto';
      const ready = heard(player, 'loadeddata');
      player.src = url;
      await ready;
      const [start, seconds] = [part.from, part.to - part.from].map((parts) => parts / PARTS / RATE) as [number, number]; // prettier-ignore
      const count = Math.max(1, Math.min(most, Math.ceil(seconds)));
      // The whole of it roughly first, and then what lies between.
      const order = [...Array(count).keys()].sort((a, b) => rank(b) - rank(a) || a - b);
      for (const i of order) {
        while (busy()) await new Promise((resolve) => setTimeout(resolve, LOOK));
        const at = start + ((i + 0.5) / count) * seconds;
        const there = heard(player, 'seeked');
        player.currentTime = at;
        await there;
        keep(at, await small(player, width, height));
      }
    } finally {
      letGo(player);
      URL.revokeObjectURL(url);
    }
  };

  return {
    want(media, part = { from: 0, to: media.lasts }) {
      const file = fileOf(media.id);
      if (!file || media.kind === 'sound' || media.kind === 'font' || all.has(media.id)) return;
      all.set(media.id, []);
      // One that has none is shown plain.
      before = before.then(() => make(media, file, part)).catch((error: unknown) => console.warn(error)).then(() => {
        done.add(media.id);
        made();
      }); // prettier-ignore
    },
    at(media, seconds) {
      let best: { readonly at: number; readonly picture: ImageBitmap } | undefined;
      for (const one of all.get(media) ?? [])
        if (!best || Math.abs(one.at - seconds) < Math.abs(best.at - seconds)) best = one;
      return best?.picture;
    },
    first(media, many) {
      const its = all.get(media) ?? [];
      return its.length >= many || done.has(media) ? its.slice(0, many).map(({ picture }) => picture) : undefined;
    },
  };
}
/** How round a number is: how often it can be halved. */
const rank = (i: number) => (i ? Math.log2(i & -i) : 32);
