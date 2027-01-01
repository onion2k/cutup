# Cutup: the plan of a video, on its timeline

State: landed on main at a0469c1, 2026-12-31.

Asked for 2026-12-31. Facts hold on `5238d32`. Three ways to show it were drawn on the real page, and the owner chose all three together. The other choices were made by whoever built it, and are for the owner to judge.

## What it is for

Whoever makes a video sees on the timeline where things go in one that people watch to its end: a hook, the title, chapters, a close and the credits. What is missing has an empty place that says what belongs there, and is filled from there.

## Acceptance criteria

1. Under the times is a row of names, one for each part, as wide as that part is long, with a faint line down all layers where each begins.
2. What is still to come has an empty place among the pictures, with a few words on what goes in it. It takes no time and moves nothing: a hook that is missing is left of 0:00.
3. With nothing in the project at all, the whole plan is shown.
4. A press on a part has the details say what it is for, how long it is best, and whether it is long. One that is missing is written there, or a shot that there is becomes it, or the video is to do without it.
5. The hook comes before the title, in the script and on the timeline, and the close is last. Whatever is done to the script keeps it so.
6. A chapter has a name, begins at any shot, and is joined to the one before. No words are lost by any of it.
7. A video that somebody has laid out by hand is not moved about.
8. All of it is by mouse, keyboard and finger, goes away by one button, and can be undone. An assistant can do it too.
9. All that was kept before opens as it did, with its title first.
10. It is quiet: no colour, no fill darker than what is chosen.

## Design

- **`Shot.part` and `Shot.chapter`,** persisted, with nothing said as their default: such a shot is in the chapters, and all of them are one. **`Project.without`** has the parts it is to do without.
- **`script.ts`** keeps the parts in order by `placedIn` and `lifted`, which all that puts in, moves or takes out a shot goes by. **`shots.ts`** has the title after the hook as it lines up.
- **`plan.ts` (new, core):** `planOf` works out the parts from the script and the timeline, and keeps nothing itself. The edits of a plan are there too.
- **`planrow.ts` (new, page):** the row, the lines and the places. **`planning.ts` (new, page):** the details of a part.
- **On a phone** all of the video stays in sight and as large as before, and only the edge of the place for the hook is seen until it is swiped to.

**Out of scope:** a word about a missing hook before saving; ready-made closes; chapters in the saved file; a part dragged on its row.

_Edge cases:_ under _The plan_ in `AGENTS.md`.

## Parts, in order

- [x] **1. What a shot is for, and its order.** _Check: `test/plan.test.ts`, `test/script.test.ts`, and the fuzzer with the rules of `test/rules.ts`._
- [x] **2. The plan, and the title after the hook.** _Check: `test/plan.test.ts`, by frames worked out by hand._
- [x] **3. The row, the lines, the places and the details.** _Check: `smoke/plan.spec.ts`, by mouse, keyboard and finger, at 1280 and 375 wide, and looked at at 320 too._
- [x] **4. The same for an assistant.** _Check: `test/doing.test.ts` and `test/askfuzz.test.ts`._
- [x] **5. The pass.** _Check: the full check, but for the speed, which wants a graphics card._

## As built

The lengths, 5 to 10 seconds for a hook and a close and up to 20 for a chapter, are a judgement. Nothing was measured on a graphics card. Nobody but whoever built it has used it. In the pass 453 of 455 browser tests passed. The other two, the sound of a saved file and a WebM as it is saved, fail on the machine it was built on without any of this too.

Ready-made hooks came after it, the same day, in `hooks.ts`: five ways to begin, with blanks that are filled in where a hook is missing. Which five is a judgement. Nothing is kept but the words, so they can be taken out again by that file and `beginnings` in `planning.ts`. An assistant is not offered them.

Since 2027-01-01 the plan is a part of the pack, and is not worked out from the script any more: `pack-plan.md`.
