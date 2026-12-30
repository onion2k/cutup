/**
 * How far down a sound goes that makes way for speech, at each frame. It is down by the time anyone speaks, stays so
 * through the short rests there are in speech, and comes up again slowly, as one that jumps about is heard to.
 */

/** As loud as this, of 1, something is being said. */
export const SPEAKS = 0.02;
/** For how many frames it goes down before anything is said, waits after, and comes up. */
export const [DOWN, WAITS, UP] = [9, 15, 18];

/** From how loud each frame is, how far down it is where each begins, and where the last ends: 0 is not at all, and 1 all the way. */
export function dipsFor(loud: ArrayLike<number>): Float32Array {
  const dips = new Float32Array(loud.length + 1);
  let since = Infinity;
  for (let i = 0; i < dips.length; i++) {
    since = i && loud[i - 1]! >= SPEAKS ? 0 : since + 1;
    dips[i] = Math.max(0, Math.min(1, 1 - (since - WAITS) / UP));
  }
  let until = Infinity;
  for (let i = loud.length - 1; i >= 0; i--) {
    until = loud[i]! >= SPEAKS ? 0 : until + 1;
    dips[i] = Math.max(dips[i]!, 1 - until / DOWN);
  }
  return dips;
}
