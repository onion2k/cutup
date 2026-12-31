# Cutup: movement and effects that change over time

State: landed on main at 75cc50b, 2026-12-31.

Agreed 2026-12-31, as the third of what `mvp.md` left for later. Facts hold on `7722637`. The core could have a number go from point to point since the first version, and nothing on the page made a point, or kept one: whatever was set of such an item took all of them away.

## What it is for

A still picture moves a little, a shot closes in, an effect comes on, each by one press. Whoever wants more puts points of their own, by going to a moment and placing things as they are to be then.

## Acceptance criteria

1. A picture, a video or a card zooms in or out, or goes left, right, up or down, all through its item, by one press, and how far is set by one slider. Nothing beside the picture comes in sight where it filled the frame.
2. An effect comes on, goes off, or does both, by one press.
3. What goes all through an item goes on doing so as that is made longer or shorter, or goes faster. A cut in two changes nothing that is seen.
4. Where something moves by its own points, whatever is set of it, on the picture or in the details, is set for the moment the line is at. Where it moves ready-made, all of the movement goes along.
5. The settings of an effect go from point to point as its strength does.
6. Points are seen on the timeline, gone to, moved and taken out, by the mouse and by the keyboard.
7. Every project from before is read, and saved, as it was.

## Design

- `Effect` has settings that are each a number or points, as its strength is. Those of a transition and of a pack stay numbers. No new version: an array where a number was is left out by an older Cutup.
- A ready-made movement is nothing but points, from frame 0 to the one after the last. **That it ends there is what says that it goes all through,** by `through` in `varying.ts`, and a change of length stretches it. Its last point says so too, by `ends`, as a cut can leave a point that somebody put at the very end.
- `motion.ts` (new, core): what a movement or an effect does, read off its points; ready-made ones put on; points added, moved, taken out; and `placedAt` and `effectAt`, by which the page sets everything.
- The points of one item are of its place with how solid it is, or of one effect. All that varies in one of these has its points at the same moments. A number in it that never changed stays one until it is set at some point.
- **Out of scope:** points of volume, which has fades and the dip under speech; curves drawn by hand; movement along a path; settings of a transition that vary; an effect with a direction or a switch that varies.

_Edge cases:_ one frame; a movement on an item that is placed by itself in one shape; trimmed at either end; cut in two, then trimmed; its look pasted on one of another length; a still that is held for a voice; points left outside by a trim; the last point taken out; a point moved on to another; a hundred of them; set while it plays; a preset over points and back; strength of 0.

## Parts, in order

- [x] **1. The core.** _Check: `test/motion.test.ts`, by frames worked out by hand, and the fuzzer doing all of it._
- [x] **2. The details, and the box on the picture.** _Check: criteria 1, 2 and 4, in `smoke/motion.spec.ts`._
- [x] **3. The timeline.** _Check: criterion 6, in `smoke/marks.spec.ts`._
- [x] **4. The pass.** _Check: the full check, but for the speed, which wants a graphics card._
