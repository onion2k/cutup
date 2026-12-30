/**
 * How a new project begins: in the shape and with the pack of the one that was worked on last, so that one video looks like
 * the next with nothing to set. It is only a beginning: both are changed where they always are, and that is remembered too.
 */
import { FRAMES, type FrameId, type Project } from '../core/project';

const KEY = 'cutup begins';
export interface Beginning {
  readonly frame: FrameId;
  /** The id of a pack, which can be gone since. */
  readonly pack?: string;
}

export function remember({ frame, pack }: Project): void {
  const now = JSON.stringify({ frame, ...(pack?.from ? { pack: pack.from.id } : {}) });
  try {
    if (localStorage.getItem(KEY) !== now) localStorage.setItem(KEY, now);
  } catch {
    // This browser keeps nothing, and the next one begins as the first did.
  }
}

/** It is read as if anyone had written it. */
export function beginsAs(): Beginning {
  try {
    const { frame, pack } = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, unknown>;
    const known = typeof frame === 'string' && Object.hasOwn(FRAMES, frame);
    return { frame: known ? (frame as FrameId) : 'wide', ...(typeof pack === 'string' ? { pack } : {}) };
  } catch {
    return { frame: 'wide' };
  }
}
