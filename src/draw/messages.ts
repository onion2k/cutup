/** What passes between the page and the worker that draws. */
import type { SoundTrack } from '../clipkit/mp4';
import type { Seen } from '../core/at';
import type { Pack } from '../core/pack';
import type { FrameId } from '../core/project';
import type { CardFile, CardShown } from './card';
import type { Upright } from './compositor';
import type { Size } from './passes';
import type { Film } from './reels';
import type { Shader } from './shader';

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
  /** Transitions and effects, to be made before they are seen. The first is to be the plain one that stands in for others. */
  | { readonly type: 'ready'; readonly id: number; readonly shaders: readonly Shader[] }
  /** Before the first frame that is to have it. */
  | ({ readonly type: 'card' } & CardFile)
  | {
      readonly type: 'draw';
      readonly id: number;
      /** How large it is drawn, and the frame of the project, which it is drawn from. */
      readonly size: Size;
      readonly frame: Size;
      readonly shape: FrameId;
      readonly seen: readonly Seen[];
      /** The videos in sight whose frames are had here, and those that soon will be. */
      readonly films: readonly Film[];
      readonly soon: readonly Film[];
      /** The cards in sight, and those that soon will be, and how they look. */
      readonly cards: readonly CardShown[];
      readonly pack: Pack;
      /** Pictures, and the frames of videos that only a player can read. */
      readonly given: readonly Given[];
      /** What will not be wanted again soon. */
      readonly gone: readonly string[];
      /** Whether what was drawn is to be given back. */
      readonly read: boolean;
      /** Whether it is the next frame of the video that is being saved. */
      readonly keep: boolean;
      /** What is behind all of it, where that is not black, by which what nothing covers can be told from what is black itself. */
      readonly ground?: 'white';
    }
  /** Begins a video of this size and so many bits to a second, of each frame that is drawn to be kept, and ends it. */
  | { readonly type: 'film'; readonly id: number; readonly size: Size; readonly bits: number }
  | { readonly type: 'finish'; readonly id: number; readonly sound: SoundTrack | undefined }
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
      /** Of the cards that were asked for, those with words that are smaller than they are meant to be read at. */
      readonly small: readonly string[];
      readonly pixels?: Uint8ClampedArray<ArrayBuffer>;
      /** Whether it is in the video now. It is not where a file failed or the graphics card is gone, and is to be drawn again. */
      readonly kept: boolean;
    }
  /** Whether a video can be made here. */
  | { readonly type: 'filming'; readonly id: number; readonly able: boolean }
  | { readonly type: 'finished'; readonly id: number; readonly file: Blob }
  /** The graphics card was taken away, or given back, and then every picture has to be handed over again. */
  | { readonly type: 'lost' | 'back' }
  | { readonly type: 'broken'; readonly why: string };
