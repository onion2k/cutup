/**
 * Frames as pixels, upright and of a size, for what works on colours and not on the graphics card. Those of a player and
 * those of a decoder are made smaller by the same means here, or the two would be of other colours.
 */
import type { Frames } from './decode';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Pixels extends Size {
  /** Red, green, blue and how solid, each from 0 to 255, row by row from the top. */
  readonly data: Uint8ClampedArray<ArrayBuffer>;
}

export const shrunk = (source: ImageBitmapSource, { width, height }: Size): Promise<ImageBitmap> =>
  createImageBitmap(source, { resizeWidth: width, resizeHeight: height, resizeQuality: 'medium' });

/** Reads pictures as pixels, on one canvas kept for it. Each picture is let go of once it is read. */
export function pixelReader(): (image: ImageBitmap, turn?: number) => Pixels {
  let context: OffscreenCanvasRenderingContext2D | undefined;
  return (image, turn = 0) => {
    const aside = turn % 180 !== 0;
    const [width, height] = aside ? [image.height, image.width] : [image.width, image.height];
    if (context?.canvas.width !== width || context.canvas.height !== height)
      context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(width / 2, height / 2);
    context.rotate((turn * Math.PI) / 180);
    context.drawImage(image, -image.width / 2, -image.height / 2);
    context.restore();
    image.close();
    return { width, height, data: context.getImageData(0, 0, width, height).data };
  };
}

/**
 * The pixels on show at so many seconds into a clip. `size` is how large each is to be, once it is upright. One is asked
 * for at a time, as the frame it is read from is only lent.
 */
export function pixelsOf(frames: Pick<Frames, 'at' | 'turn'>, size: Size): (seconds: number) => Promise<Pixels> {
  const { turn } = frames;
  const lying = turn % 180 ? { width: size.height, height: size.width } : size;
  const read = pixelReader();
  let last: { of: VideoFrame; pixels: Pixels } | undefined;
  return async (seconds) => {
    const frame = await frames.at(seconds);
    // One may be on show for several of those asked for.
    if (last?.of !== frame) last = { of: frame, pixels: read(await shrunk(frame, lying), turn) };
    return last.pixels;
  };
}
