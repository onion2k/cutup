/**
 * What the apps that show a video lay over it: their buttons, the name of whoever posted it, and what was written with it.
 * Words that lie under those cannot be read, and nothing says so until the video is out, so it is all said here once.
 */
import type { FrameId } from './project';

/** In parts of the frame, from the left and from the top. */
export interface Clear {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
/** By what Meta asks of whoever advertises in Reels, 2026-12-30. Nobody else was found to give numbers. */
const CLEAR: { readonly [key in FrameId]?: Clear } = {
  tall: { left: 0.06, top: 0.14, right: 0.94, bottom: 0.65 },
};
/** The part of a frame of this shape that nothing is laid over, or nothing where that is all of it, as far as is known. */
export const clearOf = (frame: FrameId): Clear | undefined => CLEAR[frame];
