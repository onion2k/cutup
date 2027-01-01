/** How times are written wherever there is one to read: in tenths of a second, or in frames for whoever cuts by them. This browser remembers which. */
import { clock } from './scale';

const KEY = 'cutup times';
let frames = false;
try {
  frames = localStorage.getItem(KEY) === 'frames';
} catch {
  // This browser keeps nothing, and they are as usual.
}
export const byFrames = (): boolean => frames;
export function setByFrames(is: boolean): void {
  frames = is;
  try {
    localStorage.setItem(KEY, is ? 'frames' : 'tenths');
  } catch {
    // Then it is only so until the page is closed.
  }
}
export const timeOf = (frame: number): string => clock(frame, frames);
