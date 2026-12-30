/** What passes between the page and the worker that draws. */
import type { Seen } from '../core/at';
import type { Upright } from './compositor';
import type { Size } from './passes';
import type { Film } from './reels';

/** A picture on its way to be drawn, by the name in `sourceOf`. It is handed over, and closed at the other end. */
export interface Given {
  readonly key: string;
  readonly picture: VideoFrame | ImageBitmap;
  readonly as: Upright;
}
export type ToDraw =
  | { readonly type: 'start'; readonly canvas: OffscreenCanvas }
  /** A video, to find out if its frames can be had here, and to have them from then on. */
  | { readonly type: 'open'; readonly id: number; readonly media: string; readonly file: Blob }
  | { readonly type: 'ready'; readonly id: number; readonly transitions: readonly string[] }
  | {
      readonly type: 'draw';
      readonly id: number;
      /** How large it is drawn, and the frame of the project, which it is drawn from. */
      readonly size: Size;
      readonly frame: Size;
      readonly seen: readonly Seen[];
      /** The videos in sight whose frames are had here, and those that soon will be. */
      readonly films: readonly Film[];
      readonly soon: readonly Film[];
      /** Pictures, and the frames of videos that only a player can read. */
      readonly given: readonly Given[];
      /** What will not be wanted again soon. */
      readonly gone: readonly string[];
      /** Whether what was drawn is to be given back. */
      readonly read: boolean;
    }
  /** For the tests, to be without its context for so long. */
  | { readonly type: 'lose'; readonly ms: number };

export type FromDraw =
  | { readonly type: 'started' }
  | { readonly type: 'opened'; readonly id: number; readonly reads: boolean }
  | { readonly type: 'ready'; readonly id: number; readonly refused: readonly string[] }
  | {
      readonly type: 'drawn';
      readonly id: number;
      /** How long its frames were waited for, and how long all else took, the last one still being drawn included, in milliseconds. */
      readonly waited: number;
      readonly work: number;
      readonly made: number;
      /** Files whose frames cannot be had here after all. */
      readonly failed: readonly string[];
      readonly pixels?: Uint8ClampedArray<ArrayBuffer>;
    }
  /** The graphics card was taken away, or given back, and then every picture has to be handed over again. */
  | { readonly type: 'lost' | 'back' }
  | { readonly type: 'broken'; readonly why: string };
