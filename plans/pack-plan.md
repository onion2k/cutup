# Cutup: the plan of a video, as a part of its pack

State: landed on main at bfc2699, 2027-01-01.

Asked for 2027-01-01. Facts hold on `abbdfbc`. It changes what `video-plan.md` built: there the plan was worked out from the script, and grew with it. The owner asked for a guide that is the same for every video of a series, is a part of the pack, is set in Settings, and is seen wherever a video is made. The rest was chosen by whoever built it, and is for the owner to judge.

## What it is for

A series keeps one shape. Whoever makes the next video of it puts the pack on and sees at once what goes where, and about how long each part is.

## Acceptance criteria

1. A pack can have a plan: a hook, the title, up to 12 chapters, a close and the credits, in that order, each with a name, a few words on what goes in it, and a length. It goes along in the file of the pack.
2. It is set on the page of settings, can be undone, and is put in the pack that is on by one button. Until then only the open video has it, and the page says so.
3. Nothing that is written, filmed or moved in a video changes the plan. A chapter more than it has is in the script, and not in the row.
4. The row on the timeline has each part where the plan has it, whatever lies under it. What is still to come has an empty place after the end of the video.
5. The script shows every part of the plan, with what goes in it and how much of its length is written. One with no shot is pressed to write it.
6. A new video with the pack shows all of it before there is anything in it.
7. A pack or a video from before opens as it did, and goes by the usual plan: 8, 2, three of 20, 8 and 3 seconds.

## Design

- **`Pack.plan`,** persisted, with nothing said as its default. **`outline.ts` (new, core)** has what is usual, reads one from anything, and has every change to one.
- **`planOf`** goes through the plan and says how the video stands to each part, and after its chapters those that the video has more.
- **`outlining.ts` (new, page):** its rows in Settings. **`keepPlan` in `packs.ts`** puts it in the pack and changes nothing else there.
- **`planrow.ts`** draws it by the plan's own times, and **`scripting.ts`** puts the parts that are missing among the shots.

**Out of scope:** the plan in the pack editor; an assistant changing it; a part dragged on the timeline.

_Edge cases:_ under _The plan_ in `AGENTS.md`.

## Parts, in order

- [x] **1. The plan in a pack.** _Check: `test/outline.test.ts`, `test/packfile.test.ts` and `test/packfuzz.test.ts`._
- [x] **2. How a video stands to it.** _Check: `test/plan.test.ts` and the fuzzer._
- [x] **3. The timeline and the script.** _Check: `smoke/plan.spec.ts`._
- [x] **4. Settings, and into the pack.** _Check: `smoke/plan.spec.ts`, by mouse and keyboard, and looked at at 1280, 375 and 320 wide._
- [x] **5. The pass.** _Check: the full check, but for the speed, which wants a graphics card._

## As built

In the pass all unit and slow tests and 8,000 seeds of the fuzzer passed, and 552 of 553 browser tests. The other, the sound of a saved file, and one like it among the tests of the decoders, want an encoder that the machine it was built on does not have. Eight bugs were planted, of which one could not be put in, and the other seven were found. The speed was not measured. Nobody but whoever built it has used it.
