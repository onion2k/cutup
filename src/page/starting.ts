/**
 * How a new project begins: in the shape, with the pack and by the voice of the one that was worked on last, so that one video looks like
 * the next with nothing to set. It is only a beginning: all of them are changed where they always are, and that is remembered too.
 */
import { FRAMES, type Aloud, type FrameId, type Project } from '../core/project';
import { aloudFrom, cuesFrom } from '../core/reading';

const KEY = 'cutup begins';
export interface Beginning {
  readonly frame: FrameId;
  /** The id of a pack, which can be gone since. */
  readonly pack?: string;
  /** How the script is read aloud, where that is not as usual. */
  readonly aloud?: Aloud;
  /** Whether sounds come with its transitions and titles, and how loud. */
  readonly cues?: Project['cues'];
}

export function remember({ frame, pack, aloud, cues }: Project): void {
  const now = JSON.stringify({ frame, ...(pack?.from ? { pack: pack.from.id } : {}), ...(aloud ? { aloud } : {}), ...(cues ? { cues } : {}) }); // prettier-ignore
  try {
    if (localStorage.getItem(KEY) !== now) localStorage.setItem(KEY, now);
  } catch {
    // This browser keeps nothing, and the next one begins as the first did.
  }
}

/** It is read as if anyone had written it. */
export function beginsAs(): Beginning {
  try {
    const { frame, pack, aloud, cues } = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<
      string,
      unknown
    >;
    const its = aloudFrom(aloud);
    const known = typeof frame === 'string' && Object.hasOwn(FRAMES, frame);
    return {
      frame: known ? (frame as FrameId) : 'wide',
      ...(typeof pack === 'string' ? { pack } : {}),
      ...(its ? { aloud: its } : {}),
      ...cuesFrom(cues),
    };
  } catch {
    return { frame: 'wide' };
  }
}
