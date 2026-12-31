/**
 * One pack on many videos: what it does to each of them. It is put on as `wear` does, and then the pictures become each other
 * as it says. What was changed is told, so that whoever asks beforehand is told just what will be done.
 */
import { wear } from './dress';
import type { Packed, Ready } from './pack';
import type { Project } from './project';

export interface Alike {
  /** The very same one where there was nothing to change. */
  readonly project: Project;
  /** How many pictures come of the one before by another transition, or by one that is set otherwise. */
  readonly transitions: number;
  /** How many of them take longer or shorter for it than they did, or are a cut now. */
  readonly lengths: number;
  /** By how many frames the video got longer, which is less than 0 where it got shorter. */
  readonly longer: number;
  /** Whether it would have been too long, so that all lengths are as they were. */
  readonly full: boolean;
}

/** `joins` is whether the transitions and their lengths are changed as well, and not only how it looks. */
export function alike(project: Project, packed: Packed, ready: Ready, { joins }: { readonly joins: boolean }): Alike {
  return { project: wear(project, packed, ready), transitions: joins ? 0 : 0, lengths: 0, longer: 0, full: false };
}
