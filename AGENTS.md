# Cutup: working on it

Takes images and videos and moves between them with shaders, in the browser. The README says what it is, `plans/` says what is
built and what is not, and this file says how it is changed. So far there is the core alone: no page, and nothing drawn.

Read guardrails/GUARDRAILS.md before changing anything: @guardrails/GUARDRAILS.md

## Commands

    npm run check:quick    formatting, types, lint, unit tests and 150 seeds of the fuzzer (the pre-commit hook; ~6 s)
    npm run check          the quick check, then 8,000 seeds in four parts side by side (~20 s)
    npm run fuzz           those seeds alone; `npm run fuzz -- 1-50000` for more
    npm run format         the formatter, writing: by hand, never by the hook
    mutate                 no mutation tool: bugs are planted by hand
    audit                  `npm audit --audit-level=high`, not yet a script
    updates                by hand, monthly, a commit each, the audit first
    sh guardrails/next     where every plan in plans/ stands, and what comes next

On npm 10.9 adding a package can fail with `reading 'edgesOut'`, which is npm's own fault: use `npx npm@11 install`.

## Layout

- `src/core/` is a project and all that can be done to it. It runs headless, and lint keeps the page, the drawing, the clock and
  `Math.random` out of it.
  - `project.ts`: the saved shape, its limits, and `fits`, the one rule of a layer. This is persisted: a key, a kind or an id given
    out is kept. Time is in whole frames at 30 a second, a place in a file in hundredths of a frame, and a speed in hundredths, so that
    a cut is exact however often it is made.
  - `reading.ts`: a project from text that anyone could have written. What it cannot read it leaves out and names. A new key has its
    default here.
  - `edits.ts`: every change, from one project to a new one. What cannot be done gives back the very same project.
  - `history.ts`: undo and redo, 200 steps, with a drag as one.
  - `varying.ts`: a number, or points between which it goes. Points are by the frames of their item, and may lie outside it after a trim.
  - `at.ts`: `seenAt` and `heardIn`: what there is to see at a frame, and to hear in all of it. The preview, the file and the tests go
    by these alone.
  - `mix.ts`: the sound as one piece, a second at a time.

## Model features

- **An edit:** `setLength` in `edits.ts`: find, clamp to what can be had, and end with `put`, which sees to transitions and refuses what
  breaks a rule. Then an action in `edit()` in `test/fuzz.test.ts`, with what ought to be true of it alone, and its name in the list there.
- **Something more to say of an item:** `opacity`: `Item`, `itemOf` in `reading.ts` with its default, `varied` in `edits.ts` if it
  varies, and `shown` in `at.ts`. A file written before it goes on being read: `test/shapes/`.
- **A new version of the shape,** only where a default will not do: `VERSION`, and a step in `reading.ts` from the one before.

## Test API

None yet: the core is called directly. `test/scene.ts` sets up layers from spans and writes them down in a line. `test/rules.ts` is what
must be true of every project, and works out what is on show the long way round: it shares nothing with the code but the shape. A failing
seed says its number and its last edits, and `npm run fuzz -- 14-14` does it again. `test/shapes/1.json` is a project as version 1
wrote it, and is never written again.

## Edge cases

- **Layers:** empty; a gap; two that overlap wholly; one before the other by nothing; three that would meet; the last frame there can be.
- **Drags:** over two others; to before the start; back to where it began; undone in the middle; a drop of one right on another.
- **Cuts:** in a transition, which cannot be; at an end; at a speed at which a frame of the video is part of one in the file; between two
  points; one that is heard, which must not be.
- **Files:** one that turns out shorter than it was, whose last frame is held; taken away while it is shown; the same twice; no sound.
- **Speed:** a very short item, which could go past the end of its file; one all spent in transitions; two points that come to one frame.
- **Points:** outside the item; minus nought, which is saved as nought.
- **Reading:** a newer version; anything at all in any place; an id twice; `__proto__`; three at once.
- **Sound:** a jump in volume; a file that ends partway; faster, where what is too high is left out; louder than can be held.
- **Titles:** no letters; 500 of them, ending in half an emoji.

## Gates

| Figure                       | Budget      | Baseline kept in | Tolerance | Held by                |
| ---------------------------- | ----------- | ---------------- | --------- | ---------------------- |
| what version 1 is read as    | none: exact | `test/shapes/`   | none      | `test/reading.test.ts` |
| rules broken by random edits | 0           | none             | none      | `test/fuzz.test.ts`    |

A frame's work, saving time and download size have gates once there is something to draw, from part 5 on.

- **Audit threshold:** high and critical fail; moderate is reported; an exception is written with why, and looked at again within
  90 days.
- **Allowed licences:** MIT, BSD-2-Clause, BSD-3-Clause, ISC, Apache-2.0, 0BSD, Unlicense; anything else asked about by name.
- **Surviving mutants:** no mutation tool yet.
- **Accepted findings:** none yet.

## Done, here

A unit test whose expected frames were worked out by hand, the fuzzer doing the new thing too, bugs planted and seen to fail, and
`npm run check` green.

## What is not held

- Nothing is seen or heard yet. That a frame named by `seenAt` is the one drawn is for part 5, and that it is in the file for part 7.
- Nobody has listened to the mix. It is held to by numbers alone.
- How long an edit takes with 300 items on a layer has no gate.
- There is no CI, mutation tool or licence script.

## How a change lands

The rules are guardrails/GUARDRAILS.md's _Landing a change_. This project's answers:

- **Merge style:** a merge commit
- **What an agent may do without asking:** nothing
- **Stale after:** 30 days

There is no remote yet, and no release.

## Who uses it

Nothing. It is to take in `clipkit` (`~/projects/clipkit`), from part 5 on.
