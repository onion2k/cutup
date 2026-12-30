/** The files a project is made of, as the user handed them over, and what there is to say of each. */
import { PARTS, RATE, type Media } from '../core/project';
import type { Hears } from './sound';

/** A file that cannot be used, said in words for whoever gave it. */
export class Unreadable extends Error {}

/** How long a player is waited for before it is taken that nothing will come of it, in milliseconds. */
const PATIENCE = 20_000;
/** Farther than any file goes. Sent there, a player finds the end of one that does not say how long it is. */
const FAR = 1e9;
/** The longest side a picture is kept at, in pixels. It is seen on 1920 at most, and can be brought nearer. */
const LARGEST = 3840;
/** The longest side that an SVG is drawn at. */
const DRAWN = 1920;

/** Waits for a player to say this, or to say that something is wrong. */
export function heard(player: HTMLMediaElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const over = new AbortController();
    const { signal } = over;
    const end = (by: () => void) => () => {
      clearTimeout(timer);
      over.abort();
      by();
    };
    const wrong = end(() => reject(new Unreadable('This browser cannot play it.')));
    const timer = setTimeout(wrong, PATIENCE);
    player.addEventListener(event, end(resolve), { signal });
    // The second is of one that has been let go of, which will never come to anything.
    player.addEventListener('error', wrong, { signal });
    player.addEventListener('emptied', wrong, { signal });
  });
}

export function letGo(player: HTMLMediaElement): void {
  player.pause();
  player.removeAttribute('src');
  player.load();
}

/** A picture as it is to stand, whichever way the camera was held, and no larger than there is a use for. */
export async function pictureOf(file: Blob): Promise<ImageBitmap> {
  const made = { premultiplyAlpha: 'premultiply', resizeQuality: 'high' } as const;
  // An SVG is nothing until it is drawn at some size, which only an element does.
  if (file.type === 'image/svg+xml') return drawn(file);
  const from = await createImageBitmap(file, made);
  const { width, height } = from;
  const scale = LARGEST / Math.max(width, height);
  if (scale >= 1) return from;
  const [resizeWidth, resizeHeight] = [width, height].map((side) => Math.max(1, Math.round(side * scale)));
  const small = await createImageBitmap(from, { ...made, resizeWidth: resizeWidth!, resizeHeight: resizeHeight! });
  from.close();
  return small;
}
/** It has no pixels of its own, so it is drawn as large as a frame can be. */
async function drawn(file: Blob): Promise<ImageBitmap> {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    // One may say no size of its own.
    const [width, height] = [image.naturalWidth || 16, image.naturalHeight || 9];
    const scale = DRAWN / Math.max(width, height);
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.transferToImageBitmap();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** By its name as well, as few systems know what kind of file a font is. */
const isFont = ({ name, type }: File) => type.startsWith('font/') || /\.(ttf|otf|woff2?)$/i.test(name);

/** What there is to know of a file for a project, or `Unreadable`. `hears` finds out if there is sound in it. */
export async function look(file: File, hears: (lasts: number) => Promise<Hears>): Promise<Omit<Media, 'id'>> {
  const { name } = file;
  if (file.type.startsWith('image/')) {
    const picture = await pictureOf(file).catch(() => {
      throw new Unreadable(`${name} is not a picture this browser can read.`);
    });
    const { width, height } = picture;
    picture.close();
    return { kind: 'image', name, lasts: 0, width, height, heard: false };
  }
  if (isFont(file)) {
    // The browser refuses one that is damaged, and has it only as long as that takes.
    const face = await file.arrayBuffer().then((bytes) => new FontFace('tried', bytes).load()).catch(() => undefined); // prettier-ignore
    if (!face) throw new Unreadable(`${name} is not a font this browser can read.`);
    return { kind: 'font', name, lasts: 0, width: 0, height: 0, heard: false };
  }
  const player = document.createElement('video');
  player.muted = true;
  player.preload = 'metadata';
  const url = URL.createObjectURL(file);
  try {
    const ready = heard(player, 'loadedmetadata');
    player.src = url;
    await ready;
    if (!Number.isFinite(player.duration)) {
      const there = heard(player, 'seeked');
      player.currentTime = FAR;
      await there;
    }
    const { videoWidth: width, videoHeight: height, duration } = player;
    const lasts = Math.floor(duration * RATE * PARTS);
    if (!(lasts >= PARTS)) throw new Unreadable('It is too short.');
    const sound = (await hears(duration)) === 'some';
    if (!width && !sound) throw new Unreadable('There is nothing in it.');
    return { kind: width ? 'video' : 'sound', name, lasts, width, height, heard: sound };
  } catch (error) {
    throw new Unreadable(`${name} cannot be used. ${error instanceof Unreadable ? error.message : ''}`.trim());
  } finally {
    letGo(player);
    URL.revokeObjectURL(url);
  }
}
